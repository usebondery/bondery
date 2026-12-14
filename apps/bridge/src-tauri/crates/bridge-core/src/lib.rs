//! Bridge account, local state, and status projection.
//!
//! `build.rs` emits one module per schema. Each module calls `typify::import_types!`.
//! This crate does not depend on Tauri.

mod account;
mod api;
mod error;
mod i18n;
mod platform;
mod present;
mod settings;
mod shell;
mod sync;

pub use account::{BridgeCore, CoreConfig, OpenBrowser, SignedIn};
pub use error::Error;
pub use i18n::{normalize_locale, translate};
pub use platform::{computer_name, current_platform, DesktopPlatform};
pub use present::{is_default_server, PresentQuery, TrayMenu, WelcomeState, WindowState};
pub use shell::{
    build_menu, commit_notice, format_clock, format_when, local_day, menu_labels, plan_notice,
    reconcile, status_line, tooltip, weekday_label, MenuAction, MenuContext, MenuItem,
    MenuPlatform, NoticeInput, NoticeKind, NoticeLedger, NoticeTarget, PlannedNotice,
};
pub use sync::state::{project_status, NotifyPlan, StatusProjection, TrayIcon};

pub mod schemas {
    #![allow(clippy::all, dead_code, unused_imports)]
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
        if value.fract() == 0.0 && value.abs() < (1u64 << 53) as f64 {
            return serde_json::Number::from(value as i64);
        }
        number.clone()
    }

    include!(concat!(env!("OUT_DIR"), "/round_trip_tests.rs"));
}
