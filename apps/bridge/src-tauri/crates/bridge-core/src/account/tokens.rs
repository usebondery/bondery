use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Deserialize;

use crate::account::keychain::{apply_token_result, SecretStore};
use crate::api::client::ApiClient;
use crate::error::Error;

pub struct TokenStore {
    gate: tokio::sync::Mutex<()>,
    access: Mutex<Option<AccessToken>>,
}

struct AccessToken {
    value: String,
    expires_at: Option<Instant>,
}

#[derive(Clone)]
pub struct IssuedTokens {
    pub access_token: String,
    pub refresh_token: Option<String>,
    pub expires_in: Option<u64>,
}

impl TokenStore {
    pub fn new() -> Self {
        Self {
            gate: tokio::sync::Mutex::new(()),
            access: Mutex::new(None),
        }
    }

    pub fn clear(&self) {
        *self
            .access
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner) = None;
    }

    pub fn current_access(&self) -> Option<String> {
        let (value, expires_at) = {
            let slot = self
                .access
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner);
            let token = slot.as_ref()?;
            let current = (token.value.clone(), token.expires_at);
            drop(slot);
            current
        };
        if let Some(expires_at) = expires_at {
            if expires_at <= Instant::now() + Duration::from_secs(60) {
                return None;
            }
        }
        Some(value)
    }

    pub async fn store_issued(
        &self,
        secrets: &dyn SecretStore,
        key: &str,
        issued: &IssuedTokens,
    ) -> Result<(), Error> {
        let _guard = self.gate.lock().await;
        self.store_issued_locked(secrets, key, issued)
    }

    pub async fn refresh(
        &self,
        http: &ApiClient,
        secrets: &dyn SecretStore,
        key: &str,
        token_endpoint: &str,
        client_id: &str,
        resource: &str,
    ) -> Result<String, Error> {
        let _guard = self.gate.lock().await;
        if let Some(access) = self.current_access() {
            return Ok(access);
        }
        let refresh_token = secrets.get(key)?.ok_or(Error::InvalidGrant)?;
        let issued = request_token(
            http,
            token_endpoint,
            &[
                ("grant_type", "refresh_token"),
                ("refresh_token", refresh_token.as_str()),
                ("client_id", client_id),
                ("resource", resource),
            ],
        )
        .await?;
        let refresh_token = issued.refresh_token.clone().unwrap_or(refresh_token);
        let issued = IssuedTokens {
            refresh_token: Some(refresh_token),
            ..issued
        };
        self.store_issued_locked(secrets, key, &issued)?;
        Ok(issued.access_token)
    }

    fn store_issued_locked(
        &self,
        secrets: &dyn SecretStore,
        key: &str,
        issued: &IssuedTokens,
    ) -> Result<(), Error> {
        let mut slot = self
            .access
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        apply_token_result(secrets, key, issued.refresh_token.as_deref(), || {
            let expires_at = issued
                .expires_in
                .map(|seconds| Instant::now() + Duration::from_secs(seconds));
            *slot = Some(AccessToken {
                value: issued.access_token.clone(),
                expires_at,
            });
        })
    }
}

pub async fn exchange_code(
    http: &ApiClient,
    token_endpoint: &str,
    client_id: &str,
    code: &str,
    verifier: &str,
    redirect_uri: &str,
    resource: &str,
) -> Result<IssuedTokens, Error> {
    let issued = request_token(
        http,
        token_endpoint,
        &[
            ("grant_type", "authorization_code"),
            ("code", code),
            ("code_verifier", verifier),
            ("redirect_uri", redirect_uri),
            ("client_id", client_id),
            ("resource", resource),
        ],
    )
    .await?;
    if issued.refresh_token.as_deref().unwrap_or("").is_empty() {
        return Err(Error::ExchangeFailed);
    }
    Ok(issued)
}

pub async fn revoke_refresh(
    http: &ApiClient,
    revocation_endpoint: &str,
    client_id: &str,
    refresh_token: &str,
) -> Result<(), Error> {
    let response = http
        .post_form(
            revocation_endpoint,
            &[
                ("token", refresh_token),
                ("token_type_hint", "refresh_token"),
                ("client_id", client_id),
            ],
        )
        .await?;
    if response.status == 200 || response.status == 400 {
        return Ok(());
    }
    Err(Error::Unreachable {
        host: crate::error::host_of(revocation_endpoint),
    })
}

async fn request_token(
    http: &ApiClient,
    token_endpoint: &str,
    fields: &[(&str, &str)],
) -> Result<IssuedTokens, Error> {
    let response = http.post_form(token_endpoint, fields).await?;
    let body: TokenBody = serde_json::from_str(&response.body).unwrap_or(TokenBody {
        access_token: None,
        refresh_token: None,
        expires_in: None,
        error: None,
    });
    if body.error.as_deref() == Some("invalid_grant") {
        return Err(Error::InvalidGrant);
    }
    if !(200..300).contains(&response.status) {
        return Err(response.rejection(token_endpoint));
    }
    let access_token = body.access_token.filter(|value| !value.is_empty());
    let Some(access_token) = access_token else {
        return Err(response.rejection(token_endpoint));
    };
    Ok(IssuedTokens {
        access_token,
        refresh_token: body.refresh_token.filter(|value| !value.is_empty()),
        expires_in: body.expires_in,
    })
}

#[derive(Deserialize)]
struct TokenBody {
    access_token: Option<String>,
    refresh_token: Option<String>,
    expires_in: Option<u64>,
    error: Option<String>,
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;
    use std::time::Duration;

    use super::*;
    use crate::account::keychain::MemorySecretStore;

    #[tokio::test]
    async fn refreshes_run_one_at_a_time_and_keep_the_rotated_token() {
        let calls = Arc::new(AtomicUsize::new(0));
        let in_flight = Arc::new(AtomicUsize::new(0));
        let peak = Arc::new(AtomicUsize::new(0));
        let calls_task = Arc::clone(&calls);
        let in_flight_task = Arc::clone(&in_flight);
        let peak_task = Arc::clone(&peak);
        let origin = crate::api::test_http::spawn(move |_path, raw| {
            let now = in_flight_task.fetch_add(1, Ordering::SeqCst) + 1;
            peak_task.fetch_max(now, Ordering::SeqCst);
            std::thread::sleep(Duration::from_millis(40));
            in_flight_task.fetch_sub(1, Ordering::SeqCst);
            let next = calls_task.fetch_add(1, Ordering::SeqCst) + 1;
            let _ = raw;
            crate::api::test_http::TestReply {
                status: 200,
                location: None,
                body: format!(
                    "{{\"access_token\":\"access-{next}\",\"refresh_token\":\"refresh-{next}\",\"expires_in\":0}}"
                ),
            }
        })
        .await;
        let http = ApiClient::new("0.1.0").expect("client");
        let secrets = MemorySecretStore::new();
        secrets.set("key", "refresh-0").expect("seed");
        let store = TokenStore::new();
        let endpoint = format!("{origin}/token");
        let first = store.refresh(
            &http,
            &secrets,
            "key",
            &endpoint,
            "bondery-bridge",
            "https://api.example.test",
        );
        let second = store.refresh(
            &http,
            &secrets,
            "key",
            &endpoint,
            "bondery-bridge",
            "https://api.example.test",
        );
        let (left, right) = tokio::join!(first, second);
        assert_ne!(left.expect("first"), "");
        assert_ne!(right.expect("second"), "");
        assert_eq!(peak.load(Ordering::SeqCst), 1);
        assert_eq!(calls.load(Ordering::SeqCst), 2);
        let saved = secrets.get("key").expect("get").expect("refresh");
        assert_eq!(saved, "refresh-2");
    }
}
