use base64::Engine;

mod discovery;
mod keychain;
mod loopback;
mod manifest;
mod oauth;
mod tokens;

#[cfg(all(test, feature = "it"))]
mod it;

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use discovery::{discover, http_origin};
use keychain::{refresh_key, SecretStore};
use loopback::{redirect_uri, Callback, Loopback};
use manifest::ServerManifest;
use oauth::{authorize_url, generate_pkce, generate_state};
use tokens::{exchange_code, revoke_refresh, TokenStore};

use crate::api::client::ApiClient;
use crate::api::devices::register_device;
use crate::error::Error;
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

pub type OpenBrowser = Arc<dyn Fn(&str) -> Result<(), Error> + Send + Sync>;

pub struct CoreConfig {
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
    typed_origin: &'a str,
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
    Checking { host: String },
    Waiting { host: String, url: String },
    Failed { code: String, host: String },
}

pub struct BridgeCore {
    pub(crate) db: Database,
    secrets: Arc<dyn SecretStore>,
    pub(crate) http: ApiClient,
    tokens: TokenStore,
    pub(crate) version: String,
    platform: Option<DesktopPlatform>,
    computer_name: String,
    pub(crate) live: Mutex<LiveFlags>,
    pub(crate) open_browser: OpenBrowser,
    sign_in: tokio::sync::Mutex<()>,
    pub(crate) data_dir: PathBuf,
    phase: Mutex<SignInPhase>,
    cancel_sign_in: AtomicBool,
    pub(crate) linkedin: Mutex<LinkedInFlow>,
    pub(crate) run: Mutex<crate::sync::linkedin_run::RunBridge>,
}

impl BridgeCore {
    /// Open the core with the system keychain.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the database cannot open, the HTTP client cannot start, or the stored session cannot be restored.
    pub fn open(
        data_dir: &Path,
        config: CoreConfig,
        open_browser: OpenBrowser,
    ) -> Result<Self, Error> {
        Self::open_with(
            data_dir,
            config,
            Arc::new(keychain::KeyringStore::new()),
            open_browser,
        )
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
            live: Mutex::new(LiveFlags::default()),
            open_browser,
            sign_in: tokio::sync::Mutex::new(()),
            data_dir: data_dir.to_path_buf(),
            phase: Mutex::new(SignInPhase::Idle),
            cancel_sign_in: AtomicBool::new(false),
            linkedin: Mutex::new(LinkedInFlow::new()),
            run: Mutex::new(crate::sync::linkedin_run::RunBridge::new()),
        };
        core.restore_session()?;
        Ok(core)
    }

    /// Project the current tray status.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the live flags or stored facts cannot be read.
    pub fn status(&self) -> Result<StatusProjection, Error> {
        let live = self
            .live
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .clone();
        let facts = load_facts(&self.db, &live, now_unix())?;
        Ok(project_status(&facts))
    }

    /// Read the stored account record.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings rows cannot be read.
    pub fn account(&self) -> Result<AccountRecord, Error> {
        self.db.account()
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

    /// Sign in to a Bondery server. `address` overrides the stored server when present.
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
        result
    }

    fn store_sign_in_result(&self, result: &Result<SignedIn, Error>) {
        match result {
            Ok(_) | Err(Error::Cancelled) => self.set_phase(SignInPhase::Idle),
            Err(error) => self.set_phase(SignInPhase::Failed {
                code: error.code().to_owned(),
                host: error.host().unwrap_or("").to_owned(),
            }),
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

    fn set_phase(&self, phase: SignInPhase) {
        *self
            .phase
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner) = phase;
    }

    /// Sign out, revoke the refresh token, and clear the local session.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when sign-in is running, or the keychain, revoke call, or database write fails.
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
        match self
            .tokens
            .refresh(
                &self.http,
                self.secrets.as_ref(),
                &key,
                &endpoint,
                &client_id,
                &resource,
            )
            .await
        {
            Err(error) if error.is_app_too_old() => {
                self.db.set_update_required(true)?;
                Err(error)
            }
            Err(Error::InvalidGrant) => {
                if let Err(error) = self.secrets.delete(&key) {
                    log::warn!("delete refresh token after invalid grant: {error}");
                }
                self.tokens.clear();
                self.http.set_device_id(None);
                self.db.set_signed_in(false)?;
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
        let status = self.status()?.status_code();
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
        let response = self.http.patch_json_bearer(&url, &request, &token).await?;
        if response.status != 200 {
            return Err(Error::ExchangeFailed);
        }
        let _: BridgeHeartbeatResponse = serde_json::from_str(&response.body)?;
        self.apply_heartbeat(&response.body);
        Ok(())
    }

    #[cfg(all(test, feature = "it"))]
    pub(crate) fn discard_cached_access(&self) {
        self.tokens.clear();
    }

    async fn sign_in_unlocked(&self, address: Option<&str>) -> Result<SignedIn, Error> {
        let (found, platform) = self.begin_sign_in(address).await?;
        let api_origin = http_origin(&found.manifest.api_base_url)?;
        let issued = self.authorize_and_exchange(&found).await?;
        self.complete_sign_in(&found, &api_origin, issued, platform)
            .await
    }

    async fn begin_sign_in(
        &self,
        address: Option<&str>,
    ) -> Result<(discovery::Discovered, DesktopPlatform), Error> {
        self.cancel_sign_in.store(false, Ordering::SeqCst);
        let account = self.db.account()?;
        let typed = address.map_or_else(|| account.server_address.clone(), str::to_owned);
        let checking_host = crate::error::host_of(&if typed.contains("://") {
            typed.clone()
        } else {
            format!("https://{typed}")
        });
        self.set_phase(SignInPhase::Checking {
            host: checking_host,
        });
        let found = match discover(&self.http, &typed, &self.version).await {
            Err(error) if error.is_app_too_old() => {
                self.db.set_update_required(true)?;
                return Err(error);
            }
            other => other?,
        };
        self.db.set_update_required(false)?;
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
        });
        tokio::task::yield_now().await;
        let callback =
            await_callback(&self.open_browser, url, &mut loopback, &self.cancel_sign_in).await?;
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
            typed_origin: &found.typed_origin,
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
                host: crate::error::host_of(&parts.manifest.api_base_url),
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
            server_address: parts.typed_origin.to_owned(),
            api_origin: parts.api_origin.to_owned(),
            supports_sync: parts.manifest.linkedin_connection_sync,
            token_endpoint: parts.manifest.token_endpoint.clone(),
            revocation_endpoint: parts.manifest.revocation_endpoint.clone(),
            client_id: parts.manifest.client_id.clone(),
            resource: parts.manifest.api_base_url.clone(),
            issuer: parts.manifest.issuer.clone(),
        })?;
        self.db.set_update_required(update_required)?;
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
            return Ok(());
        };
        let key = refresh_key(&origin, &user_id);
        if let Some(refresh) = self.secrets.get(&key)? {
            if let (Some(endpoint), Some(client_id)) = (
                account.revocation_endpoint.as_deref(),
                account.client_id.as_deref(),
            ) {
                revoke_refresh(&self.http, endpoint, client_id, &refresh).await?;
            }
        }
        self.secrets.delete(&key)?;
        self.tokens.clear();
        self.http.set_device_id(None);
        self.db.set_signed_in(false)?;
        Ok(())
    }

    async fn rollback(&self, endpoint: &str, client_id: &str, keys: &[&str], refresh: &str) {
        if !endpoint.is_empty() && !refresh.is_empty() {
            if let Err(error) = revoke_refresh(&self.http, endpoint, client_id, refresh).await {
                log::warn!("revoke refresh token during rollback: {error}");
            }
        }
        for key in keys {
            if let Err(error) = self.secrets.delete(key) {
                log::warn!("delete secret {key} during rollback: {error}");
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
                self.db.set_signed_in(false)?;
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

async fn await_callback(
    open_browser: &OpenBrowser,
    url: String,
    loopback: &mut Loopback,
    cancel: &AtomicBool,
) -> Result<Callback, Error> {
    let open_browser = Arc::clone(open_browser);
    let mut browser = tokio::task::spawn_blocking(move || open_browser(&url));
    let pending = loopback.wait(SIGN_IN_TIMEOUT);
    tokio::pin!(pending);
    let cancelled = wait_cancel(cancel);
    tokio::pin!(cancelled);
    tokio::select! {
        biased;
        () = &mut cancelled => Err(Error::Cancelled),
        opened = &mut browser => {
            opened.map_err(|_error| Error::Browser)??;
            tokio::select! {
                biased;
                () = &mut cancelled => Err(Error::Cancelled),
                callback = &mut pending => callback,
            }
        }
        callback = &mut pending => {
            let opened = browser.await.map_err(|_error| Error::Browser)?;
            opened?;
            callback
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
        .filter(|item| {
            item.starts_with("https://")
                || item.starts_with("http://127.0.0.1")
                || item.starts_with("http://localhost")
        })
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
        let core = open_account_core(&dir, Arc::clone(&secrets));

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

    fn open_account_core(dir: &Path, secrets: Arc<MemorySecretStore>) -> BridgeCore {
        let opener: OpenBrowser = Arc::new(complete_loopback);
        BridgeCore::open_with(
            dir,
            CoreConfig {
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
        spawn(move |path, raw| {
            let origin = format!("http://{}", host_header(raw));
            if path.starts_with("/.well-known/bondery") || path.starts_with("/bridge/manifest") {
                return TestReply {
                    status: 200,
                    location: None,
                    body: manifest_body(&origin),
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

    fn host_header(raw: &str) -> String {
        raw.lines()
            .find(|line| line.to_ascii_lowercase().starts_with("host:"))
            .map(|line| line.split_once(':').map_or("", |(_, value)| value.trim()))
            .filter(|value| !value.is_empty())
            .unwrap_or("127.0.0.1")
            .to_owned()
    }

    fn manifest_body(origin: &str) -> String {
        let mut body: serde_json::Value =
            serde_json::from_str(include_str!("../../fixtures/bridge-manifest.json"))
                .expect("fixture");
        body["apiBaseUrl"] = serde_json::json!(origin);
        body["oauth"]["authorizationEndpoint"] =
            serde_json::json!(format!("{origin}/auth/oauth2/authorize"));
        body["oauth"]["tokenEndpoint"] = serde_json::json!(format!("{origin}/auth/oauth2/token"));
        body["oauth"]["revocationEndpoint"] =
            serde_json::json!(format!("{origin}/auth/oauth2/revoke"));
        body["oauth"]["issuer"] = serde_json::json!(format!("{origin}/auth"));
        body.to_string()
    }
}
