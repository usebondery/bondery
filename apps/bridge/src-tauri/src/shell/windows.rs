use std::sync::Arc;

use bridge_core::{translate, BridgeCore};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

use super::clock::locale;

pub fn focus_for_launch(app: &AppHandle) {
    let signed_in = app
        .try_state::<Arc<BridgeCore>>()
        .and_then(|core| core.status().ok())
        .is_some_and(|status| status.status_code() != "signed_out");
    if signed_in {
        focus(app, "settings", None);
    } else {
        focus(app, "welcome", None);
    }
}

pub fn focus(app: &AppHandle, label: &str, hash: Option<&str>) {
    if let Some(window) = app.get_webview_window(label) {
        if let Some(hash) = hash.filter(|value| !value.is_empty()) {
            let _ = window.eval(format!("window.location.hash = {hash:?}"));
        }
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }
    if let Err(error) = open(app, label, hash.unwrap_or("")) {
        eprintln!("open {label} window: {error}");
    }
}

fn open(app: &AppHandle, label: &str, hash: &str) -> tauri::Result<()> {
    let url = if hash.is_empty() {
        "index.html".to_owned()
    } else {
        format!("index.html#{hash}")
    };
    let (width, height) = match label {
        "connect" => (640.0, 820.0),
        "settings" => (640.0, 720.0),
        "done" => (520.0, 680.0),
        _ => (520.0, 640.0),
    };
    WebviewWindowBuilder::new(app, label, WebviewUrl::App(url.into()))
        .title(window_title(app, label))
        .inner_size(width, height)
        .min_inner_size(420.0, 480.0)
        .resizable(true)
        .center()
        .focused(true)
        .build()?;
    Ok(())
}

fn window_title(app: &AppHandle, label: &str) -> String {
    let key = match label {
        "welcome" => "Welcome.Title",
        "connect" => "Connect.Title",
        "done" => "Done.Title",
        _ => "Settings.Title",
    };
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return "Bondery Bridge".to_owned();
    };
    translate(&locale(core.inner()), key, &[])
}

pub fn open_path(app: &AppHandle, path: &str) {
    use tauri_plugin_opener::OpenerExt;
    let _ = app.opener().open_path(path, None::<&str>);
}

pub fn open_external(app: &AppHandle, url: &str) {
    use tauri_plugin_opener::OpenerExt;
    let _ = app.opener().open_url(url, None::<&str>);
}

pub fn apply_autostart(app: &AppHandle, enabled: bool) {
    use tauri_plugin_autostart::ManagerExt;
    let manager = app.autolaunch();
    if enabled {
        let _ = manager.enable();
    } else {
        let _ = manager.disable();
    }
}
