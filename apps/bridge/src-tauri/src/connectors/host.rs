use std::sync::Arc;
use std::time::Duration;

use bridge_core::{
    clear_connector_dir, linkedin_data_dir, linkedin_navigation, now_ms, translate, BridgeCore,
    ConnectAction, ConnectUpdate, Connector, LinkedInConnector, Navigation, LINKEDIN_PROFILE_ID,
    OP_DEADLINE_MS, RUN_OP_DEADLINE_MS,
};
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

use crate::shell::{locale, refresh};

pub const LABEL: &str = "connector-linkedin";

pub fn perform(app: &AppHandle, update: &ConnectUpdate) -> Result<(), String> {
    for action in &update.actions {
        match action {
            ConnectAction::OpenWindow => open_linkedin(app, true)?,
            ConnectAction::OpenHidden => open_linkedin(app, false)?,
            ConnectAction::ShowWindow => show_linkedin(app),
            ConnectAction::CloseWindow => close_linkedin(app),
            ConnectAction::ClearStore => clear_linkedin(app)?,
            ConnectAction::Eval(body) => eval_dispatch(app, body)?,
            ConnectAction::Navigate(url) => navigate(app, url)?,
        }
    }
    emit_phase(app, &update.phase);
    refresh_tray(app);
    Ok(())
}

fn open_linkedin(app: &AppHandle, visible: bool) -> Result<(), String> {
    if app.get_webview_window(LABEL).is_some()
        || linkedin_windows(app) >= LinkedInConnector.policy().max_webviews
    {
        if visible {
            show_linkedin(app);
        }
        return Ok(());
    }
    let dir = connector_dir(app)?;
    std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    let url =
        tauri::Url::parse(LinkedInConnector.session_url()).map_err(|error| error.to_string())?;
    let window = build_linkedin(app, url, dir, visible)?;
    watch_close(app, &window);
    if visible {
        show_linkedin(app);
    }
    Ok(())
}

fn build_linkedin(
    app: &AppHandle,
    url: tauri::Url,
    dir: std::path::PathBuf,
    visible: bool,
) -> Result<tauri::WebviewWindow, String> {
    let navigation_app = app.clone();
    let page_app = app.clone();
    WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(url))
        .title(window_title(app))
        .inner_size(960.0, 800.0)
        .min_inner_size(480.0, 640.0)
        .resizable(true)
        .center()
        .visible(visible)
        .focused(visible)
        .initialization_script(init_script())
        .data_directory(dir)
        .profile_identifier(LINKEDIN_PROFILE_ID)
        .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
        .on_new_window(|_url, _features| tauri::webview::NewWindowResponse::Deny)
        .on_navigation(move |url| allow_navigation(&navigation_app, url.as_str()))
        .on_page_load(move |_window, payload| {
            on_page_load(&page_app, payload.event(), payload.url().as_str());
        })
        .build()
        .map_err(|error| error.to_string())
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

fn on_page_load(app: &AppHandle, event: PageLoadEvent, url: &str) {
    if event != PageLoadEvent::Finished {
        return;
    }
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    match core.linkedin_page(url, now_ms()) {
        Ok(update) => {
            if let Err(error) = perform(app, &update) {
                log::error!("linkedin page: {error}");
            }
        }
        Err(error) => log::error!("linkedin page: {}", error.code()),
    }
}

fn watch_close(app: &AppHandle, window: &tauri::WebviewWindow) {
    let events = app.clone();
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::CloseRequested { .. } = event {
            let Some(core) = events.try_state::<Arc<BridgeCore>>() else {
                return;
            };
            let update = core.linkedin_closed();
            if let Err(error) = perform(&events, &update) {
                log::error!("linkedin close: {error}");
            }
        }
    });
}

fn linkedin_windows(app: &AppHandle) -> usize {
    usize::from(app.get_webview_window(LABEL).is_some())
}

fn show_linkedin(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(LABEL) {
        log_window("unminimize", window.unminimize());
        log_window("show", window.show());
        log_window("focus", window.set_focus());
    }
}

fn close_linkedin(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(LABEL) {
        log_window("close", window.close());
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

pub fn open_hidden(app: &AppHandle) -> Result<(), String> {
    open_linkedin(app, false)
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
        let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
            return;
        };
        match core.linkedin_deadline(&request_id, now_ms()) {
            Ok(update) => {
                if update.phase == "closed" {
                    if let Err(error) = perform(&app, &update) {
                        log::error!("linkedin deadline: {error}");
                    }
                }
            }
            Err(error) => log::error!("linkedin deadline: {}", error.code()),
        }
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

fn init_script() -> String {
    let bundle = include_str!(env!("LINKEDIN_IIFE"));
    format!(
        "{bundle}\n;(function(){{var core=window.__TAURI__&&window.__TAURI__.core;if(!core||typeof core.invoke!=='function')return;var invoke=core.invoke.bind(core);core.invoke=function(command,args){{if(command==='connector_reply'&&args&&typeof args.reply!=='string'){{return invoke(command,{{reply:JSON.stringify(args.reply)}});}}return invoke(command,args);}};}})();"
    )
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

fn emit_phase(app: &AppHandle, phase: &str) {
    if let Err(error) = app.emit("connect-phase", phase) {
        log::error!("connect phase: {error}");
    }
}

fn refresh_tray(app: &AppHandle) {
    if let Err(error) = refresh(app) {
        log::error!("refresh tray: {error}");
    }
}

fn log_window(action: &str, result: tauri::Result<()>) {
    if let Err(error) = result {
        log::error!("linkedin window {action}: {error}");
    }
}
