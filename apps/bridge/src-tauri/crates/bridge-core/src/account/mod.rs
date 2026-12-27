use base64::Engine;

mod discovery;
mod keychain;
mod loopback;
mod manifest;
mod oauth;
#[cfg(windows)]
mod sealed_file;
mod tokens;

#[cfg(all(test, feature = "it"))]
mod it;
#[cfg(test)]
mod sign_out_tests;

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use tokio::sync::watch;

use discovery::{discover, http_origin, normalise_server_address};
use keychain::{refresh_key, SecretStore};
use loopback::{redirect_uri, Callback, Loopback};
use manifest::ServerManifest;
use oauth::{authorize_url, generate_pkce, generate_state};
use tokens::{exchange_code, revoke_refresh, TokenStore};

use crate::api::address::is_secure;
use crate::api::client::ApiClient;
use crate::api::devices::register_device;
use crate::error::Error;
use crate::photo::{HttpPhotoFetch, SeenPhoto};
use crate::platform::DesktopPlatform;
use crate::settings::{AccountRecord, Database, SessionWrite};
#[cfg(test)]
pub use keychain::MemorySecretStore;

#[cfg(test)]
pub fn memory_secrets(store: Arc<MemorySecretStore>) -> Arc<dyn SecretStore> {
    store
}

use crate::api::devices::join_origin;
use crate::linkedin::LinkedInFlow;
use crate::schemas::bridge_heartbeat_request::BridgeHeartbeatRequest;
use crate::schemas::bridge_heartbeat_response::BridgeHeartbeatResponse;
use crate::sync::state::{
    connector_row, device_row, load_facts, project_status, upsert_device, DeviceRow, LiveFlags,
    StatusProjection, LINKEDIN,
};

const SIGN_IN_TIMEOUT: Duration = Duration::from_mins(10);
/// Sign-out must not wait long for a server that does not answer.
const SIGN_OUT_NOTICE_LIMIT: Duration = Duration::from_secs(5);

pub type OpenBrowser = Arc<dyn Fn(&str) -> Result<(), Error> + Send + Sync>;

pub struct CoreConfig {
    /// The server of this build. A sign-in without an address goes there.
    pub default_server: String,
    pub version: String,
    pub platform: Option<DesktopPlatform>,
    pub computer_name: String,
}

#[derive(Debug)]
pub struct SignedIn {
    pub user_id: String,
    pub display_name: String,
    pub api_origin: String,
}

struct SignInParts<'a> {
    pending: &'a str,
    refresh: &'a str,
    access_token: &'a str,
    webapp_origin: &'a str,
    api_origin: &'a str,
    manifest: &'a ServerManifest,
}

struct Profile {
    sub: String,
    display_name: String,
    email: String,
    picture: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SignInPhase {
    Idle,
    Checking {
        host: String,
    },
    Waiting {
        host: String,
        url: String,
        /// The browser did not open. The link still completes the sign-in.
        browser_failed: bool,
    },
    Failed {
        code: String,
        host: String,
    },
}

pub struct BridgeCore {
    pub(crate) db: Database,
    secrets: Arc<dyn SecretStore>,
    pub(crate) http: ApiClient,
    tokens: TokenStore,
    pub(crate) version: String,
    platform: Option<DesktopPlatform>,
    computer_name: String,
    default_server: String,
    pub(crate) live: Mutex<LiveFlags>,
    pub(crate) open_browser: OpenBrowser,
    sign_in: tokio::sync::Mutex<()>,
    pub(crate) data_dir: PathBuf,
    phase: Mutex<SignInPhase>,
    typed_address: Mutex<Option<String>>,
    cancel_sign_in: AtomicBool,
    changes: watch::Sender<u64>,
    pub(crate) photo_fetch: HttpPhotoFetch,
    seen_photo: Mutex<Option<SeenPhoto>>,
    pub(crate) person_photos: Mutex<crate::synced_people::PersonPhotos>,
    pub(crate) linkedin: Mutex<LinkedInFlow>,
    pub(crate) run: Mutex<crate::sync::linkedin_run::RunBridge>,
}

impl BridgeCore {
    /// Open the core with the secret store of the operating system.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the database cannot open, the HTTP client cannot start, or the stored session cannot be restored.
    pub fn open(
        data_dir: &Path,
        config: CoreConfig,
        open_browser: OpenBrowser,
    ) -> Result<Self, Error> {
        #[cfg(windows)]
        let secrets = Arc::new(sealed_file::SealedFileStore::new(data_dir));
        #[cfg(not(windows))]
        let secrets = Arc::new(keychain::KeyringStore::new());
        Self::open_with(data_dir, config, secrets, open_browser)
    }

    /// Open the core with a caller-supplied secret store.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the database cannot open, the HTTP client cannot start, or the stored session cannot be restored.
    pub fn open_with(
        data_dir: &Path,
        config: CoreConfig,
        secrets: Arc<dyn SecretStore>,
        open_browser: OpenBrowser,
    ) -> Result<Self, Error> {
        let db = Database::open(&data_dir.join("bridge.sqlite"))?;
        let http = ApiClient::new(config.version.clone())?;
        let core = Self {
            db,
            secrets,
            http,
            tokens: TokenStore::new(),
            version: config.version,
            platform: config.platform,
            computer_name: config.computer_name,
            default_server: config.default_server,
            live: Mutex::new(LiveFlags::default()),
            open_browser,
            sign_in: tokio::sync::Mutex::new(()),
            data_dir: data_dir.to_path_buf(),
            phase: Mutex::new(SignInPhase::Idle),
            typed_address: Mutex::new(None),
            cancel_sign_in: AtomicBool::new(false),
            changes: watch::Sender::new(0),
            photo_fetch: HttpPhotoFetch::new()?,
            seen_photo: Mutex::new(None),
            person_photos: Mutex::default(),
            linkedin: Mutex::new(LinkedInFlow::new()),
            run: Mutex::new(crate::sync::linkedin_run::RunBridge::new()),
        };
        core.restore_session()?;
        Ok(core)
    }

    /// A counter that moves when sign-in, pause, `LinkedIn` state, or a run changes what the
    /// app shows. The notice ledger does not move it, because a repaint writes the ledger.
    #[must_use]
    pub fn changes(&self) -> watch::Receiver<u64> {
        self.changes.subscribe()
    }

    pub(crate) fn touch(&self) {
        self.changes
            .send_modify(|count| *count = count.wrapping_add(1));
    }

    pub(crate) fn mark_update_required(&self, required: bool) -> Result<(), Error> {
        if self.db.account()?.update_required != required {
            self.db.set_update_required(required)?;
            self.touch();
        }
        Ok(())
    }

    /// Project the current tray status.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the live flags or stored facts cannot be read.
    pub fn status(&self) -> Result<StatusProjection, Error> {
        let unreachable = self
            .live
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .server_unreachable;
        self.status_with(unreachable)
    }

    fn status_with(&self, server_unreachable: bool) -> Result<StatusProjection, Error> {
        let mut live = self
            .live
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .clone();
        live.server_unreachable = server_unreachable;
        let facts = load_facts(&self.db, &live, now_unix())?;
        Ok(project_status(&facts))
    }

    /// Read the stored account record. Before the first sign-in the server is this build's.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings rows cannot be read.
    pub fn account(&self) -> Result<AccountRecord, Error> {
        let mut account = self.db.account()?;
        if account.server_address.is_empty() {
            account.server_address.clone_from(&self.default_server);
        }
        Ok(account)
    }

    /// True when `address`, typed or a host, names the server of this build.
    pub(crate) fn is_default_server(&self, address: &str) -> bool {
        let origin = |value: &str| {
            normalise_server_address(value)
                .ok()
                .map(|address| address.origin)
        };
        let default = origin(&self.default_server);
        default.is_some() && origin(address) == default
    }

    pub(crate) fn seen_photo(&self) -> std::sync::MutexGuard<'_, Option<SeenPhoto>> {
        self.seen_photo
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    pub(crate) fn computer_name(&self) -> &str {
        &self.computer_name
    }

    #[must_use]
    pub fn data_dir(&self) -> &Path {
        &self.data_dir
    }

    /// Close SQLite so cleanup can delete the file.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the replacement connection cannot open.
    pub fn close_database(&self) -> Result<(), Error> {
        self.db.close()
    }

    /// Delete the stored refresh token and clear the in-memory session.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the keychain delete fails.
    pub fn forget_local_secrets(&self) -> Result<(), Error> {
        let account = self.db.account()?;
        if let (Some(origin), Some(user_id)) = (account.api_origin, account.user_id) {
            self.secrets.delete(&refresh_key(&origin, &user_id))?;
        }
        self.tokens.clear();
        self.http.set_device_id(None);
        Ok(())
    }

    /// Best-effort `DELETE /bridge/devices/current`. Offline does not fail cleanup.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when a token refresh fails for a reason other than transport.
    pub async fn delete_server_device(&self) -> Result<(), Error> {
        let account = self.db.account()?;
        if !account.signed_in {
            return Ok(());
        }
        let Some(base) = account.resource.clone() else {
            return Ok(());
        };
        let token = match self.refresh_access_token().await {
            Ok(token) => token,
            Err(error) => {
                log::warn!("device delete token: {}", error.code());
                return Ok(());
            }
        };
        crate::api::runs::delete_current_device(&self.http, &base, &token).await
    }

    #[cfg(test)]
    pub(crate) fn store_refresh_for_test(&self, refresh: &str) {
        let account = self.db.account().expect("account");
        let origin = account.api_origin.expect("origin");
        let user_id = account.user_id.expect("user");
        self.secrets
            .set(&refresh_key(&origin, &user_id), refresh)
            .expect("secret");
    }

    #[cfg(test)]
    pub fn refresh_token_present(&self) -> bool {
        let Ok(account) = self.db.account() else {
            return false;
        };
        match (account.api_origin, account.user_id) {
            (Some(origin), Some(user_id)) => self
                .secrets
                .get(&refresh_key(&origin, &user_id))
                .ok()
                .flatten()
                .is_some(),
            _ => false,
        }
    }

    /// Sign in to a Bondery server: the one `address` names, or without one this build's.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when sign-in is already running, discovery fails, the user cancels, or the token exchange fails.
    pub async fn sign_in(&self, address: Option<&str>) -> Result<SignedIn, Error> {
        let _guard = self
            .sign_in
            .try_lock()
            .map_err(|_error| Error::SignInInProgress)?;
        let result = self.sign_in_unlocked(address).await;
        self.store_sign_in_result(&result);
        self.refresh_photos().await;
        result
    }

    fn store_sign_in_result(&self, result: &Result<SignedIn, Error>) {
        match result {
            Ok(_) => {
                self.set_typed_address(None);
                self.set_phase(SignInPhase::Idle);
            }
            Err(Error::Cancelled) => self.set_phase(SignInPhase::Idle),
            Err(error) => {
                // Not every error names a host. The attempt knows which one it was for.
                let attempted = match self.sign_in_phase() {
                    SignInPhase::Checking { host } | SignInPhase::Waiting { host, .. } => host,
                    SignInPhase::Idle | SignInPhase::Failed { .. } => String::new(),
                };
                self.set_phase(SignInPhase::Failed {
                    code: error.code().to_owned(),
                    host: error.host().map_or(attempted, str::to_owned),
                });
            }
        }
    }

    /// What the user typed for the current or last failed or cancelled attempt. None means
    /// the server of this build.
    pub(crate) fn typed_address(&self) -> Option<String> {
        self.typed_address
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .clone()
    }

    fn set_typed_address(&self, address: Option<String>) {
        *self
            .typed_address
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner) = address;
    }

    pub(crate) fn set_browser_failed(&self, failed: bool) {
        let mut phase = self.sign_in_phase();
        if let SignInPhase::Waiting { browser_failed, .. } = &mut phase {
            if *browser_failed != failed {
                *browser_failed = failed;
                self.set_phase(phase);
            }
        }
    }

    pub fn cancel_sign_in(&self) {
        self.cancel_sign_in.store(true, Ordering::SeqCst);
    }

    pub fn sign_in_phase(&self) -> SignInPhase {
        self.phase
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .clone()
    }

    #[cfg(test)]
    pub(crate) fn fail_sign_in_for_test(&self, host: &str) {
        self.set_phase(SignInPhase::Failed {
            code: "app_too_old".to_owned(),
            host: host.to_owned(),
        });
    }

    fn set_phase(&self, phase: SignInPhase) {
        *self
            .phase
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner) = phase;
        self.touch();
    }

    /// Sign out, tell the server, and clear the local session. A server that cannot take the
    /// sign-out gets a revoke of the refresh token instead.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when sign-in is running, or the keychain or database write fails.
    pub async fn sign_out(&self) -> Result<(), Error> {
        let _guard = self
            .sign_in
            .try_lock()
            .map_err(|_error| Error::SignInInProgress)?;
        self.sign_out_unlocked().await
    }

    /// Sign in to a different Bondery server.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when sign-in is already running or the new sign-in fails.
    pub async fn change_server(&self, address: &str) -> Result<SignedIn, Error> {
        let _guard = self
            .sign_in
            .try_lock()
            .map_err(|_error| Error::SignInInProgress)?;
        let result = self.sign_in_unlocked(Some(address)).await;
        self.store_sign_in_result(&result);
        self.refresh_photos().await;
        result
    }

    /// Refresh the access token from the stored refresh token.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the account is signed out, the refresh token is missing, or the token endpoint rejects the grant.
    pub async fn refresh_access_token(&self) -> Result<String, Error> {
        let account = self.db.account()?;
        if !account.signed_in {
            return Err(Error::InvalidGrant);
        }
        let origin = account.api_origin.clone().ok_or(Error::InvalidGrant)?;
        let user_id = account.user_id.clone().ok_or(Error::InvalidGrant)?;
        let endpoint = account.token_endpoint.clone().ok_or(Error::InvalidGrant)?;
        let client_id = account
            .client_id
            .clone()
            .unwrap_or_else(|| "bondery-bridge".to_owned());
        let resource = account.resource.clone().ok_or(Error::InvalidGrant)?;
        let key = refresh_key(&origin, &user_id);
        let refreshed = self
            .tokens
            .refresh(
                &self.http,
                self.secrets.as_ref(),
                &key,
                &endpoint,
                &client_id,
                &resource,
            )
            .await;
        // Success is not reported: a cached token answers without a server call.
        if let Err(error) = &refreshed {
            self.note_server_failure(error);
        }
        match refreshed {
            Err(Error::InvalidGrant) => {
                if let Err(error) = self.secrets.delete(&key) {
                    log::warn!("delete refresh token after invalid grant: {}", error.code());
                }
                self.tokens.clear();
                self.http.set_device_id(None);
                self.db.expire_session()?;
                self.touch();
                Err(Error::InvalidGrant)
            }
            other => other,
        }
    }

    /// Ask the server which computer last ran `LinkedIn`. A failure leaves the prompt unchanged.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the access token cannot refresh, the heartbeat request fails, or the response cannot be read.
    pub async fn refresh_linkedin_elsewhere(&self) -> Result<(), Error> {
        let account = self.db.account()?;
        if !account.signed_in {
            return Ok(());
        }
        let origin = account.api_origin.clone().unwrap_or_default();
        let user_id = account.user_id.clone().unwrap_or_default();
        let base = account.resource.clone().unwrap_or_default();
        if origin.is_empty() || user_id.is_empty() || base.is_empty() {
            return Ok(());
        }
        let token = self.refresh_access_token().await?;
        if let Some(server_id) =
            device_row(&self.db, &origin, &user_id)?.and_then(|row| row.server_id)
        {
            self.http.set_device_id(Some(server_id));
        }
        // This request reaching the server is what ends `server_unreachable`.
        let status = self.status_with(false)?.status_code();
        let row = connector_row(&self.db, &origin, &user_id, LINKEDIN)?;
        let account_ref = row
            .as_ref()
            .map(|item| item.account_ref.clone())
            .filter(|value| !value.is_empty());
        let payload = serde_json::json!({
            "appVersion": self.version,
            "connectors": [{
                "accountLabel": row.as_ref().and_then(|item| item.account_label.clone()),
                "accountRef": account_ref,
                "connector": "linkedin",
                "status": status,
            }]
        });
        let Ok(request) = serde_json::from_value::<BridgeHeartbeatRequest>(payload) else {
            return Ok(());
        };
        let url = join_origin(&base, "bridge/devices/current")?;
        match self.send_heartbeat(&url, &request, &token).await {
            Ok(body) => {
                self.note_server_answered();
                self.apply_heartbeat(&body);
                self.refresh_photos().await;
                Ok(())
            }
            Err(error) => {
                self.note_server_failure(&error);
                Err(error)
            }
        }
    }

    async fn send_heartbeat(
        &self,
        url: &str,
        request: &BridgeHeartbeatRequest,
        token: &str,
    ) -> Result<String, Error> {
        let response = self.http.patch_json_bearer(url, request, token).await?;
        if response.status != 200
            || serde_json::from_str::<BridgeHeartbeatResponse>(&response.body).is_err()
        {
            return Err(response.rejection(url));
        }
        Ok(response.body)
    }

    #[cfg(all(test, feature = "it"))]
    pub(crate) fn discard_cached_access(&self) {
        self.tokens.clear();
    }

    async fn sign_in_unlocked(&self, address: Option<&str>) -> Result<SignedIn, Error> {
        let (found, platform) = self.begin_sign_in(address).await?;
        self.finish_discovered(&found, platform)
            .await
            .map_err(|error| {
                // The download lives on the webapp, not on the API that refused this version.
                if error.is_app_too_old() {
                    Error::AppTooOld { host: found.host }
                } else {
                    error
                }
            })
    }

    async fn finish_discovered(
        &self,
        found: &discovery::Discovered,
        platform: DesktopPlatform,
    ) -> Result<SignedIn, Error> {
        let api_origin = http_origin(&found.manifest.api_base_url)?;
        let issued = self.authorize_and_exchange(found).await?;
        self.complete_sign_in(found, &api_origin, issued, platform)
            .await
    }

    async fn begin_sign_in(
        &self,
        address: Option<&str>,
    ) -> Result<(discovery::Discovered, DesktopPlatform), Error> {
        self.cancel_sign_in.store(false, Ordering::SeqCst);
        self.set_typed_address(address.map(str::to_owned));
        let typed = address.unwrap_or(&self.default_server);
        let checking_host = crate::error::host_of(&if typed.contains("://") {
            typed.to_owned()
        } else {
            format!("https://{typed}")
        });
        self.set_phase(SignInPhase::Checking {
            host: checking_host,
        });
        let found = match discover(&self.http, typed, &self.version).await {
            Err(error) if error.is_app_too_old() => {
                self.mark_update_required(true)?;
                return Err(error);
            }
            other => other?,
        };
        self.mark_update_required(false)?;
        let platform = self.platform.ok_or(Error::UnsupportedPlatform)?;
        if self.db.account()?.signed_in {
            self.sign_out_unlocked().await?;
        }
        Ok((found, platform))
    }

    async fn authorize_and_exchange(
        &self,
        found: &discovery::Discovered,
    ) -> Result<tokens::IssuedTokens, Error> {
        let manifest = &found.manifest;
        let pkce = generate_pkce().map_err(|_error| Error::ExchangeFailed)?;
        let state = generate_state().map_err(|_error| Error::ExchangeFailed)?;
        let mut loopback = Loopback::bind(state.clone()).await?;
        let redirect = redirect_uri(loopback.port());
        let url = authorize_url(
            &manifest.authorization_endpoint,
            &manifest.client_id,
            &redirect,
            &pkce.challenge,
            &state,
            &manifest.scope(),
            &manifest.api_base_url,
        )
        .map_err(|_error| Error::BadManifest {
            host: found.host.clone(),
        })?;
        self.set_phase(SignInPhase::Waiting {
            host: found.host.clone(),
            url: url.clone(),
            browser_failed: false,
        });
        tokio::task::yield_now().await;
        let callback = self.await_callback(url, &mut loopback).await?;
        let code = match callback {
            Callback::Code(code) => code,
            Callback::Denied => return Err(Error::Denied),
            Callback::StateMismatch => return Err(Error::StateMismatch),
        };
        exchange_code(
            &self.http,
            &manifest.token_endpoint,
            &manifest.client_id,
            &code,
            &pkce.verifier,
            &redirect,
            &manifest.api_base_url,
        )
        .await
    }

    /// Open the browser and wait for the callback. A browser that does not open does not
    /// end the wait: the user can copy the link.
    async fn await_callback(
        &self,
        url: String,
        loopback: &mut Loopback,
    ) -> Result<Callback, Error> {
        let open_browser = Arc::clone(&self.open_browser);
        let mut browser = tokio::task::spawn_blocking(move || open_browser(&url));
        let pending = loopback.wait(SIGN_IN_TIMEOUT);
        tokio::pin!(pending);
        let cancelled = wait_cancel(&self.cancel_sign_in);
        tokio::pin!(cancelled);
        tokio::select! {
            biased;
            () = &mut cancelled => return Err(Error::Cancelled),
            callback = &mut pending => return callback,
            opened = &mut browser => {
                if !matches!(opened, Ok(Ok(()))) {
                    log::warn!("sign-in: the browser did not open");
                    self.set_browser_failed(true);
                }
            }
        }
        tokio::select! {
            biased;
            () = &mut cancelled => Err(Error::Cancelled),
            callback = &mut pending => callback,
        }
    }

    async fn complete_sign_in(
        &self,
        found: &discovery::Discovered,
        api_origin: &str,
        issued: tokens::IssuedTokens,
        platform: DesktopPlatform,
    ) -> Result<SignedIn, Error> {
        let manifest = &found.manifest;
        let refresh = issued
            .refresh_token
            .clone()
            .filter(|value| !value.is_empty())
            .ok_or(Error::ExchangeFailed)?;
        let pending = pending_key(api_origin);
        self.tokens
            .store_issued(self.secrets.as_ref(), &pending, &issued)
            .await?;
        let parts = SignInParts {
            pending: &pending,
            refresh: &refresh,
            access_token: &issued.access_token,
            webapp_origin: &found.webapp_origin,
            api_origin,
            manifest,
        };
        match fetch_profile(&self.http, &manifest.issuer, &issued.access_token).await {
            Ok(profile) => self.finish_sign_in(parts, &profile, platform).await,
            Err(error) if error.is_app_too_old() => self.keep_session_for_update(parts).await,
            Err(error) => {
                self.rollback(
                    &manifest.revocation_endpoint,
                    &manifest.client_id,
                    &[&pending],
                    &refresh,
                )
                .await;
                Err(error)
            }
        }
    }

    async fn finish_sign_in(
        &self,
        parts: SignInParts<'_>,
        profile: &Profile,
        platform: DesktopPlatform,
    ) -> Result<SignedIn, Error> {
        let key = refresh_key(parts.api_origin, &profile.sub);
        if let Err(error) = self.move_refresh(parts.pending, &key, parts.refresh) {
            self.rollback(
                &parts.manifest.revocation_endpoint,
                &parts.manifest.client_id,
                &[parts.pending, &key],
                parts.refresh,
            )
            .await;
            return Err(error);
        }
        match register_device(
            &self.http,
            &parts.manifest.api_base_url,
            self.db.install_id()?,
            &self.computer_name,
            platform,
            &self.version,
            parts.access_token,
        )
        .await
        {
            Ok(device) => {
                self.save_session(&parts, profile, false)?;
                upsert_device(
                    &self.db,
                    &DeviceRow {
                        api_origin: parts.api_origin.to_owned(),
                        user_id: profile.sub.clone(),
                        install_id: device.install_id,
                        server_id: Some(device.server_id.clone()),
                        name: device.name,
                        platform: platform.as_wire().to_owned(),
                        app_version: self.version.clone(),
                    },
                )?;
                self.http.set_device_id(Some(device.server_id));
            }
            Err(error) if error.is_app_too_old() => {
                self.save_session(&parts, profile, true)?;
            }
            Err(error) => {
                self.rollback(
                    &parts.manifest.revocation_endpoint,
                    &parts.manifest.client_id,
                    &[&key],
                    parts.refresh,
                )
                .await;
                return Err(error);
            }
        }
        Ok(SignedIn {
            user_id: profile.sub.clone(),
            display_name: profile.display_name.clone(),
            api_origin: parts.api_origin.to_owned(),
        })
    }

    async fn keep_session_for_update(&self, parts: SignInParts<'_>) -> Result<SignedIn, Error> {
        let Some(sub) = jwt_sub(parts.access_token) else {
            self.rollback(
                &parts.manifest.revocation_endpoint,
                &parts.manifest.client_id,
                &[parts.pending],
                parts.refresh,
            )
            .await;
            self.db.set_update_required(true)?;
            return Err(Error::AppTooOld {
                host: crate::error::host_of(parts.webapp_origin),
            });
        };
        let profile = Profile {
            display_name: sub.clone(),
            email: String::new(),
            picture: None,
            sub,
        };
        let key = refresh_key(parts.api_origin, &profile.sub);
        if let Err(error) = self.move_refresh(parts.pending, &key, parts.refresh) {
            self.rollback(
                &parts.manifest.revocation_endpoint,
                &parts.manifest.client_id,
                &[parts.pending],
                parts.refresh,
            )
            .await;
            return Err(error);
        }
        self.save_session(&parts, &profile, true)?;
        Ok(SignedIn {
            user_id: profile.sub,
            display_name: profile.display_name,
            api_origin: parts.api_origin.to_owned(),
        })
    }

    fn move_refresh(&self, pending: &str, key: &str, refresh: &str) -> Result<(), Error> {
        self.secrets.set(key, refresh)?;
        self.secrets.delete(pending)?;
        Ok(())
    }

    fn save_session(
        &self,
        parts: &SignInParts<'_>,
        profile: &Profile,
        update_required: bool,
    ) -> Result<(), Error> {
        self.db.save_session(&SessionWrite {
            signed_in: true,
            user_id: profile.sub.clone(),
            display_name: profile.display_name.clone(),
            email: profile.email.clone(),
            picture: profile.picture.clone(),
            server_address: parts.webapp_origin.to_owned(),
            api_origin: parts.api_origin.to_owned(),
            supports_sync: parts.manifest.linkedin_connection_sync,
            token_endpoint: parts.manifest.token_endpoint.clone(),
            revocation_endpoint: parts.manifest.revocation_endpoint.clone(),
            client_id: parts.manifest.client_id.clone(),
            resource: parts.manifest.api_base_url.clone(),
            issuer: parts.manifest.issuer.clone(),
        })?;
        self.db.set_update_required(update_required)?;
        self.set_server_unreachable(false);
        self.touch();
        Ok(())
    }

    async fn sign_out_unlocked(&self) -> Result<(), Error> {
        let account = self.db.account()?;
        if !account.signed_in {
            return Ok(());
        }
        let (Some(origin), Some(user_id)) = (account.api_origin.clone(), account.user_id.clone())
        else {
            self.db.set_signed_in(false)?;
            self.tokens.clear();
            self.http.set_device_id(None);
            self.touch();
            return Ok(());
        };
        let key = refresh_key(&origin, &user_id);
        // First, because it can rotate the refresh token that the revoke below would need.
        let told = self
            .tell_server_signed_out(account.resource.as_deref())
            .await;
        if let Some(refresh) = self.secrets.get(&key)?.filter(|_| !told) {
            if let (Some(endpoint), Some(client_id)) = (
                account.revocation_endpoint.as_deref(),
                account.client_id.as_deref(),
            ) {
                // A server that cannot be reached must not keep the user signed in. The only
                // copy of the token is deleted below, so nothing on this computer can use it.
                if let Err(error) = revoke_refresh(&self.http, endpoint, client_id, &refresh).await
                {
                    log::warn!("revoke refresh token at sign-out: {}", error.code());
                }
            }
        }
        self.secrets.delete(&key)?;
        self.tokens.clear();
        self.http.set_device_id(None);
        self.db.set_signed_in(false)?;
        self.set_server_unreachable(false);
        self.touch();
        Ok(())
    }

    /// True when the server marked this computer signed out and ended its token family.
    async fn tell_server_signed_out(&self, api_base_url: Option<&str>) -> bool {
        let Some(base) = api_base_url else {
            return false;
        };
        let told = tokio::time::timeout(SIGN_OUT_NOTICE_LIMIT, async {
            let token = self.refresh_access_token().await?;
            crate::api::runs::sign_out_current_device(&self.http, base, &token).await
        })
        .await;
        match told {
            Ok(Ok(())) => true,
            Ok(Err(error)) => {
                log::warn!("server sign-out: {}", error.code());
                false
            }
            Err(_elapsed) => {
                log::warn!("server sign-out: timeout");
                false
            }
        }
    }

    async fn rollback(&self, endpoint: &str, client_id: &str, keys: &[&str], refresh: &str) {
        if !endpoint.is_empty() && !refresh.is_empty() {
            if let Err(error) = revoke_refresh(&self.http, endpoint, client_id, refresh).await {
                log::warn!("revoke refresh token during rollback: {}", error.code());
            }
        }
        for key in keys {
            if let Err(error) = self.secrets.delete(key) {
                log::warn!("delete secret during rollback: {}", error.code());
            }
        }
        self.tokens.clear();
    }

    fn restore_session(&self) -> Result<(), Error> {
        let account = self.db.account()?;
        if !account.signed_in {
            return Ok(());
        }
        let (Some(origin), Some(user_id)) = (account.api_origin, account.user_id) else {
            self.db.set_signed_in(false)?;
            return Ok(());
        };
        match self.secrets.get(&refresh_key(&origin, &user_id)) {
            Ok(None) => {
                self.db.expire_session()?;
                Ok(())
            }
            Ok(Some(_)) => {
                if let Some(server_id) =
                    device_row(&self.db, &origin, &user_id)?.and_then(|row| row.server_id)
                {
                    self.http.set_device_id(Some(server_id));
                }
                Ok(())
            }
            Err(Error::KeychainUnavailable) => Ok(()),
            Err(error) => Err(error),
        }
    }
}

async fn wait_cancel(cancel: &AtomicBool) {
    loop {
        if cancel.load(Ordering::SeqCst) {
            return;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
}

async fn fetch_profile(
    http: &ApiClient,
    issuer: &str,
    access_token: &str,
) -> Result<Profile, Error> {
    let endpoint = userinfo_endpoint(http, issuer).await?;
    let response = http.get_bearer(&endpoint, access_token).await?;
    if !(200..300).contains(&response.status) {
        return Err(Error::ExchangeFailed);
    }
    let value: serde_json::Value =
        serde_json::from_str(&response.body).map_err(|_error| Error::ExchangeFailed)?;
    let sub = value
        .get("sub")
        .and_then(|item| item.as_str())
        .filter(|item| !item.is_empty())
        .ok_or(Error::ExchangeFailed)?
        .to_owned();
    let email = value
        .get("email")
        .and_then(|item| item.as_str())
        .unwrap_or("")
        .to_owned();
    let display_name = value
        .get("name")
        .and_then(|item| item.as_str())
        .filter(|item| !item.is_empty())
        .map(str::to_owned)
        .filter(|item| !item.is_empty())
        .or_else(|| {
            if email.is_empty() {
                None
            } else {
                Some(email.clone())
            }
        })
        .unwrap_or_else(|| sub.clone());
    let picture = value
        .get("picture")
        .and_then(|item| item.as_str())
        .filter(|item| url::Url::parse(item).is_ok_and(|url| is_secure(&url)))
        .map(str::to_owned);
    Ok(Profile {
        sub,
        display_name,
        email,
        picture,
    })
}

async fn userinfo_endpoint(http: &ApiClient, issuer: &str) -> Result<String, Error> {
    let mut transport = None;
    for url in oidc_candidates(issuer) {
        match http.get(&url).await {
            Ok(response) if (200..300).contains(&response.status) => {
                if let Some(endpoint) = serde_json::from_str::<serde_json::Value>(&response.body)
                    .ok()
                    .and_then(|value| {
                        value
                            .get("userinfo_endpoint")
                            .and_then(|item| item.as_str())
                            .map(str::to_owned)
                    })
                    .filter(|item| !item.is_empty())
                {
                    return Ok(endpoint);
                }
            }
            Ok(_) => {}
            Err(error) if error.is_app_too_old() => return Err(error),
            Err(error @ (Error::Unreachable { .. } | Error::Tls { .. })) => {
                transport = Some(error);
            }
            Err(error) => return Err(error),
        }
    }
    Err(transport.unwrap_or(Error::ExchangeFailed))
}

fn oidc_candidates(issuer: &str) -> Vec<String> {
    let Ok(url) = url::Url::parse(issuer) else {
        return Vec::new();
    };
    let host = url.host_str().unwrap_or("server");
    let origin = url.port().map_or_else(
        || format!("{}://{host}", url.scheme()),
        |port| format!("{}://{host}:{port}", url.scheme()),
    );
    let issuer = issuer.trim_end_matches('/');
    let path = url.path().trim_matches('/');
    let mut urls = vec![
        format!("{issuer}/.well-known/openid-configuration"),
        format!("{origin}/.well-known/openid-configuration"),
    ];
    if !path.is_empty() {
        urls.push(format!("{origin}/.well-known/openid-configuration/{path}"));
    }
    let mut seen = Vec::new();
    for url in urls {
        if !seen.iter().any(|item: &String| item == &url) {
            seen.push(url);
        }
    }
    seen
}

fn jwt_sub(access_token: &str) -> Option<String> {
    let payload = access_token.split('.').nth(1)?;
    let bytes = base64::engine::general_purpose::URL_SAFE_NO_PAD
        .decode(payload)
        .ok()
        .or_else(|| {
            base64::engine::general_purpose::URL_SAFE
                .decode(payload)
                .ok()
        })?;
    let value: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    value
        .get("sub")
        .and_then(|item| item.as_str())
        .filter(|item| !item.is_empty())
        .map(str::to_owned)
}

fn pending_key(api_origin: &str) -> String {
    format!("bondery-bridge:{api_origin}:pending")
}

fn now_unix() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| {
            i64::try_from(duration.as_secs()).unwrap_or(i64::MAX)
        })
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicBool, Ordering};

    use super::*;
    use crate::account::keychain::MemorySecretStore;
    use crate::api::test_http::{spawn, TestReply};
    use crate::sync::state::{connector_row, upsert_connector, ConnectorRow, LINKEDIN};

    #[tokio::test]
    async fn sign_in_keeps_the_refresh_token_out_of_sqlite_and_a_server_change_does_not_mix_rows() {
        let left = account_server("user-left").await;
        let right = account_server("user-right").await;
        let secrets = Arc::new(MemorySecretStore::new());
        let dir = std::env::temp_dir().join(format!("bridge-account-{}", uuid::Uuid::now_v7()));
        let core = open_account_core(&dir, Arc::clone(&secrets), "https://app.example.test");

        let signed = core.sign_in(Some(&left)).await.expect("sign in");
        assert_signed_in_without_sqlite_secret(&core, &secrets, &dir, &signed);
        store_linkedin_connector(&core, &signed);

        let moved = core.change_server(&right).await.expect("change");
        assert_server_change_kept_connector(&core, &secrets, &signed, &moved);
        assert_signed_out_after_server_change(&core, &secrets, &moved).await;
        if let Err(error) = std::fs::remove_dir_all(dir) {
            log::warn!("remove temp account dir: {error}");
        }
    }

    fn open_account_core(
        dir: &Path,
        secrets: Arc<MemorySecretStore>,
        default_server: &str,
    ) -> BridgeCore {
        let opener: OpenBrowser = Arc::new(complete_loopback);
        BridgeCore::open_with(
            dir,
            CoreConfig {
                default_server: default_server.to_owned(),
                version: "0.1.0".to_owned(),
                platform: Some(DesktopPlatform::Macos),
                computer_name: "Studio".to_owned(),
            },
            secrets as Arc<dyn SecretStore>,
            opener,
        )
        .expect("open")
    }

    fn assert_signed_in_without_sqlite_secret(
        core: &BridgeCore,
        secrets: &MemorySecretStore,
        dir: &Path,
        signed: &SignedIn,
    ) {
        assert_eq!(signed.user_id, "user-left");
        assert_eq!(signed.display_name, "Ada");
        let key = refresh_key(&signed.api_origin, &signed.user_id);
        assert_eq!(
            secrets.get(&key).expect("secret").as_deref(),
            Some("refresh-token-value")
        );
        let account = core.account().expect("account");
        assert!(account.signed_in);
        assert_eq!(account.email.as_deref(), Some("ada@example.com"));
        checkpoint_and_assert_no_secret(core, dir);
        let status = core.status().expect("status");
        assert_eq!(status.status_code(), "linkedin_not_connected");
    }

    fn store_linkedin_connector(core: &BridgeCore, signed: &SignedIn) {
        upsert_connector(
            &core.db,
            &ConnectorRow {
                api_origin: signed.api_origin.clone(),
                user_id: signed.user_id.clone(),
                connector: LINKEDIN.to_owned(),
                account_ref: "urn:li:person:1".to_owned(),
                account_label: None,
                watermark_ms: None,
                recent_urns: "[]".to_owned(),
                session: "signed_in".to_owned(),
                last_success_at: None,
                throttle_day: None,
                throttle_streak: 0,
                watching: false,
            },
        )
        .expect("connector");
    }

    fn assert_server_change_kept_connector(
        core: &BridgeCore,
        secrets: &MemorySecretStore,
        signed: &SignedIn,
        moved: &SignedIn,
    ) {
        assert_eq!(moved.user_id, "user-right");
        assert_ne!(moved.api_origin, signed.api_origin);
        let key = refresh_key(&signed.api_origin, &signed.user_id);
        assert!(secrets.get(&key).expect("old secret").is_none());
        let new_key = refresh_key(&moved.api_origin, &moved.user_id);
        assert!(secrets.get(&new_key).expect("new secret").is_some());
        let kept = connector_row(&core.db, &signed.api_origin, &signed.user_id, LINKEDIN)
            .expect("row")
            .expect("kept");
        assert_eq!(kept.account_ref, "urn:li:person:1");
        assert!(
            connector_row(&core.db, &moved.api_origin, &moved.user_id, LINKEDIN)
                .expect("new row")
                .is_none()
        );
    }

    async fn assert_signed_out_after_server_change(
        core: &BridgeCore,
        secrets: &MemorySecretStore,
        moved: &SignedIn,
    ) {
        let new_key = refresh_key(&moved.api_origin, &moved.user_id);
        core.sign_out().await.expect("sign out");
        let account = core.account().expect("account");
        assert!(!account.signed_in);
        assert_eq!(account.user_id.as_deref(), Some("user-right"));
        assert!(secrets.get(&new_key).expect("deleted").is_none());
        assert_eq!(core.status().expect("status").status_code(), "signed_out");
    }

    #[tokio::test]
    async fn an_unsupported_platform_does_not_open_the_browser() {
        let origin = account_server("user-left").await;
        let browser_opened = Arc::new(AtomicBool::new(false));
        let browser_opened_in_opener = Arc::clone(&browser_opened);
        let opener: OpenBrowser = Arc::new(move |_url: &str| {
            browser_opened_in_opener.store(true, Ordering::SeqCst);
            Ok(())
        });
        let dir = std::env::temp_dir().join(format!("bridge-platform-{}", uuid::Uuid::now_v7()));
        let core = BridgeCore::open_with(
            &dir,
            CoreConfig {
                default_server: "https://app.example.test".to_owned(),
                version: "0.1.0".to_owned(),
                platform: None,
                computer_name: "Studio".to_owned(),
            },
            Arc::new(MemorySecretStore::new()),
            opener,
        )
        .expect("open");
        let error = core.sign_in(Some(&origin)).await.expect_err("platform");
        assert!(matches!(error, Error::UnsupportedPlatform));
        assert!(!browser_opened.load(Ordering::SeqCst));
        if let Err(error) = std::fs::remove_dir_all(dir) {
            log::warn!("remove temp platform dir: {error}");
        }
    }

    fn complete_loopback(url: &str) -> Result<(), Error> {
        let parsed = url::Url::parse(url).map_err(|_error| Error::Browser)?;
        let state = parsed
            .query_pairs()
            .find(|(key, _)| key == "state")
            .map(|(_, value)| value.into_owned())
            .ok_or(Error::Browser)?;
        let redirect = parsed
            .query_pairs()
            .find(|(key, _)| key == "redirect_uri")
            .map(|(_, value)| value.into_owned())
            .ok_or(Error::Browser)?;
        let mut callback = url::Url::parse(&redirect).map_err(|_error| Error::Browser)?;
        callback
            .query_pairs_mut()
            .append_pair("code", "code-1")
            .append_pair("state", &state);
        let host = callback.host_str().ok_or(Error::Browser)?;
        let port = callback.port().ok_or(Error::Browser)?;
        let path = callback.query().map_or_else(
            || callback.path().to_owned(),
            |query| format!("{}?{query}", callback.path()),
        );
        let mut stream =
            std::net::TcpStream::connect((host, port)).map_err(|_error| Error::Browser)?;
        let request =
            format!("GET {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
        std::io::Write::write_all(&mut stream, request.as_bytes())
            .map_err(|_error| Error::Browser)?;
        let mut body = Vec::new();
        if let Err(error) = std::io::Read::read_to_end(&mut stream, &mut body) {
            log::warn!("read loopback callback response: {error}");
        }
        Ok(())
    }

    fn checkpoint_and_assert_no_secret(core: &BridgeCore, dir: &Path) {
        core.db
            .with(|conn| {
                conn.execute_batch("PRAGMA wal_checkpoint(FULL);")?;
                Ok(())
            })
            .expect("checkpoint");
        for name in ["bridge.sqlite", "bridge.sqlite-wal", "bridge.sqlite-shm"] {
            let path = dir.join(name);
            if let Ok(bytes) = std::fs::read(&path) {
                let text = String::from_utf8_lossy(&bytes);
                assert!(!text.contains("refresh-token-value"), "{name}");
                assert!(!text.contains("access-token-value"), "{name}");
            }
        }
    }

    async fn account_server(sub: &'static str) -> String {
        account_server_of(sub, None).await
    }

    /// An API whose manifest names `webapp`, or itself without one.
    async fn account_server_of(sub: &'static str, webapp: Option<String>) -> String {
        spawn(move |path, raw| {
            let origin = format!("http://{}", host_header(raw));
            if path.starts_with("/.well-known/bondery") || path.starts_with("/bridge/manifest") {
                return TestReply {
                    status: 200,
                    location: None,
                    body: manifest_body(&origin, webapp.as_deref().unwrap_or(&origin)),
                };
            }
            if path.contains("openid-configuration") {
                return TestReply {
                    status: 200,
                    location: None,
                    body: format!(
                        "{{\"userinfo_endpoint\":\"{origin}/auth/oauth2/userinfo\"}}"
                    ),
                };
            }
            if path.contains("/userinfo") {
                return TestReply {
                    status: 200,
                    location: None,
                    body: format!(
                        "{{\"sub\":\"{sub}\",\"name\":\"Ada\",\"email\":\"ada@example.com\"}}"
                    ),
                };
            }
            if path.contains("/revoke") {
                return TestReply {
                    status: 200,
                    location: None,
                    body: String::new(),
                };
            }
            if path.contains("/token") {
                return TestReply {
                    status: 200,
                    location: None,
                    body: "{\"access_token\":\"access-token-value\",\"refresh_token\":\"refresh-token-value\",\"expires_in\":3600}".to_owned(),
                };
            }
            if path.contains("/bridge/devices") {
                return TestReply {
                    status: 200,
                    location: None,
                    body: include_str!("../../fixtures/bridge-register-device-response.json")
                        .to_owned(),
                };
            }
            TestReply {
                status: 404,
                location: None,
                body: String::new(),
            }
        })
        .await
    }

    /// A website or webapp host: it only points at the manifest of the API.
    async fn pointer_server(api: Arc<std::sync::OnceLock<String>>) -> String {
        spawn(move |_path, _raw| TestReply {
            status: 308,
            location: api.get().map(|api| format!("{api}/bridge/manifest")),
            body: String::new(),
        })
        .await
    }

    #[tokio::test]
    async fn a_copied_link_completes_the_sign_in_when_the_browser_does_not_open() {
        let server = account_server("user-copy").await;
        let dir = std::env::temp_dir().join(format!("bridge-browser-{}", uuid::Uuid::now_v7()));
        let link = Arc::new(Mutex::new(String::new()));
        let seen = Arc::clone(&link);
        let opener: OpenBrowser = Arc::new(move |url: &str| {
            url.clone_into(&mut seen.lock().expect("link"));
            Err(Error::Browser)
        });
        let core = BridgeCore::open_with(
            &dir,
            CoreConfig {
                default_server: server.clone(),
                version: "0.1.0".to_owned(),
                platform: Some(DesktopPlatform::Macos),
                computer_name: "Studio".to_owned(),
            },
            Arc::new(MemorySecretStore::new()),
            opener,
        )
        .expect("open");

        let paste = async {
            loop {
                let state = core.welcome_state().expect("welcome");
                if state.error_code.is_some() {
                    break state;
                }
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        };
        let (signed, waiting) = tokio::join!(core.sign_in(None), async {
            let waiting = paste.await;
            core.open_sign_in_url().expect_err("still no browser");
            let url = link.lock().expect("link").clone();
            tokio::task::spawn_blocking(move || complete_loopback(&url))
                .await
                .expect("join")
                .expect("callback");
            waiting
        });
        assert_eq!(waiting.phase, "waiting");
        assert_eq!(waiting.error_code.as_deref(), Some("browser"));
        assert!(waiting.sign_in_url.is_some());
        assert_eq!(waiting.typed_address, None);
        assert_eq!(signed.expect("signed in").user_id, "user-copy");
        if let Err(error) = std::fs::remove_dir_all(dir) {
            log::warn!("remove temp browser dir: {error}");
        }
    }

    #[tokio::test]
    async fn the_typed_address_stays_until_a_sign_in_succeeds() {
        let server = account_server("user-typed").await;
        let dir = std::env::temp_dir().join(format!("bridge-typed-{}", uuid::Uuid::now_v7()));
        let core = open_account_core(&dir, Arc::new(MemorySecretStore::new()), &server);
        let typed = || core.welcome_state().expect("welcome").typed_address;

        core.sign_in(Some("http://example.com"))
            .await
            .expect_err("http");
        assert_eq!(typed().as_deref(), Some("http://example.com"));
        core.sign_in(Some(&server)).await.expect("sign in");
        assert_eq!(typed(), None);
        if let Err(error) = std::fs::remove_dir_all(dir) {
            log::warn!("remove temp typed dir: {error}");
        }
    }

    #[tokio::test]
    async fn every_address_of_the_default_server_is_stored_as_its_webapp() {
        let api_cell = Arc::new(std::sync::OnceLock::new());
        let website = pointer_server(Arc::clone(&api_cell)).await;
        let webapp = pointer_server(Arc::clone(&api_cell)).await;
        let api = account_server_of("user-default", Some(webapp.clone())).await;
        api_cell.set(api.clone()).expect("api origin");
        let own = account_server("user-own").await;
        let dir = std::env::temp_dir().join(format!("bridge-flows-{}", uuid::Uuid::now_v7()));
        let core = open_account_core(&dir, Arc::new(MemorySecretStore::new()), &webapp);

        for typed in [&website, &webapp, &api] {
            core.sign_in(Some(typed)).await.expect("sign in");
            assert_eq!(core.account().expect("account").server_address, webapp);
            assert!(core.welcome_state().expect("welcome").default_server);
            core.sign_out().await.expect("sign out");
        }

        core.sign_in(Some(&own)).await.expect("own server");
        core.sign_out().await.expect("sign out");
        let remembered = core.welcome_state().expect("welcome");
        assert_eq!(remembered.server_address, own);
        assert!(!remembered.default_server);

        let back = core.sign_in(None).await.expect("default");
        assert_eq!(back.user_id, "user-default");
        assert_eq!(core.account().expect("account").server_address, webapp);

        let empty = core.sign_in(Some("  ")).await.expect_err("empty");
        assert!(matches!(empty, Error::NotBondery { .. }));
        assert!(core.account().expect("account").signed_in);
        if let Err(error) = std::fs::remove_dir_all(dir) {
            log::warn!("remove temp flows dir: {error}");
        }
    }

    fn host_header(raw: &str) -> String {
        raw.lines()
            .find(|line| line.to_ascii_lowercase().starts_with("host:"))
            .map(|line| line.split_once(':').map_or("", |(_, value)| value.trim()))
            .filter(|value| !value.is_empty())
            .unwrap_or("127.0.0.1")
            .to_owned()
    }

    fn manifest_body(origin: &str, webapp: &str) -> String {
        let mut body: serde_json::Value =
            serde_json::from_str(include_str!("../../fixtures/bridge-manifest.json"))
                .expect("fixture");
        body["apiBaseUrl"] = serde_json::json!(origin);
        body["webappUrl"] = serde_json::json!(webapp);
        body["oauth"]["authorizationEndpoint"] =
            serde_json::json!(format!("{origin}/auth/oauth2/authorize"));
        body["oauth"]["tokenEndpoint"] = serde_json::json!(format!("{origin}/auth/oauth2/token"));
        body["oauth"]["revocationEndpoint"] =
            serde_json::json!(format!("{origin}/auth/oauth2/revoke"));
        body["oauth"]["issuer"] = serde_json::json!(format!("{origin}/auth"));
        body.to_string()
    }
}
