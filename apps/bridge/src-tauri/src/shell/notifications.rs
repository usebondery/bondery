use std::sync::Arc;

use bridge_core::{BridgeCore, MainView, NoticeTarget, PlannedNotice, PresentQuery};
use tauri::{AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

use super::clock::{locale, now_unix, time_zone};
use super::windows::spawn_main;

pub fn register(app: &AppHandle) {
    let handle = app.clone();
    let registered = app.notification().on_action(move |performed| {
        let target = performed
            .notification()
            .and_then(|notice| notice.extra().get("target"))
            .and_then(|value| value.as_str())
            .unwrap_or("settings")
            .to_owned();
        open_target(&handle, &target);
    });
    if registered.is_err() {
        log::error!("register notification action failed");
    }
}

pub fn deliver(app: &AppHandle) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    let locale = locale(core.inner());
    let now = now_unix();
    let tz = time_zone();
    let query = PresentQuery {
        platform: if cfg!(windows) {
            bridge_core::MenuPlatform::Windows
        } else {
            bridge_core::MenuPlatform::Macos
        },
        locale: &locale,
        now_unix: now,
        time_zone: tz.clone(),
        update_version: None,
    };
    let Ok(Some(notice)) = core.peek_notice(&query) else {
        return;
    };
    if show(app, &notice) {
        if let Err(error) = core.commit_planned_notice(notice.kind, now, &tz) {
            log::error!("commit notice: {}", error.code());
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
        "connect" => spawn_main(app, MainView::Connect),
        "welcome" => spawn_main(app, MainView::Welcome),
        "people" => {
            if let Some(core) = app.try_state::<Arc<BridgeCore>>() {
                if let Err(error) = core.open_stored_url("/app/people") {
                    log::error!("open people: {}", error.code());
                }
            }
        }
        "update" | "settings" => spawn_main(app, MainView::General),
        _ => spawn_main(app, MainView::Sync),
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

/// Send the one test notification that puts the macOS permission prompt in context.
pub fn send_attention_test(app: &AppHandle) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    let locale = locale(core.inner());
    let title = bridge_core::translate(&locale, "Notice.AttentionOn.Title", &[]);
    let body = bridge_core::translate(&locale, "Notice.AttentionOn.Body", &[]);
    let shown = app
        .notification()
        .builder()
        .title(&title)
        .body(&body)
        .show();
    if shown.is_err() {
        log::error!("attention test notification failed");
    }
}

/// The first time the window is closed. It ignores the notification switches.
pub fn send_still_running(app: &AppHandle) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    let locale = locale(core.inner());
    let shown = app
        .notification()
        .builder()
        .title(bridge_core::translate(
            &locale,
            "Notice.StillRunning.Title",
            &[],
        ))
        .body(bridge_core::translate(
            &locale,
            "Notice.StillRunning.Body",
            &[],
        ))
        .show();
    if shown.is_err() {
        log::error!("still running notification failed");
    }
}

/// Send the Done-screen test notification once, when attention is already on.
pub fn offer_attention_test(app: &AppHandle) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    match core.take_attention_test() {
        Ok(true) => send_attention_test(app),
        Ok(false) => {}
        Err(error) => log::error!("attention test: {}", error.code()),
    }
}
