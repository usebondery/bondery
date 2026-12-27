use std::sync::Arc;
use std::time::Duration;

use super::{BridgeCore, CoreConfig, OpenBrowser};
use crate::account::keychain::{refresh_key, MemorySecretStore, SecretStore};
use crate::error::Error;
use crate::platform::DesktopPlatform;

/// Headless sign-in against a running API.
///
/// `BRIDGE_IT_API` is the API origin. `BRIDGE_IT_SESSION` is a Better Auth bearer token.
/// The test returns immediately when `BRIDGE_IT_API` is unset.
#[tokio::test]
async fn sign_in_refresh_twice_and_sign_out_rejects_the_refresh_token() {
    let Some(api) = it_api() else {
        return;
    };
    let session = std::env::var("BRIDGE_IT_SESSION")
        .expect("BRIDGE_IT_SESSION is required when BRIDGE_IT_API is set");
    let secrets = Arc::new(MemorySecretStore::new());
    let dir = std::env::temp_dir().join(format!("bridge-it-{}", uuid::Uuid::now_v7()));
    let core = open_it_core(&dir, &session, Arc::clone(&secrets)).expect("open");

    let signed = core.sign_in(Some(&api)).await.expect("sign in");
    let key = refresh_key(&signed.api_origin, &signed.user_id);
    core.discard_cached_access();
    core.refresh_access_token().await.expect("first refresh");
    core.discard_cached_access();
    core.refresh_access_token().await.expect("second refresh");
    let refresh = secrets.get(&key).expect("secret").expect("refresh token");
    let endpoint = core
        .account()
        .expect("account")
        .token_endpoint
        .expect("token endpoint");
    let resource = core.account().expect("account").resource.expect("resource");
    core.sign_out().await.expect("sign out");
    assert_refresh_rejected(&endpoint, &refresh, &resource)
        .await
        .expect("refresh rejected");
    if let Err(error) = std::fs::remove_dir_all(dir) {
        log::warn!("remove temp it dir: {error}");
    }
}

fn it_api() -> Option<String> {
    match std::env::var("BRIDGE_IT_API") {
        Ok(value) if !value.trim().is_empty() => Some(value),
        _ => None,
    }
}

fn open_it_core(
    dir: &std::path::Path,
    session: &str,
    secrets: Arc<MemorySecretStore>,
) -> Result<BridgeCore, Error> {
    let session_for_open = session.to_owned();
    let opener: OpenBrowser =
        Arc::new(move |url: &str| authorize_in_thread(&session_for_open, url));
    BridgeCore::open_with(
        dir,
        CoreConfig {
            default_server: "https://app.example.test".to_owned(),
            version: env!("CARGO_PKG_VERSION").to_owned(),
            platform: Some(DesktopPlatform::Macos),
            computer_name: "Bridge IT".to_owned(),
        },
        secrets as Arc<dyn SecretStore>,
        opener,
    )
}

fn authorize_in_thread(session: &str, url: &str) -> Result<(), Error> {
    let session = session.to_owned();
    let url = url.to_owned();
    std::thread::spawn(move || {
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .map_err(|_error| Error::Browser)?;
        runtime.block_on(authorize_with_session(&session, &url))
    })
    .join()
    .map_err(|_error| Error::Browser)?
}

async fn assert_refresh_rejected(
    endpoint: &str,
    refresh: &str,
    resource: &str,
) -> Result<(), Error> {
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|_error| Error::Browser)?;
    let response = client
        .post(endpoint)
        .header("x-bondery-bridge-version", env!("CARGO_PKG_VERSION"))
        .form(&[
            ("grant_type", "refresh_token"),
            ("refresh_token", refresh),
            ("client_id", "bondery-bridge"),
            ("resource", resource),
        ])
        .send()
        .await
        .map_err(|_error| Error::Browser)?;
    let status = response.status();
    let body = response.text().await.map_err(|_error| Error::Browser)?;
    let parsed: serde_json::Value = serde_json::from_str(&body).unwrap_or(serde_json::Value::Null);
    assert_eq!(
        parsed.get("error").and_then(|item| item.as_str()),
        Some("invalid_grant"),
        "status {status} body {body}"
    );
    Ok(())
}

async fn authorize_with_session(session: &str, authorize_url: &str) -> Result<(), Error> {
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|_error| Error::Browser)?;
    let response = client
        .get(authorize_url)
        .header("authorization", format!("Bearer {session}"))
        .header("x-bondery-bridge-version", env!("CARGO_PKG_VERSION"))
        .send()
        .await
        .map_err(|_error| Error::Browser)?;
    let location = response
        .headers()
        .get("location")
        .and_then(|value| value.to_str().ok())
        .map(str::to_owned);
    if !(response.status().is_redirection() || response.status().is_success()) {
        return Err(Error::Browser);
    }
    let Some(location) = location else {
        return Err(Error::Browser);
    };
    follow(&client, session, authorize_url, &location).await
}

async fn follow(
    client: &reqwest::Client,
    session: &str,
    base: &str,
    location: &str,
) -> Result<(), Error> {
    let mut base = base.to_owned();
    let mut location = location.to_owned();
    for _ in 0..5 {
        let url = url::Url::parse(&base)
            .map_err(|_error| Error::Browser)?
            .join(&location)
            .map_err(|_error| Error::Browser)?;
        if url.host_str() == Some("127.0.0.1") {
            client
                .get(url)
                .send()
                .await
                .map_err(|_error| Error::Browser)?;
            return Ok(());
        }
        let oauth_query = url
            .query_pairs()
            .find(|(key, _)| key == "oauth_query")
            .map(|(_, value)| value.into_owned());
        let Some(oauth_query) = oauth_query else {
            return Err(Error::Browser);
        };
        let api = std::env::var("BRIDGE_IT_API").map_err(|_error| Error::Browser)?;
        let api = api.trim_end_matches('/').to_owned();
        let response = client
            .post(format!("{api}/auth/oauth2/consent"))
            .header("authorization", format!("Bearer {session}"))
            .header("x-bondery-bridge-version", env!("CARGO_PKG_VERSION"))
            .json(&serde_json::json!({
                "accept": true,
                "oauth_query": oauth_query,
            }))
            .send()
            .await
            .map_err(|_error| Error::Browser)?;
        let body: serde_json::Value = response.json().await.map_err(|_error| Error::Browser)?;
        let next = ["redirect_uri", "redirect_to", "url"]
            .iter()
            .find_map(|key| body.get(*key).and_then(|item| item.as_str()))
            .ok_or(Error::Browser)?;
        next.clone_into(&mut location);
        base = api;
    }
    Err(Error::Browser)
}
