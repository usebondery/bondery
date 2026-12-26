use std::path::PathBuf;
use std::sync::{Arc, Mutex, PoisonError};

use uuid::Uuid;

use super::*;
use crate::account::keychain::MemorySecretStore;
use crate::api::test_http::{spawn, TestReply};

const SIGN_OUT: &str = "POST /bridge/devices/current/sign-out";
const TOKEN: &str = "POST /token";
const REVOKE: &str = "POST /revoke";

struct Fixture {
    core: BridgeCore,
    dir: PathBuf,
    calls: Arc<Mutex<Vec<String>>>,
}

impl Fixture {
    /// A signed-in core whose server answers `sign_out_status` to the sign-out route.
    async fn open(sign_out_status: u16) -> Self {
        let calls = Arc::new(Mutex::new(Vec::new()));
        let origin = serve(sign_out_status, Arc::clone(&calls)).await;
        Self::signed_in_to(origin, calls)
    }

    fn signed_in_to(origin: String, calls: Arc<Mutex<Vec<String>>>) -> Self {
        let dir = std::env::temp_dir().join(format!("bridge-sign-out-{}", Uuid::now_v7()));
        let core = BridgeCore::open_with(
            &dir,
            CoreConfig {
                default_server: "https://app.example.test".to_owned(),
                version: "0.1.0".to_owned(),
                platform: None,
                computer_name: "Studio".to_owned(),
            },
            memory_secrets(Arc::new(MemorySecretStore::new())),
            Arc::new(|_| Ok(())),
        )
        .expect("open");
        core.db
            .save_session(&SessionWrite {
                signed_in: true,
                user_id: "user-1".to_owned(),
                display_name: "Ada".to_owned(),
                email: "ada@example.com".to_owned(),
                picture: None,
                server_address: origin.clone(),
                api_origin: origin.clone(),
                supports_sync: true,
                token_endpoint: format!("{origin}/token"),
                revocation_endpoint: format!("{origin}/revoke"),
                client_id: "bondery-bridge".to_owned(),
                resource: origin.clone(),
                issuer: origin,
            })
            .expect("session");
        core.store_refresh_for_test("refresh");
        Self { core, dir, calls }
    }

    fn calls(&self) -> Vec<String> {
        self.calls
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }

    fn assert_signed_out(&self) {
        assert!(!self.core.account().expect("account").signed_in);
        assert!(!self.core.refresh_token_present());
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        if let Err(error) = std::fs::remove_dir_all(&self.dir) {
            log::warn!("remove sign-out fixture: {error}");
        }
    }
}

async fn serve(sign_out_status: u16, calls: Arc<Mutex<Vec<String>>>) -> String {
    spawn(move |path, raw| {
        let method = raw.split_whitespace().next().unwrap_or("");
        calls
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .push(format!("{method} {path}"));
        let (status, body) = match path {
            "/token" => (
                200,
                r#"{"access_token":"access","refresh_token":"rotated","expires_in":3600}"#,
            ),
            "/bridge/devices/current/sign-out" => (sign_out_status, ""),
            _ => (200, ""),
        };
        TestReply {
            status,
            location: None,
            body: body.to_owned(),
        }
    })
    .await
}

#[tokio::test]
async fn sign_out_tells_the_server_and_needs_no_token_revoke() {
    let fixture = Fixture::open(204).await;
    fixture.core.sign_out().await.expect("sign out");
    assert_eq!(fixture.calls(), [TOKEN, SIGN_OUT]);
    fixture.assert_signed_out();
}

#[tokio::test]
async fn an_older_server_without_the_route_gets_the_token_revoke() {
    for status in [404, 401, 502] {
        let fixture = Fixture::open(status).await;
        fixture.core.sign_out().await.expect("sign out");
        assert_eq!(fixture.calls(), [TOKEN, SIGN_OUT, REVOKE], "{status}");
        fixture.assert_signed_out();
    }
}

#[tokio::test]
async fn sign_out_works_while_the_server_cannot_be_reached() {
    // Nothing listens on port 1.
    let fixture = Fixture::signed_in_to("http://127.0.0.1:1".to_owned(), Arc::default());
    fixture.core.sign_out().await.expect("sign out");
    assert_eq!(fixture.calls(), Vec::<String>::new());
    fixture.assert_signed_out();
}
