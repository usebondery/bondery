use std::sync::Arc;

use bridge_core::{BridgeCore, NoticeTarget, PlannedNotice, PresentQuery};
use tauri::plugin::PermissionState;
use tauri::{AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

use super::clock::{locale, now_unix, utc_offset_seconds};
use super::windows::focus;

pub fn register(app: &AppHandle) {
    let handle = app.clone();
    if let Err(error) = app.notification().on_action(move |performed| {
        let target = performed
            .notification()
            .and_then(|notice| notice.extra().get("target"))
            .and_then(|value| value.as_str())
            .unwrap_or("settings")
            .to_owned();
        let opened = handle.clone();
        if let Err(error) = handle.run_on_main_thread(move || open_target(&opened, &target)) {
            log::error!("notification action: {error}");
        }
    }) {
        log::error!("register notification action: {error}");
    }
}

pub fn deliver(app: &AppHandle) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    let locale = locale(core.inner());
    let now = now_unix();
    let offset = utc_offset_seconds();
    let query = PresentQuery {
        platform: if cfg!(windows) {
            bridge_core::MenuPlatform::Windows
        } else {
            bridge_core::MenuPlatform::Macos
        },
        locale: &locale,
        now_unix: now,
        utc_offset_seconds: offset,
        update_version: None,
    };
    let Ok(Some(notice)) = core.peek_notice(&query) else {
        return;
    };
    if show(app, &notice) {
        if let Err(error) = core.commit_planned_notice(notice.kind, now, offset) {
            log::error!("commit notice: {error}");
        }
    }
}

fn show(app: &AppHandle, notice: &PlannedNotice) -> bool {
    app.notification()
        .builder()
        .title(&notice.title)
        .body(&notice.body)
        .extra("target", target_id(notice.target))
        .show()
        .is_ok()
}

fn open_target(app: &AppHandle, target: &str) {
    match target {
        "connect" => focus(app, "connect", None),
        "welcome" => focus(app, "welcome", None),
        "people" => {
            if let Some(core) = app.try_state::<Arc<BridgeCore>>() {
                if let Err(error) = core.open_stored_url("/app/people") {
                    log::error!("open people: {error}");
                }
            }
        }
        "update" | "settings" => focus(app, "settings", Some("general")),
        _ => focus(app, "settings", None),
    }
}

const fn target_id(target: NoticeTarget) -> &'static str {
    match target {
        NoticeTarget::Connect => "connect",
        NoticeTarget::Welcome => "welcome",
        NoticeTarget::Settings => "settings",
        NoticeTarget::People => "people",
        NoticeTarget::Update => "update",
    }
}

pub fn notifications_permitted(app: &AppHandle) -> bool {
    !matches!(
        app.notification().permission_state(),
        Ok(PermissionState::Denied)
    )
}
