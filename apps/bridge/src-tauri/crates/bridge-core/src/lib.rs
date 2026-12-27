//! Bridge account, local state, and status projection.
//!
//! `build.rs` emits one module per schema. Each module calls `typify::import_types!`.
//! This crate does not depend on Tauri.

mod account;
mod api;
mod connector;
mod error;
mod i18n;
mod install;
mod launch;
mod linkedin;
mod mailbox;
mod navigation;
mod photo;
mod platform;
mod preferences;
mod present;
mod reachability;
mod settings;
mod shell;
mod sync;
mod synced_people;

pub use account::{BridgeCore, CoreConfig, OpenBrowser, SignedIn};
pub use connector::{
    clear_connector_dir, linkedin_data_dir, policy_holds, Connector, ConnectorPolicy,
    LinkedInConnector, LINKEDIN_PROFILE_ID,
};
pub use error::Error;
pub use i18n::{normalize_locale, translate};
pub use install::{install_location, InstallLocation};
pub use launch::{allowed_view, launch_view, LaunchFacts, MainView, ViewTarget};
pub use linkedin::{now_ms, ConnectAction, ConnectUpdate};
pub use mailbox::{Accepted, OpKind, Reject, OP_DEADLINE_MS, REPLY_LIMIT, RUN_OP_DEADLINE_MS};
pub use navigation::{linkedin_navigation, Navigation};
pub use platform::{computer_name, current_platform, DesktopPlatform};
pub use preferences::UiTheme;
pub use present::{PresentQuery, TrayMenu, WelcomeState, WindowState};
pub use shell::{
    attention_switch_turned_on, attention_test_on_done, build_menu, commit_notice, format_clock,
    format_when, hover_text, local_day, menu_labels, plan_notice, popup_origin, reconcile,
    status_line, tooltip, weekday_label, MenuAction, MenuContext, MenuItem, MenuPlatform,
    NoticeInput, NoticeKind, NoticeLedger, NoticeTarget, PlannedNotice, PopupPlacement, PopupStep,
    PopupToggle, PxRect, TrayBadge,
};
pub use sync::cleanup::{remove_all_data, CleanupHost, CleanupPaths};
pub use sync::engine::{JitterPacer, TickAction};
pub use sync::linkedin_run::{discover_from, enrich_from, session_from};
pub use sync::run::{
    execute_run, watchdog_due, ConnectionItem, DiscoverResult, DiscoverStop, EnrichOutcome,
    InstantPacer, Lease, Pacer, RunApi, RunOutcome, RunRequest, RunTrigger, SessionState,
    SyncConnector,
};
pub use sync::scheduler::{
    jitter_minutes, last_passed_slot, next_daily_run_at, should_catch_up, should_resume,
    should_start_scheduled, sync_now_allowed, DEFAULT_SYNC_HOUR, TICK_SECONDS,
};
pub use sync::state::{project_status, NotifyPlan, StatusProjection, TrayIcon};
pub use synced_people::{ProfileResult, SyncedPeople, SyncedPerson, WhenFormat};

pub mod schemas {
    // typify::import_types! emits empty enums for schemas with no values, plus
    // unused helpers. The generated items cannot carry a local expect.
    #![expect(
        clippy::empty_enums,
        dead_code,
        reason = "typify::import_types! generates these items from the Bridge JSON Schema files"
    )]
    include!(concat!(env!("OUT_DIR"), "/schemas.rs"));
}

#[cfg(test)]
mod round_trip {
    use std::fs;
    use std::path::PathBuf;

    fn round_trip<T>(file: &str)
    where
        T: serde::de::DeserializeOwned + serde::Serialize,
    {
        let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("fixtures")
            .join(file);
        let text = fs::read_to_string(&path).unwrap_or_else(|error| panic!("read {file}: {error}"));
        let original: serde_json::Value =
            serde_json::from_str(&text).unwrap_or_else(|error| panic!("parse {file}: {error}"));
        let parsed: T = serde_json::from_value(original.clone())
            .unwrap_or_else(|error| panic!("decode {file}: {error}"));
        let back =
            serde_json::to_value(&parsed).unwrap_or_else(|error| panic!("encode {file}: {error}"));
        assert_eq!(canonical(&original), canonical(&back), "{file}");
    }

    const MAX_SAFE_INTEGER: f64 = 9_007_199_254_740_992.0;

    fn canonical(value: &serde_json::Value) -> serde_json::Value {
        match value {
            serde_json::Value::Number(number) => {
                serde_json::Value::Number(canonical_number(number))
            }
            serde_json::Value::Array(items) => {
                serde_json::Value::Array(items.iter().map(canonical).collect())
            }
            serde_json::Value::Object(map) => {
                let mut out = serde_json::Map::new();
                for (key, item) in map {
                    out.insert(key.clone(), canonical(item));
                }
                serde_json::Value::Object(out)
            }
            other => other.clone(),
        }
    }

    fn canonical_number(number: &serde_json::Number) -> serde_json::Number {
        let Some(value) = number.as_f64() else {
            return number.clone();
        };
        if value.fract() == 0.0 && value.abs() < MAX_SAFE_INTEGER {
            if let Some(integer) = json_integer(value) {
                return integer;
            }
        }
        number.clone()
    }

    fn json_integer(value: f64) -> Option<serde_json::Number> {
        let text = format!("{value:.0}");
        text.parse::<i64>().ok().map(serde_json::Number::from)
    }

    include!(concat!(env!("OUT_DIR"), "/round_trip_tests.rs"));
}
