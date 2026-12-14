use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

pub const SETTINGS_LABEL: &str = "settings";

pub fn focus_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }

    if let Err(error) = open_settings(app) {
        eprintln!("open settings window: {error}");
    }
}

fn open_settings(app: &AppHandle) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, SETTINGS_LABEL, WebviewUrl::App("index.html".into()))
        .title("Bondery Bridge")
        .inner_size(480.0, 360.0)
        .min_inner_size(360.0, 240.0)
        .resizable(true)
        .center()
        .build()?;
    Ok(())
}
