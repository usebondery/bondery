use std::sync::Arc;
use std::time::Duration;

use bridge_core::{
    clear_connector_dir, linkedin_data_dir, linkedin_navigation, now_ms, translate, BridgeCore,
    ConnectAction, ConnectUpdate, Connector, LinkedInConnector, Navigation, LINKEDIN_PROFILE_ID,
    OP_DEADLINE_MS, RUN_OP_DEADLINE_MS,
};
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager, WebviewUrl};

use super::inbox::{post, ConnectorEvent};
use crate::shell::{build_window, locale, mark_shown, open_main, SpecBuilder, WindowSpec};

pub const LABEL: &str = "connector-linkedin";

/// Carry out one core update, then open the main window where the update says.
pub async fn perform(app: &AppHandle, update: &ConnectUpdate) -> Result<(), String> {
    for action in &update.actions {
        match action {
            ConnectAction::OpenWindow => open_linkedin(app, true).await?,
            ConnectAction::OpenHidden => open_linkedin(app, false).await?,
            ConnectAction::ShowWindow => show_linkedin(app),
            ConnectAction::CloseWindow => close_linkedin(app),
            ConnectAction::ClearStore => clear_linkedin(app)?,
            ConnectAction::Eval(body) => eval_dispatch(app, body)?,
            ConnectAction::Navigate(url) => navigate(app, url)?,
        }
    }
    if let Some(target) = update.landing {
        open_main(app, target).await;
    }
    Ok(())
}

/// Start the connect flow, as "Continue to `LinkedIn`" does.
pub async fn start_connect(app: &AppHandle) -> Result<(), String> {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return Ok(());
    };
    if let Err(error) = core.refresh_linkedin_elsewhere().await {
        log::warn!("linkedin heartbeat skipped: {}", error.code());
    }
    let update = core
        .linkedin_start(now_ms())
        .map_err(|error| error.to_string())?;
    perform(app, &update).await
}

async fn open_linkedin(app: &AppHandle, visible: bool) -> Result<(), String> {
    if app.get_webview_window(LABEL).is_none() {
        let dir = connector_dir(app)?;
        std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
        let url = tauri::Url::parse(LinkedInConnector.session_url())
            .map_err(|error| error.to_string())?;
        build_window(app, linkedin_spec(app, url, dir, visible))
            .await
            .map_err(|error| error.to_string())?;
    }
    if visible {
        show_linkedin(app);
    }
    Ok(())
}

fn linkedin_spec(
    app: &AppHandle,
    url: tauri::Url,
    dir: std::path::PathBuf,
    visible: bool,
) -> WindowSpec<tauri::Wry> {
    let title = window_title(app);
    let navigation_app = app.clone();
    let page_app = app.clone();
    WindowSpec::new(
        LABEL,
        WebviewUrl::External(url),
        move |builder: SpecBuilder<'_, tauri::Wry>| {
            builder
                .title(title)
                .inner_size(960.0, 800.0)
                .min_inner_size(480.0, 640.0)
                .resizable(true)
                .center()
                .visible(visible)
                .focused(visible)
                .initialization_script(include_str!(env!("LINKEDIN_IIFE")))
                .data_directory(dir)
                .profile_identifier(LINKEDIN_PROFILE_ID)
                .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
                .on_new_window(|_url, _features| tauri::webview::NewWindowResponse::Deny)
                .on_navigation(move |url| allow_navigation(&navigation_app, url.as_str()))
                .on_page_load(move |_window, payload| {
                    if payload.event() == PageLoadEvent::Finished {
                        post(
                            &page_app,
                            ConnectorEvent::Page(payload.url().as_str().to_owned()),
                        );
                    }
                })
        },
    )
}

fn allow_navigation(app: &AppHandle, url: &str) -> bool {
    match linkedin_navigation(url) {
        Navigation::Block => false,
        Navigation::Show => {
            show_linkedin(app);
            true
        }
        Navigation::Allow => true,
    }
}

fn show_linkedin(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(LABEL) {
        log_window("unminimize", window.unminimize());
        log_window("show", window.show());
        mark_shown(app, LABEL);
        log_window("focus", window.set_focus());
    }
}

/// `destroy` sends no close request, so only a close by the user reaches the queue.
fn close_linkedin(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(LABEL) {
        log_window("destroy", window.destroy());
    }
}

pub fn clear_store(app: &AppHandle) -> Result<(), String> {
    clear_linkedin(app)
}

fn clear_linkedin(app: &AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(LABEL) {
        log_window("clear browsing data", window.clear_all_browsing_data());
        log_window("destroy", window.destroy());
    }
    clear_connector_dir(&connector_dir(app)?).map_err(|error| error.to_string())
}

pub async fn open_hidden(app: &AppHandle) -> Result<(), String> {
    open_linkedin(app, false).await
}

pub fn close_if_idle(app: &AppHandle) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    if core.run_active() {
        return;
    }
    close_linkedin(app);
}

pub fn eval_run(app: &AppHandle, body: &str) -> Result<(), String> {
    let Some(window) = app.get_webview_window(LABEL) else {
        return Err("LinkedIn window is not open.".to_owned());
    };
    let quoted = serde_json::to_string(body).map_err(|error| error.to_string())?;
    window
        .eval(format!(
            "window.__BONDERY_BRIDGE__?.dispatch(JSON.parse({quoted}))"
        ))
        .map_err(|error| error.to_string())?;
    arm_run_deadline(app, body);
    Ok(())
}

fn eval_dispatch(app: &AppHandle, body: &str) -> Result<(), String> {
    let Some(window) = app.get_webview_window(LABEL) else {
        return Ok(());
    };
    let quoted = serde_json::to_string(body).map_err(|error| error.to_string())?;
    window
        .eval(format!(
            "window.__BONDERY_BRIDGE__?.dispatch(JSON.parse({quoted}))"
        ))
        .map_err(|error| error.to_string())?;
    arm_deadline(app, body);
    Ok(())
}

fn arm_deadline(app: &AppHandle, body: &str) {
    let Ok(value) = serde_json::from_str::<serde_json::Value>(body) else {
        return;
    };
    let Some(request_id) = value.get("requestId").and_then(serde_json::Value::as_str) else {
        return;
    };
    let request_id = request_id.to_owned();
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(deadline_wait());
        post(&app, ConnectorEvent::Deadline(request_id));
    });
}

fn arm_run_deadline(app: &AppHandle, body: &str) {
    let Ok(value) = serde_json::from_str::<serde_json::Value>(body) else {
        return;
    };
    let Some(request_id) = value.get("requestId").and_then(serde_json::Value::as_str) else {
        return;
    };
    let request_id = request_id.to_owned();
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(run_deadline_wait());
        let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
            return;
        };
        core.expire_run_op(&request_id, now_ms());
    });
}

fn deadline_wait() -> Duration {
    Duration::from_millis(u64::try_from(OP_DEADLINE_MS).unwrap_or(30_000))
}

fn run_deadline_wait() -> Duration {
    Duration::from_millis(u64::try_from(RUN_OP_DEADLINE_MS).unwrap_or(90_000))
}

fn navigate(app: &AppHandle, url: &str) -> Result<(), String> {
    let Some(window) = app.get_webview_window(LABEL) else {
        return Ok(());
    };
    let quoted = serde_json::to_string(url).map_err(|error| error.to_string())?;
    window
        .eval(format!("window.location.assign({quoted})"))
        .map_err(|error| error.to_string())
}

fn window_title(app: &AppHandle) -> String {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return "Sign in to LinkedIn – Bondery Bridge".to_owned();
    };
    translate(&locale(core.inner()), "Connect.WindowTitle", &[])
}

fn connector_dir(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let app_data = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    Ok(linkedin_data_dir(&app_data))
}

fn log_window(action: &str, result: tauri::Result<()>) {
    if let Err(error) = result {
        log::error!("linkedin window {action}: {error}");
    }
}
