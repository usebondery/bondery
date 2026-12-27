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
    enriched: Mutex<Vec<String>>,
}

impl FakeConnector {
    fn new(discover: DiscoverResult) -> Self {
        Self {
            session: SessionState::SignedIn,
            discover,
            enrich: Mutex::new(Vec::new()),
            discover_calls: Mutex::new(0),
            session_calls: Mutex::new(0),
            enriched: Mutex::new(Vec::new()),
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

    fn enrich(&self, handle: &str) -> impl std::future::Future<Output = EnrichOutcome> + Send {
        self.enriched
            .lock()
            .expect("enriched")
            .push(handle.to_owned());
        let mut queue = self.enrich.lock().expect("enrich");
        let outcome = if queue.is_empty() {
            EnrichOutcome::Ok(sample_enrichment())
        } else {
            queue.remove(0)
        };
        std::future::ready(outcome)
    }
}

type Report = fn() -> Result<(), Error>;

struct FakeApi {
    lease: Mutex<Lease>,
    calls: Mutex<Vec<String>>,
    /// `None` makes the candidate request fail.
    candidates: Option<Vec<String>>,
    failure_report: Report,
    rejected: Option<&'static str>,
}

impl FakeApi {
    fn grant() -> Self {
        Self {
            lease: Mutex::new(Lease::Granted {
                run_id: "33333333-3333-4333-8333-333333333333".to_owned(),
            }),
            calls: Mutex::new(Vec::new()),
            candidates: Some(Vec::new()),
            failure_report: || Ok(()),
            rejected: None,
        }
    }

    fn with_candidates(handles: &[&str]) -> Self {
        Self {
            candidates: Some(handles.iter().map(|&handle| handle.to_owned()).collect()),
            ..Self::grant()
        }
    }

    fn count(&self, prefix: &str) -> usize {
        self.calls()
            .iter()
            .filter(|call| call.starts_with(prefix))
            .count()
    }

    fn too_soon() -> Self {
        Self {
            lease: Mutex::new(Lease::TooSoon {
                device_name: "MacBook Pro".to_owned(),
                last_started_at: "2026-12-14T02:14:00Z".to_owned(),
                next_allowed_at: 1_797_300_000,
            }),
            ..Self::grant()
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
        trigger: RunTrigger,
    ) -> impl std::future::Future<Output = Result<Lease, Error>> + Send {
        self.record(&format!("lease:{}", trigger.as_str()));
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
        let refused = self
            .rejected
            .is_some_and(|name| name == "*" || name == handle);
        std::future::ready(if refused {
            Err(Error::ExchangeFailed)
        } else {
            Ok(())
        })
    }

    fn enrichment_candidates(
        &self,
        _run_id: &str,
    ) -> impl std::future::Future<Output = Result<Vec<String>, Error>> + Send {
        self.record("candidates");
        std::future::ready(
            self.candidates
                .clone()
                .ok_or_else(|| Error::Message("unavailable".to_owned())),
        )
    }

    fn enrichment_failed(
        &self,
        _run_id: &str,
        handle: &str,
    ) -> impl std::future::Future<Output = Result<(), Error>> + Send {
        self.record(&format!("failed:{handle}"));
        std::future::ready((self.failure_report)())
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
            trigger: RunTrigger::Schedule,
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
        failed: Vec::new(),
        backfill_loaded: false,
        failed_in_row: 0,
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
            default_server: "https://app.example.test".to_owned(),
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

#[derive(Default)]
struct CountingPacer(Mutex<u32>);

impl Pacer for CountingPacer {
    fn wait_enrich(&self) -> impl std::future::Future<Output = ()> + Send {
        *self.0.lock().expect("waits") += 1;
        std::future::ready(())
    }
}

async fn run(fixture: &Fixture, connector: &FakeConnector, api: &FakeApi) -> RunOutcome {
    execute_run(&fixture.request(), connector, api, &InstantPacer)
        .await
        .expect("run")
}

fn attempted(connector: &FakeConnector) -> Vec<String> {
    connector.enriched.lock().expect("enriched").clone()
}

fn insert_open_run(fixture: &Fixture, cursor_json: &str) {
    let row = SyncRunRow {
        id: "33333333-3333-4333-8333-333333333333".to_owned(),
        api_origin: "https://api.example.test".to_owned(),
        user_id: "user-1".to_owned(),
        connector: LINKEDIN.to_owned(),
        account_ref: "ada".to_owned(),
        trigger: "schedule".to_owned(),
        status: "running".to_owned(),
        started_at: "1797258600".to_owned(),
        finished_at: None,
        cursor_json: Some(cursor_json.to_owned()),
        discovered: 0,
        imported: 0,
        enriched: 0,
        failed: 0,
        error_code: None,
    };
    insert_sync_run(&fixture.db, &row).expect("insert");
}

fn enrich_phase_cursor(pending: &[&str], enriched: &[&str], failed: &[&str]) -> Cursor {
    let owned = |list: &[&str]| list.iter().map(|&item| item.to_owned()).collect();
    Cursor {
        phase: "enrich".to_owned(),
        candidates: Vec::new(),
        imported: 0,
        pending_enrich: owned(pending),
        enriched: owned(enriched),
        watermark_ms: None,
        recent_urns: Vec::new(),
        stop_reason: "watermark".to_owned(),
        failed: owned(failed),
        backfill_loaded: false,
        failed_in_row: 0,
    }
}

#[tokio::test]
async fn a_run_with_no_imports_still_fills_people_in() {
    let fixture = Fixture::open();
    let connector = FakeConnector::new(empty_discover());
    let api = FakeApi::with_candidates(&["old-one", "old-two"]);
    let outcome = run(&fixture, &connector, &api).await;
    assert_eq!(outcome.status, "ok");
    assert_eq!(outcome.enriched, 2);
    assert_eq!(attempted(&connector), ["old-one", "old-two"]);
    let count = |key| fixture.db.get(key).expect("get");
    assert_eq!(count("sync.added_count").as_deref(), Some("0"));
    assert_eq!(count("sync.enriched_count").as_deref(), Some("2"));
}

#[tokio::test]
async fn new_connections_come_first_and_nobody_is_done_twice() {
    let fixture = Fixture::open();
    let connector = FakeConnector::new(three_new());
    let api = FakeApi::with_candidates(&["grace", "old-one", "old-one"]);
    run(&fixture, &connector, &api).await;
    assert_eq!(attempted(&connector), ["ada", "grace", "lin", "old-one"]);
    assert_eq!(api.count("candidates"), 1);
}

#[tokio::test]
async fn the_run_cap_and_the_day_cap_count_attempts() {
    let handles: Vec<String> = (0..30).map(|index| format!("old-{index}")).collect();
    let handles: Vec<&str> = handles.iter().map(String::as_str).collect();
    for (already_today, expected) in [(0, 25), (68, 2)] {
        let fixture = Fixture::open();
        fixture.db.set(KEY_ENRICH_DAY, "2026-12-14").expect("day");
        fixture
            .db
            .set(KEY_ENRICH_COUNT, &already_today.to_string())
            .expect("count");
        let mut connector = FakeConnector::new(empty_discover());
        connector.enrich = Mutex::new(two_failures_then_a_success(30));
        let api = FakeApi::with_candidates(&handles);
        let outcome = run(&fixture, &connector, &api).await;
        assert_eq!(outcome.status, "partial");
        assert_eq!(attempted(&connector).len(), expected);
        assert_eq!(api.count("failed:"), expected - expected / 3);
        let stored = fixture.db.get(KEY_ENRICH_COUNT).expect("get");
        assert_eq!(stored, Some((already_today + expected).to_string()));
    }
}

#[tokio::test]
async fn the_pause_applies_after_a_failure() {
    let fixture = Fixture::open();
    let mut connector = FakeConnector::new(three_new());
    connector.enrich = Mutex::new(vec![EnrichOutcome::Failed, EnrichOutcome::Failed]);
    let api = FakeApi::grant();
    let pacer = CountingPacer::default();
    execute_run(&fixture.request(), &connector, &api, &pacer)
        .await
        .expect("run");
    assert_eq!(*pacer.0.lock().expect("waits"), 2);
}

#[tokio::test]
async fn a_resumed_run_does_not_ask_again_or_repeat_a_person() {
    let fixture = Fixture::open();
    let mut cursor = enrich_phase_cursor(&["lin"], &["ada"], &["grace"]);
    cursor.backfill_loaded = true;
    insert_open_run(&fixture, &serde_json::to_string(&cursor).expect("cursor"));
    let connector = FakeConnector::new(empty_discover());
    let api = FakeApi::with_candidates(&["old-one"]);
    run(&fixture, &connector, &api).await;
    assert_eq!(attempted(&connector), ["lin"]);
    assert_eq!(api.count("candidates"), 0);
}

#[tokio::test]
async fn a_resumed_run_skips_the_people_it_already_tried() {
    let fixture = Fixture::open();
    let cursor = enrich_phase_cursor(&[], &["ada"], &["grace"]);
    insert_open_run(&fixture, &serde_json::to_string(&cursor).expect("cursor"));
    let connector = FakeConnector::new(empty_discover());
    let api = FakeApi::with_candidates(&["ada", "grace", "lin"]);
    run(&fixture, &connector, &api).await;
    assert_eq!(attempted(&connector), ["lin"]);
}

#[tokio::test]
async fn a_cursor_from_before_the_backfill_loads() {
    let fixture = Fixture::open();
    insert_open_run(
        &fixture,
        r#"{"phase":"enrich","candidates":[],"imported":0,"pending_enrich":["ada"],
            "enriched":[],"watermark_ms":null,"recent_urns":[],"stop_reason":"watermark"}"#,
    );
    let connector = FakeConnector::new(empty_discover());
    let api = FakeApi::with_candidates(&["old-one"]);
    run(&fixture, &connector, &api).await;
    assert_eq!(attempted(&connector), ["ada", "old-one"]);
}

#[tokio::test]
async fn a_throttle_during_the_backfill_keeps_what_is_done() {
    let fixture = Fixture::open();
    let mut connector = FakeConnector::new(empty_discover());
    connector.enrich = Mutex::new(vec![
        EnrichOutcome::Ok(sample_enrichment()),
        EnrichOutcome::Throttled,
    ]);
    let api = FakeApi::with_candidates(&["old-one", "old-two", "old-three"]);
    let outcome = run(&fixture, &connector, &api).await;
    assert_eq!(outcome.status, "throttled");
    assert_eq!(outcome.enriched, 1);
    assert_eq!(attempted(&connector), ["old-one", "old-two"]);
}

#[tokio::test]
async fn a_failed_candidate_request_does_not_fail_the_run() {
    let fixture = Fixture::open();
    let connector = FakeConnector::new(three_new());
    let api = FakeApi {
        candidates: None,
        ..FakeApi::grant()
    };
    let outcome = run(&fixture, &connector, &api).await;
    assert_eq!(outcome.status, "ok");
    assert_eq!(outcome.enriched, 3);
    assert_eq!(api.count("candidates"), 1);
    assert_eq!(api.count("finish:"), 1);
}

#[tokio::test]
async fn only_a_throttled_failure_report_stops_the_run() {
    let reports: [(Report, &str, usize); 2] = [
        (
            || Err(Error::Message("unavailable".to_owned())),
            "partial",
            3,
        ),
        (
            || Err(Error::Message("throttled".to_owned())),
            "throttled",
            1,
        ),
    ];
    for (failure_report, status, attempts) in reports {
        let fixture = Fixture::open();
        let mut connector = FakeConnector::new(three_new());
        connector.enrich = Mutex::new(vec![EnrichOutcome::Failed]);
        let api = FakeApi {
            failure_report,
            ..FakeApi::grant()
        };
        let outcome = run(&fixture, &connector, &api).await;
        assert_eq!(outcome.status, status);
        assert_eq!(attempted(&connector).len(), attempts);
    }
}

#[tokio::test]
async fn the_http_client_reads_candidates_and_reports_a_failure() {
    let origin = crate::api::test_http::spawn(|path, raw| {
        let body = if path.ends_with("/enrichment-candidates") {
            assert!(raw.starts_with("GET /bridge/runs/run-1/"));
            r#"{"handles":["ada","grace"]}"#
        } else {
            assert!(raw.starts_with("POST /bridge/runs/run-1/enrichment-failures "));
            "{}"
        };
        crate::api::test_http::TestReply {
            status: if path.contains("run-2") { 429 } else { 200 },
            location: None,
            body: body.to_owned(),
        }
    })
    .await;
    let http = crate::api::client::ApiClient::new("1.0.0").expect("client");
    let writes = std::sync::atomic::AtomicUsize::new(0);
    let api = crate::api::runs::HttpRunApi {
        http: &http,
        api_base_url: &origin,
        access_token: "token",
        wrote: &|| {
            writes.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        },
    };
    let handles = api.enrichment_candidates("run-1").await.expect("handles");
    assert_eq!(handles, ["ada", "grace"]);
    assert_eq!(writes.load(std::sync::atomic::Ordering::SeqCst), 0);
    api.enrichment_failed("run-1", "ada").await.expect("report");
    assert_eq!(writes.load(std::sync::atomic::Ordering::SeqCst), 1);
}

fn two_failures_then_a_success(count: usize) -> Vec<EnrichOutcome> {
    (0..count)
        .map(|index| {
            if index % 3 == 2 {
                EnrichOutcome::Ok(sample_enrichment())
            } else {
                EnrichOutcome::Failed
            }
        })
        .collect()
}

#[tokio::test]
async fn a_rejected_profile_does_not_block_the_ones_after_it() {
    let fixture = Fixture::open();
    let connector = FakeConnector::new(three_new());
    let api = FakeApi {
        rejected: Some("ada"),
        ..FakeApi::grant()
    };
    let outcome = run(&fixture, &connector, &api).await;
    assert_eq!(outcome.status, "partial");
    assert_eq!(outcome.enriched, 2);
    assert_eq!(attempted(&connector), ["ada", "grace", "lin"]);
    assert_eq!(api.count("failed:ada"), 1);
}

#[tokio::test]
async fn a_server_that_is_down_keeps_the_person_pending() {
    let fixture = Fixture::open();
    let connector = FakeConnector::new(three_new());
    let api = FakeApi {
        rejected: Some("*"),
        failure_report: || Err(Error::Message("down".to_owned())),
        ..FakeApi::grant()
    };
    let result = execute_run(&fixture.request(), &connector, &api, &InstantPacer).await;
    assert!(matches!(result, Err(Error::ExchangeFailed)));
    let open = open_sync_run(&fixture.db, "https://api.example.test", "user-1", LINKEDIN)
        .expect("read")
        .expect("open run");
    let cursor: Cursor =
        serde_json::from_str(&open.cursor_json.expect("cursor")).expect("parse cursor");
    assert_eq!(cursor.pending_enrich, ["ada", "grace", "lin"]);
    assert_eq!(cursor.failed, [] as [String; 0]);
}

#[tokio::test]
async fn three_failures_in_a_row_stop_the_run() {
    let fixture = Fixture::open();
    let mut connector = FakeConnector::new(empty_discover());
    connector.enrich = Mutex::new(vec![EnrichOutcome::Failed; 5]);
    let api = FakeApi::with_candidates(&["a", "b", "c", "d", "e"]);
    let outcome = run(&fixture, &connector, &api).await;
    assert_eq!(outcome.status, "partial");
    assert_eq!(attempted(&connector), ["a", "b", "c"]);
}

#[tokio::test]
async fn a_success_resets_the_failures_in_a_row() {
    let fixture = Fixture::open();
    let mut connector = FakeConnector::new(empty_discover());
    connector.enrich = Mutex::new(two_failures_then_a_success(5));
    let api = FakeApi::with_candidates(&["a", "b", "c", "d", "e"]);
    run(&fixture, &connector, &api).await;
    assert_eq!(attempted(&connector).len(), 5);
}

#[tokio::test]
async fn a_resumed_run_keeps_the_failures_in_a_row() {
    let fixture = Fixture::open();
    let mut cursor = enrich_phase_cursor(&["c", "d"], &[], &["a", "b"]);
    cursor.failed_in_row = 2;
    insert_open_run(&fixture, &serde_json::to_string(&cursor).expect("cursor"));
    let mut connector = FakeConnector::new(empty_discover());
    connector.enrich = Mutex::new(vec![EnrichOutcome::Failed; 2]);
    let api = FakeApi::grant();
    run(&fixture, &connector, &api).await;
    assert_eq!(attempted(&connector), ["c"]);
}

#[tokio::test]
async fn a_report_for_a_deleted_person_counts_as_recorded() {
    let origin = crate::api::test_http::spawn(|path, _raw| {
        let code = if path.contains("run-gone") {
            "bridge_run_not_found"
        } else {
            "contact_not_found"
        };
        crate::api::test_http::TestReply {
            status: 404,
            location: None,
            body: format!(r#"{{"error":{{"code":"{code}"}}}}"#),
        }
    })
    .await;
    let http = crate::api::client::ApiClient::new("1.0.0").expect("client");
    let api = crate::api::runs::HttpRunApi {
        http: &http,
        api_base_url: &origin,
        access_token: "token",
        wrote: &|| {},
    };
    api.enrichment_failed("run-1", "ada")
        .await
        .expect("deleted");
    assert!(api.enrichment_failed("run-gone", "ada").await.is_err());
}
