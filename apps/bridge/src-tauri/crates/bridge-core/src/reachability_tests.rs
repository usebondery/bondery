use std::future::Future;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, PoisonError};

use jiff::tz::TimeZone;
use uuid::Uuid;

use crate::account::{memory_secrets, BridgeCore, CoreConfig, MemorySecretStore};
use crate::api::test_http::{spawn, TestReply};
use crate::error::Error;
use crate::settings::SessionWrite;
use crate::sync::run::{
    DiscoverResult, EnrichOutcome, InstantPacer, RunTrigger, SessionState, SyncConnector,
};
use crate::sync::state::{upsert_connector, ConnectorRow, LINKEDIN};

const GATEWAY_PAGE: &str = "<html><body><h1>502 Bad Gateway</h1></body></html>";
const UNAVAILABLE: &str = r#"{"error":{"code":"unavailable"}}"#;
const NOW: i64 = 1_797_258_600;

/// The answer of one route.
#[derive(Clone, Copy)]
struct Reply(u16, &'static str);

struct Routes {
    token: Reply,
    heartbeat: Reply,
    lease: Reply,
}

const UP: Routes = Routes {
    token: Reply(
        200,
        r#"{"access_token":"access","refresh_token":"refresh","expires_in":0}"#,
    ),
    heartbeat: Reply(
        200,
        include_str!("../fixtures/bridge-heartbeat-response.json"),
    ),
    lease: Reply(502, GATEWAY_PAGE),
};

async fn serve_routes(routes: Arc<Mutex<Routes>>, leases: Arc<AtomicUsize>) -> String {
    spawn(move |path, _raw| {
        let routes = routes.lock().unwrap_or_else(PoisonError::into_inner);
        let Reply(status, body) = if path.contains("/token") {
            routes.token
        } else if path.contains("/bridge/devices/current") {
            routes.heartbeat
        } else {
            leases.fetch_add(1, Ordering::SeqCst);
            routes.lease
        };
        drop(routes);
        TestReply {
            status,
            location: None,
            body: body.to_owned(),
        }
    })
    .await
}

struct Fixture {
    core: BridgeCore,
    dir: PathBuf,
    routes: Arc<Mutex<Routes>>,
    leases: Arc<AtomicUsize>,
}

impl Fixture {
    async fn open() -> Self {
        let routes = Arc::new(Mutex::new(UP));
        let leases = Arc::new(AtomicUsize::new(0));
        let origin = serve_routes(Arc::clone(&routes), Arc::clone(&leases)).await;
        let dir = std::env::temp_dir().join(format!("bridge-reach-{}", Uuid::now_v7()));
        let secrets = Arc::new(MemorySecretStore::new());
        let core = BridgeCore::open_with(
            &dir,
            CoreConfig {
                default_server: "https://app.example.test".to_owned(),
                version: "0.1.0".to_owned(),
                platform: None,
                // The heartbeat fixture names this computer, so no other one synced.
                computer_name: "Studio".to_owned(),
            },
            memory_secrets(Arc::clone(&secrets)),
            Arc::new(|_| Ok(())),
        )
        .expect("open");
        seed(&core, &origin);
        Self {
            core,
            dir,
            routes,
            leases,
        }
    }

    fn serve(&self, change: impl FnOnce(&mut Routes)) {
        change(&mut self.routes.lock().unwrap_or_else(PoisonError::into_inner));
    }

    fn status(&self) -> String {
        self.core.status().expect("status").status_code()
    }

    async fn run(&self) -> Result<(), Error> {
        self.core
            .run_linkedin(
                RunTrigger::Manual,
                &SignedInConnector,
                &InstantPacer,
                NOW,
                &TimeZone::UTC,
            )
            .await
            .map(|_| ())
    }
}

/// A signed-in account on `origin` with a connected `LinkedIn` that synced just now.
fn seed(core: &BridgeCore, origin: &str) {
    core.db
        .save_session(&SessionWrite {
            signed_in: true,
            user_id: "user-1".to_owned(),
            display_name: "Ada".to_owned(),
            email: "ada@example.com".to_owned(),
            picture: None,
            server_address: origin.to_owned(),
            api_origin: origin.to_owned(),
            supports_sync: true,
            token_endpoint: format!("{origin}/token"),
            revocation_endpoint: format!("{origin}/revoke"),
            client_id: "bondery-bridge".to_owned(),
            resource: origin.to_owned(),
            issuer: origin.to_owned(),
        })
        .expect("session");
    core.store_refresh_for_test("refresh");
    upsert_connector(
        &core.db,
        &ConnectorRow {
            api_origin: origin.to_owned(),
            user_id: "user-1".to_owned(),
            connector: LINKEDIN.to_owned(),
            account_ref: "ada".to_owned(),
            account_label: None,
            watermark_ms: Some(1),
            recent_urns: "[]".to_owned(),
            session: "signed_in".to_owned(),
            last_success_at: Some(crate::linkedin::now_ms() / 1000),
            throttle_day: None,
            throttle_streak: 0,
            watching: false,
        },
    )
    .expect("connector");
}

impl Drop for Fixture {
    fn drop(&mut self) {
        if let Err(error) = std::fs::remove_dir_all(&self.dir) {
            log::warn!("remove reachability fixture: {error}");
        }
    }
}

struct SignedInConnector;

impl SyncConnector for SignedInConnector {
    fn session(&self) -> impl Future<Output = SessionState> + Send {
        std::future::ready(SessionState::SignedIn)
    }

    fn discover(
        &self,
        _watermark_ms: Option<i64>,
        _recent_urns: &[String],
    ) -> impl Future<Output = Result<DiscoverResult, Error>> + Send {
        std::future::ready(Err(Error::Message("no lease, so no discover".to_owned())))
    }

    fn enrich(&self, _handle: &str) -> impl Future<Output = EnrichOutcome> + Send {
        std::future::ready(EnrichOutcome::Failed)
    }
}

#[tokio::test]
async fn a_gateway_page_or_503_at_the_token_refresh_is_server_unreachable() {
    for reply in [Reply(502, GATEWAY_PAGE), Reply(503, UNAVAILABLE)] {
        let fixture = Fixture::open().await;
        fixture.serve(|routes| routes.token = reply);
        let error = fixture.run().await.expect_err("run");
        assert_eq!(error.code(), "unreachable");
        assert_eq!(fixture.status(), "server_unreachable");
        assert_eq!(fixture.leases.load(Ordering::SeqCst), 0);
        assert!(fixture.core.refresh_token_present());
        assert!(fixture.core.account().expect("account").signed_in);
    }
}

#[tokio::test]
async fn a_gateway_page_without_a_5xx_is_server_unreachable() {
    let fixture = Fixture::open().await;
    fixture.serve(|routes| routes.heartbeat = Reply(404, "404 page not found"));
    fixture
        .core
        .refresh_linkedin_elsewhere()
        .await
        .expect_err("heartbeat");
    assert_eq!(fixture.status(), "server_unreachable");
}

#[tokio::test]
async fn a_502_at_the_lease_is_server_unreachable() {
    let fixture = Fixture::open().await;
    let error = fixture.run().await.expect_err("run");
    assert_eq!(error.code(), "unreachable");
    assert_eq!(fixture.leases.load(Ordering::SeqCst), 1);
    assert_eq!(fixture.status(), "server_unreachable");
}

#[tokio::test]
async fn a_502_at_the_heartbeat_clears_at_the_next_success() {
    let fixture = Fixture::open().await;
    fixture.serve(|routes| routes.heartbeat = Reply(502, GATEWAY_PAGE));
    let mut changes = fixture.core.changes();
    fixture
        .core
        .refresh_linkedin_elsewhere()
        .await
        .expect_err("heartbeat");
    assert_eq!(fixture.status(), "server_unreachable");
    assert!(changes.has_changed().expect("sender alive"));
    changes.mark_unchanged();

    fixture.serve(|routes| routes.heartbeat = UP.heartbeat);
    fixture
        .core
        .refresh_linkedin_elsewhere()
        .await
        .expect("heartbeat");
    assert_eq!(fixture.status(), "ok");
    assert!(changes.has_changed().expect("sender alive"));
}

#[tokio::test]
async fn a_refusal_that_is_json_does_not_claim_the_server_is_down() {
    let fixture = Fixture::open().await;
    fixture.serve(|routes| routes.lease = Reply(403, UNAVAILABLE));
    let error = fixture.run().await.expect_err("run");
    assert_eq!(error.code(), "exchange_failed");
    assert_eq!(fixture.status(), "ok");
}

#[tokio::test]
async fn invalid_grant_still_signs_out() {
    let fixture = Fixture::open().await;
    fixture.serve(|routes| routes.token = Reply(400, r#"{"error":"invalid_grant"}"#));
    let error = fixture.run().await.expect_err("run");
    assert!(matches!(error, Error::InvalidGrant));
    assert_eq!(fixture.status(), "signed_out");
    assert!(!fixture.core.refresh_token_present());
}

#[tokio::test]
async fn a_426_at_the_heartbeat_asks_for_an_update_until_the_server_accepts() {
    let fixture = Fixture::open().await;
    fixture.serve(|routes| routes.heartbeat = Reply(426, ""));
    fixture
        .core
        .refresh_linkedin_elsewhere()
        .await
        .expect_err("heartbeat");
    assert_eq!(fixture.status(), "update_required");

    fixture.serve(|routes| routes.heartbeat = UP.heartbeat);
    fixture
        .core
        .refresh_linkedin_elsewhere()
        .await
        .expect("heartbeat");
    assert_eq!(fixture.status(), "ok");
}
