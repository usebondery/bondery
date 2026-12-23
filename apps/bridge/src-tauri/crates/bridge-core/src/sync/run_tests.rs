use std::sync::Mutex;

use uuid::Uuid;

use super::*;
use crate::settings::{Database, SessionWrite};
use crate::shell::{plan_notice, NoticeInput, NoticeLedger};
use crate::sync::cleanup::{remove_all_data, MemoryCleanupHost};
use crate::sync::state::{upsert_connector, ConnectorRow};

struct FakeConnector {
    session: SessionState,
    discover: DiscoverResult,
    enrich: Mutex<Vec<EnrichOutcome>>,
    discover_calls: Mutex<u32>,
    session_calls: Mutex<u32>,
}

impl FakeConnector {
    fn new(discover: DiscoverResult) -> Self {
        Self {
            session: SessionState::SignedIn,
            discover,
            enrich: Mutex::new(Vec::new()),
            discover_calls: Mutex::new(0),
            session_calls: Mutex::new(0),
        }
    }
}

impl SyncConnector for FakeConnector {
    fn session(&self) -> impl std::future::Future<Output = SessionState> + Send {
        *self.session_calls.lock().expect("session") += 1;
        std::future::ready(self.session)
    }

    fn discover(
        &self,
        _watermark_ms: Option<i64>,
        _recent_urns: &[String],
    ) -> impl std::future::Future<Output = Result<DiscoverResult, Error>> + Send {
        *self.discover_calls.lock().expect("discover") += 1;
        std::future::ready(Ok(self.discover.clone()))
    }

    fn enrich(&self, _handle: &str) -> impl std::future::Future<Output = EnrichOutcome> + Send {
        let mut queue = self.enrich.lock().expect("enrich");
        let outcome = if queue.is_empty() {
            EnrichOutcome::Ok(sample_enrichment())
        } else {
            queue.remove(0)
        };
        std::future::ready(outcome)
    }
}

struct FakeApi {
    lease: Mutex<Lease>,
    calls: Mutex<Vec<String>>,
}

impl FakeApi {
    fn grant() -> Self {
        Self {
            lease: Mutex::new(Lease::Granted {
                run_id: "33333333-3333-4333-8333-333333333333".to_owned(),
            }),
            calls: Mutex::new(Vec::new()),
        }
    }

    fn too_soon() -> Self {
        Self {
            lease: Mutex::new(Lease::TooSoon {
                device_name: "MacBook Pro".to_owned(),
                last_started_at: "2026-12-14T02:14:00Z".to_owned(),
                next_allowed_at: 1_797_300_000,
            }),
            calls: Mutex::new(Vec::new()),
        }
    }

    fn record(&self, call: &str) {
        self.calls.lock().expect("calls").push(call.to_owned());
    }

    fn calls(&self) -> Vec<String> {
        self.calls.lock().expect("calls").clone()
    }
}

impl RunApi for FakeApi {
    fn lease(
        &self,
        trigger: &str,
    ) -> impl std::future::Future<Output = Result<Lease, Error>> + Send {
        self.record(&format!("lease:{trigger}"));
        std::future::ready(Ok(self.lease.lock().expect("lease").clone()))
    }

    fn import_batch(
        &self,
        run_id: &str,
        batch: &[ConnectionItem],
    ) -> impl std::future::Future<Output = Result<(), Error>> + Send {
        self.record(&format!("import:{run_id}:{}", batch.len()));
        std::future::ready(Ok(()))
    }

    fn enrich_one(
        &self,
        run_id: &str,
        handle: &str,
        _enrichment: &serde_json::Value,
    ) -> impl std::future::Future<Output = Result<(), Error>> + Send {
        self.record(&format!("enrich:{run_id}:{handle}"));
        std::future::ready(Ok(()))
    }

    fn finish(
        &self,
        run_id: &str,
        status: &str,
        _error: Option<&str>,
    ) -> impl std::future::Future<Output = Result<(), Error>> + Send {
        self.record(&format!("finish:{run_id}:{status}"));
        std::future::ready(Ok(()))
    }
}

fn sample_enrichment() -> serde_json::Value {
    serde_json::json!({
        "completeness": 1.0,
        "sections": {
            "bio": "ok",
            "education": "empty",
            "identity": "ok",
            "location": "ok",
            "workHistory": "empty"
        }
    })
}

fn person(handle: &str) -> ConnectionItem {
    ConnectionItem {
        connected_at: "2026-12-14T12:00:00.000Z".to_owned(),
        first_name: "Sam".to_owned(),
        handle: handle.to_owned(),
        headline: None,
        last_name: "Example".to_owned(),
        photo_url: None,
    }
}

fn empty_discover() -> DiscoverResult {
    DiscoverResult {
        connections: Vec::new(),
        recent_urns: vec!["urn:li:fsd_connection:1".to_owned()],
        stop_reason: DiscoverStop::Watermark,
        watermark_ms: Some(1_700_000_000_000),
    }
}

fn three_new() -> DiscoverResult {
    DiscoverResult {
        connections: vec![person("ada"), person("grace"), person("lin")],
        recent_urns: vec!["urn:a".to_owned()],
        stop_reason: DiscoverStop::Watermark,
        watermark_ms: Some(1_800_000_000_000),
    }
}

struct Fixture {
    dir: std::path::PathBuf,
    db: Database,
}

impl Fixture {
    fn open() -> Self {
        let dir = std::env::temp_dir().join(format!("bridge-run-{}", Uuid::now_v7()));
        let db = Database::open(&dir.join("bridge.sqlite")).expect("open");
        db.save_session(&SessionWrite {
            signed_in: true,
            user_id: "user-1".to_owned(),
            display_name: "Ada".to_owned(),
            email: "ada@example.com".to_owned(),
            picture: None,
            server_address: "https://usebondery.com".to_owned(),
            api_origin: "https://api.example.test".to_owned(),
            supports_sync: true,
            token_endpoint: "https://api.example.test/token".to_owned(),
            revocation_endpoint: "https://api.example.test/revoke".to_owned(),
            client_id: "bondery-bridge".to_owned(),
            resource: "https://api.example.test".to_owned(),
            issuer: "https://api.example.test/auth".to_owned(),
        })
        .expect("session");
        upsert_connector(
            &db,
            &ConnectorRow {
                api_origin: "https://api.example.test".to_owned(),
                user_id: "user-1".to_owned(),
                connector: LINKEDIN.to_owned(),
                account_ref: "ada".to_owned(),
                account_label: Some("Ada".to_owned()),
                watermark_ms: Some(1_700_000_000_000),
                recent_urns: "[]".to_owned(),
                session: "signed_in".to_owned(),
                last_success_at: Some(1_700_000_000),
                throttle_day: None,
                throttle_streak: 0,
                watching: true,
            },
        )
        .expect("connector");
        Self { dir, db }
    }

    fn request(&self) -> RunRequest<'_> {
        RunRequest {
            db: &self.db,
            api_origin: "https://api.example.test",
            user_id: "user-1",
            trigger: "schedule",
            now: 1_797_258_600,
            local_day: "2026-12-14",
            signed_in: true,
            paused: false,
            version_ok: true,
            supports_sync: true,
        }
    }

    fn watermark(&self) -> Option<i64> {
        connector_row(&self.db, "https://api.example.test", "user-1", LINKEDIN)
            .expect("row")
            .and_then(|row| row.watermark_ms)
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        if let Err(error) = std::fs::remove_dir_all(&self.dir) {
            log::warn!("remove run fixture: {error}");
        }
    }
}

#[tokio::test]
async fn nothing_new_is_one_discover_request() {
    let fixture = Fixture::open();
    let connector = FakeConnector::new(empty_discover());
    let api = FakeApi::grant();
    let outcome = execute_run(&fixture.request(), &connector, &api, &InstantPacer)
        .await
        .expect("run");
    assert_eq!(outcome.status, "ok");
    assert_eq!(*connector.discover_calls.lock().expect("d"), 1);
    assert_eq!(
        api.calls()
            .iter()
            .filter(|call| call.starts_with("import:"))
            .count(),
        0
    );
}

#[tokio::test]
async fn three_new_connections_use_one_import_batch() {
    let fixture = Fixture::open();
    let connector = FakeConnector::new(three_new());
    let api = FakeApi::grant();
    let outcome = execute_run(&fixture.request(), &connector, &api, &InstantPacer)
        .await
        .expect("run");
    assert_eq!(outcome.status, "ok");
    assert_eq!(outcome.imported, 3);
    let imports: Vec<_> = api
        .calls()
        .into_iter()
        .filter(|call| call.starts_with("import:"))
        .collect();
    assert_eq!(
        imports,
        vec!["import:33333333-3333-4333-8333-333333333333:3"]
    );
    assert_eq!(fixture.watermark(), Some(1_800_000_000_000));
}

#[tokio::test]
async fn crash_resume_continues_from_the_cursor() {
    let fixture = Fixture::open();
    let mut row = SyncRunRow {
        id: "33333333-3333-4333-8333-333333333333".to_owned(),
        api_origin: "https://api.example.test".to_owned(),
        user_id: "user-1".to_owned(),
        connector: LINKEDIN.to_owned(),
        account_ref: "ada".to_owned(),
        trigger: "schedule".to_owned(),
        status: "running".to_owned(),
        started_at: "1797258600".to_owned(),
        finished_at: None,
        cursor_json: None,
        discovered: 3,
        imported: 0,
        enriched: 0,
        failed: 0,
        error_code: None,
    };
    let cursor = Cursor {
        phase: "import".to_owned(),
        candidates: vec![person("ada"), person("grace"), person("lin")],
        imported: 0,
        pending_enrich: Vec::new(),
        enriched: Vec::new(),
        watermark_ms: Some(1_800_000_000_000),
        recent_urns: vec!["urn:a".to_owned()],
        stop_reason: "watermark".to_owned(),
    };
    row.cursor_json = Some(serde_json::to_string(&cursor).expect("cursor"));
    insert_sync_run(&fixture.db, &row).expect("insert");
    let connector = FakeConnector::new(three_new());
    let api = FakeApi::grant();
    let outcome = execute_run(&fixture.request(), &connector, &api, &InstantPacer)
        .await
        .expect("resume");
    assert_eq!(outcome.status, "ok");
    assert_eq!(*connector.discover_calls.lock().expect("d"), 0);
    assert!(api.calls().iter().any(|call| call.starts_with("import:")));
    assert!(!api.calls().iter().any(|call| call.starts_with("lease:")));
}

#[tokio::test]
async fn lease_409_is_synced_elsewhere() {
    let fixture = Fixture::open();
    let connector = FakeConnector::new(empty_discover());
    let api = FakeApi::too_soon();
    let outcome = execute_run(&fixture.request(), &connector, &api, &InstantPacer)
        .await
        .expect("run");
    assert_eq!(outcome.status, "synced_elsewhere");
    let elsewhere = outcome.elsewhere.expect("elsewhere");
    assert_eq!(elsewhere.device_name, "MacBook Pro");
    assert_eq!(elsewhere.next_allowed_at, 1_797_300_000);
    assert_eq!(*connector.discover_calls.lock().expect("d"), 0);
}

#[tokio::test]
async fn paused_makes_no_requests() {
    let fixture = Fixture::open();
    fixture.db.set_paused(true).expect("pause");
    let connector = FakeConnector::new(three_new());
    let api = FakeApi::grant();
    let mut request = fixture.request();
    request.paused = true;
    let outcome = execute_run(&request, &connector, &api, &InstantPacer)
        .await
        .expect("run");
    assert_eq!(outcome.status, "paused");
    assert_eq!(api.calls(), [] as [String; 0]);
    assert_eq!(*connector.session_calls.lock().expect("s"), 0);
    assert_eq!(*connector.discover_calls.lock().expect("d"), 0);
}

#[tokio::test]
async fn throttle_on_enrich_item_two_keeps_item_one_and_the_watermark() {
    let fixture = Fixture::open();
    let mut connector = FakeConnector::new(three_new());
    connector.enrich = Mutex::new(vec![
        EnrichOutcome::Ok(sample_enrichment()),
        EnrichOutcome::Throttled,
    ]);
    let api = FakeApi::grant();
    let outcome = execute_run(&fixture.request(), &connector, &api, &InstantPacer)
        .await
        .expect("run");
    assert_eq!(outcome.status, "throttled");
    assert_eq!(outcome.enriched, 1);
    assert_eq!(fixture.watermark(), Some(1_700_000_000_000));
    assert_eq!(
        api.calls()
            .into_iter()
            .filter(|call| call.starts_with("enrich:"))
            .count(),
        1
    );
}

#[tokio::test]
async fn auth_required_notifies_once() {
    let fixture = Fixture::open();
    let mut connector = FakeConnector::new(empty_discover());
    connector.session = SessionState::SignedOut;
    let api = FakeApi::grant();
    let outcome = execute_run(&fixture.request(), &connector, &api, &InstantPacer)
        .await
        .expect("run");
    assert_eq!(outcome.status, "auth_required");
    let ledger = NoticeLedger::default();
    let input = NoticeInput {
        status: "auth_required",
        previously_signed_in: true,
        throttle_streak: 0,
        attention_opt_in: true,
        people_opt_in: false,
        added_count: 0,
        names: &[],
        host: "example.test",
        weekday: "Monday",
        now: 1_797_258_600,
        local_day: "2026-12-14",
        locale: "en",
        ledger: &ledger,
    };
    let first = plan_notice(&input).expect("first");
    let mut ledger = ledger;
    crate::shell::commit_notice(&mut ledger, first.kind, 1_797_258_600, "2026-12-14");
    let again = NoticeInput {
        status: "auth_required",
        previously_signed_in: true,
        throttle_streak: 0,
        attention_opt_in: true,
        people_opt_in: false,
        added_count: 0,
        names: &[],
        host: "example.test",
        weekday: "Monday",
        now: 1_797_258_600,
        local_day: "2026-12-14",
        locale: "en",
        ledger: &ledger,
    };
    assert!(plan_notice(&again).is_none());
}

#[test]
fn watchdog_fires_once_per_streak() {
    assert!(watchdog_due(Some(1_000), 1_000 + 3 * 86_400));
    assert!(!watchdog_due(Some(1_000), 1_000 + 2 * 86_400));
    let ledger = NoticeLedger::default();
    let input = NoticeInput {
        status: "stale",
        previously_signed_in: true,
        throttle_streak: 0,
        attention_opt_in: true,
        people_opt_in: false,
        added_count: 0,
        names: &[],
        host: "example.test",
        weekday: "Monday",
        now: 1_000 + 3 * 86_400,
        local_day: "2026-12-14",
        locale: "en",
        ledger: &ledger,
    };
    let first = plan_notice(&input).expect("watchdog");
    let mut ledger = ledger;
    crate::shell::commit_notice(&mut ledger, first.kind, 1_000 + 3 * 86_400, "2026-12-14");
    let again = NoticeInput {
        status: "stale",
        previously_signed_in: true,
        throttle_streak: 0,
        attention_opt_in: true,
        people_opt_in: false,
        added_count: 0,
        names: &[],
        host: "example.test",
        weekday: "Monday",
        now: 1_000 + 3 * 86_400,
        local_day: "2026-12-14",
        locale: "en",
        ledger: &ledger,
    };
    assert!(plan_notice(&again).is_none());
    crate::shell::reconcile(&mut ledger, "ok");
    let next = NoticeInput {
        status: "stale",
        previously_signed_in: true,
        throttle_streak: 0,
        attention_opt_in: true,
        people_opt_in: false,
        added_count: 0,
        names: &[],
        host: "example.test",
        weekday: "Monday",
        now: 1_000 + 3 * 86_400,
        local_day: "2026-12-14",
        locale: "en",
        ledger: &ledger,
    };
    assert!(plan_notice(&next).is_some());
}

#[tokio::test]
async fn cleanup_removes_every_listed_item() {
    use std::sync::Arc;

    use crate::account::{memory_secrets, MemorySecretStore};
    use crate::platform::DesktopPlatform;
    use crate::{BridgeCore, CoreConfig, OpenBrowser};

    let dir = std::env::temp_dir().join(format!("bridge-clean-{}", Uuid::now_v7()));
    std::fs::create_dir_all(dir.join("webview").join("linkedin")).expect("dir");
    std::fs::write(dir.join("webview").join("linkedin").join("cookies"), b"x").expect("cookie");
    let secrets = Arc::new(MemorySecretStore::new());
    let opener: OpenBrowser = Arc::new(|_url: &str| Ok(()));
    let core = BridgeCore::open_with(
        &dir,
        CoreConfig {
            version: "0.1.0".to_owned(),
            platform: Some(DesktopPlatform::Macos),
            computer_name: "Studio".to_owned(),
        },
        memory_secrets(Arc::clone(&secrets)),
        opener,
    )
    .expect("core");
    core.db
        .save_session(&SessionWrite {
            signed_in: true,
            user_id: "user-1".to_owned(),
            display_name: "Ada".to_owned(),
            email: "ada@example.com".to_owned(),
            picture: None,
            server_address: "https://usebondery.com".to_owned(),
            api_origin: "https://api.example.test".to_owned(),
            supports_sync: true,
            token_endpoint: "https://api.example.test/token".to_owned(),
            revocation_endpoint: "https://api.example.test/revoke".to_owned(),
            client_id: "bondery-bridge".to_owned(),
            resource: "https://api.example.test".to_owned(),
            issuer: "https://api.example.test/auth".to_owned(),
        })
        .expect("session");
    secrets.put(
        "bondery-bridge:https://api.example.test:user-1",
        "refresh-token-value",
    );
    let host = MemoryCleanupHost::new();
    remove_all_data(&core, &host).await.expect("cleanup");
    assert!(secrets
        .read("bondery-bridge:https://api.example.test:user-1")
        .is_none());
    assert!(!dir.join("bridge.sqlite").exists());
    assert!(!*host.webview.lock().expect("webview"));
    assert!(!*host.autostart.lock().expect("autostart"));
    assert!(!dir.exists());
}
