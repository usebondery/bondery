use std::path::PathBuf;
use std::sync::Arc;

use uuid::Uuid;

use super::*;
use crate::account::{CoreConfig, MemorySecretStore};
use crate::linkedin::{ConnectAction, ConnectUpdate};
use crate::settings::SessionWrite;
use crate::shell::{MenuPlatform, NoticeKind};
use crate::PresentQuery;

struct Fixture {
    core: BridgeCore,
    dir: PathBuf,
}

impl Fixture {
    fn signed_out() -> Self {
        let dir = std::env::temp_dir().join(format!("bridge-launch-{}", Uuid::now_v7()));
        let core = BridgeCore::open_with(
            &dir,
            CoreConfig {
                default_server: "https://app.example.test".to_owned(),
                version: "0.1.0".to_owned(),
                platform: None,
                computer_name: "Laptop".to_owned(),
            },
            Arc::new(MemorySecretStore::new()),
            Arc::new(|_| Ok(())),
        )
        .expect("open");
        Self { core, dir }
    }

    fn signed_in() -> Self {
        let fixture = Self::signed_out();
        fixture
            .core
            .db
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
        fixture
    }

    /// Start a connect attempt and load the feed. Returns the session dispatch.
    fn open_feed(&self) -> serde_json::Value {
        let started = self.core.linkedin_start(0).expect("start");
        assert_eq!(started.landing, None);
        eval(&self.core.linkedin_page(FEED, 0).expect("page"))
    }

    fn signed_in_reply(&self, dispatch: &serde_json::Value, public_id: &str) -> ConnectUpdate {
        self.reply(
            dispatch,
            &serde_json::json!({
                "displayName": "Sam Example",
                "photoUrl": null,
                "publicIdentifier": public_id,
                "status": "signed_in",
            }),
        )
    }

    fn reply(&self, dispatch: &serde_json::Value, result: &serde_json::Value) -> ConnectUpdate {
        let body = serde_json::json!({
            "ok": true,
            "requestId": dispatch["requestId"],
            "result": result,
            "runId": dispatch["runId"],
            "v": 1,
        });
        self.core
            .linkedin_reply(&body.to_string(), 1)
            .expect("reply")
    }

    fn connect(&self) -> ConnectUpdate {
        let session = self.open_feed();
        let baseline = eval(&self.signed_in_reply(&session, "sam-example"));
        self.reply(
            &baseline,
            &serde_json::json!({ "recentUrns": [], "watermarkMs": 1 }),
        )
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        if let Err(error) = std::fs::remove_dir_all(&self.dir) {
            log::warn!("remove launch fixture: {error}");
        }
    }
}

const FEED: &str = "https://www.linkedin.com/feed/";

fn eval(update: &ConnectUpdate) -> serde_json::Value {
    let body = update
        .actions
        .iter()
        .find_map(|action| match action {
            ConnectAction::Eval(body) => Some(body),
            _ => None,
        })
        .expect("eval");
    serde_json::from_str(body).expect("dispatch json")
}

const fn target(view: MainView) -> ViewTarget {
    ViewTarget {
        view,
        linkedin_connected_notice: false,
    }
}

#[test]
fn launch_table() {
    let cases = [
        (false, false, false, false, MainView::Welcome),
        (false, true, true, false, MainView::Welcome),
        (true, false, false, false, MainView::Connect),
        (true, false, true, false, MainView::Sync),
        (true, true, false, false, MainView::Sync),
        (true, true, true, false, MainView::Sync),
        (true, true, false, true, MainView::Welcome),
        (false, false, false, true, MainView::Welcome),
    ];
    for (signed_in, linkedin_connected, linkedin_deferred, show_move, expected) in cases {
        let facts = LaunchFacts {
            signed_in,
            linkedin_connected,
            linkedin_deferred,
            show_move,
        };
        assert_eq!(launch_view(&facts), expected, "{facts:?}");
    }
}

#[test]
fn launch_view_reads_the_stored_account() {
    assert_eq!(
        Fixture::signed_out().core.launch_view(false).expect("view"),
        MainView::Welcome
    );
    let fixture = Fixture::signed_in();
    let core = &fixture.core;
    assert_eq!(core.launch_view(false).expect("view"), MainView::Connect);
    assert_eq!(core.launch_view(true).expect("view"), MainView::Welcome);
    core.defer_linkedin().expect("defer");
    assert_eq!(core.launch_view(false).expect("view"), MainView::Sync);

    let connected = Fixture::signed_in();
    connected.connect();
    assert_eq!(
        connected.core.launch_view(false).expect("view"),
        MainView::Sync
    );
}

#[test]
fn a_connect_lands_on_done_first_and_on_sync_later() {
    let fixture = Fixture::signed_in();
    assert_eq!(fixture.connect().landing, Some(target(MainView::Done)));
    // The LinkedIn window that closes after success does not move the main window.
    assert_eq!(fixture.core.linkedin_closed().landing, None);

    fixture.core.finish_setup().expect("finish");
    let session = fixture.open_feed();
    assert_eq!(
        fixture.signed_in_reply(&session, "sam-example").landing,
        Some(ViewTarget {
            view: MainView::Sync,
            linkedin_connected_notice: true,
        })
    );
}

#[test]
fn a_failed_or_abandoned_connect_lands_on_connect() {
    let failed = Fixture::signed_in();
    let session = failed.open_feed();
    let body = serde_json::json!({
        "error": { "code": "auth-required", "message": "Sign in" },
        "ok": false,
        "requestId": session["requestId"],
        "runId": session["runId"],
        "v": 1,
    });
    let update = failed
        .core
        .linkedin_reply(&body.to_string(), 1)
        .expect("reply");
    assert_eq!(update.landing, Some(target(MainView::Connect)));

    let closed = Fixture::signed_in();
    closed.open_feed();
    assert_eq!(
        closed.core.linkedin_closed().landing,
        Some(target(MainView::Connect))
    );
    assert_eq!(closed.core.linkedin_closed().landing, None);

    let cancelled = Fixture::signed_in();
    cancelled.open_feed();
    assert_eq!(
        cancelled.core.linkedin_cancel().landing,
        Some(target(MainView::Connect))
    );
}

#[test]
fn a_wrong_account_lands_on_connect_once() {
    let fixture = Fixture::signed_in();
    fixture.connect();
    let session = fixture.open_feed();
    assert_eq!(
        fixture.signed_in_reply(&session, "grace").landing,
        Some(target(MainView::Connect))
    );
    assert_eq!(fixture.core.linkedin_show().landing, None);
    assert_eq!(fixture.core.linkedin_stay().landing, None);
}

#[test]
fn a_background_run_has_no_landing() {
    let fixture = Fixture::signed_in();
    let core = &fixture.core;
    assert_eq!(core.linkedin_page(FEED, 0).expect("page").landing, None);
    assert_eq!(core.linkedin_reply("{}", 0).expect("reply").landing, None);
    assert_eq!(core.linkedin_closed().landing, None);
    assert_eq!(
        core.disconnect_linkedin().expect("disconnect").landing,
        None
    );
}

#[test]
fn the_tray_hint_is_taken_once() {
    let fixture = Fixture::signed_in();
    assert!(fixture.core.take_tray_hint().expect("hint"));
    assert!(!fixture.core.take_tray_hint().expect("hint"));

    let set_up = Fixture::signed_in();
    set_up.core.finish_setup().expect("finish");
    assert!(!set_up.core.take_tray_hint().expect("hint"));
}

#[test]
fn changes_move_on_state_and_not_on_the_notice_ledger() {
    let fixture = Fixture::signed_in();
    let core = &fixture.core;
    let mut changes = core.changes();
    let mut moved = || {
        let moved = changes.has_changed().expect("sender alive");
        changes.mark_unchanged();
        moved
    };
    assert!(!moved());

    core.set_paused(true).expect("pause");
    assert!(moved());

    core.commit_planned_notice(NoticeKind::CheckIn, 0, &jiff::tz::TimeZone::UTC)
        .expect("commit");
    core.peek_notice(&PresentQuery {
        platform: MenuPlatform::Windows,
        locale: "en",
        now_unix: 0,
        time_zone: jiff::tz::TimeZone::UTC,
        update_version: None,
    })
    .expect("peek");
    assert!(!moved());

    core.linkedin_start(0).expect("start");
    assert!(moved());
    assert_eq!(core.linkedin_closed().phase, "closed");
    assert!(moved());
    core.disconnect_linkedin().expect("disconnect");
    assert!(moved());
    core.defer_linkedin().expect("defer");
    assert!(moved());
}

#[test]
fn signed_out_every_view_is_the_sign_in() {
    use MainView::{Connect, Done, General, People, Sync, Welcome};
    for asked in [Welcome, Connect, Done, Sync, People, General] {
        assert_eq!(allowed_view(asked, false), Welcome, "{asked:?}");
        assert_eq!(allowed_view(asked, true), asked, "{asked:?}");
    }
}

#[test]
fn a_menu_row_that_needs_an_account_only_leads_to_the_sign_in() {
    use crate::shell::MenuAction;
    for id in [
        "connect_linkedin",
        "sign_in_linkedin",
        "check_in_linkedin",
        "reconnect_linkedin",
        "sync_now",
        "pause",
        "resume",
        "open_bondery",
        "settings",
    ] {
        let action = MenuAction::parse(id).expect("action");
        assert_eq!(action.guarded(false), MenuAction::SignIn, "{id}");
        assert_eq!(action.guarded(true), action, "{id}");
    }
    for id in ["open", "sign_in", "update_now", "restart_to_update", "quit"] {
        let action = MenuAction::parse(id).expect("action");
        assert_eq!(action.guarded(false), action, "{id}");
    }
}

#[test]
fn a_session_that_the_server_ended_opens_no_app_view() {
    let fixture = Fixture::signed_in();
    let core = &fixture.core;
    assert!(core.is_signed_in());
    core.db.expire_session().expect("end the session");
    assert!(!core.is_signed_in());
    assert_eq!(
        allowed_view(MainView::General, core.is_signed_in()),
        MainView::Welcome
    );
}
