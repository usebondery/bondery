use std::sync::Arc;

use bridge_core::{now_ms, BridgeCore, REPLY_LIMIT};
use tauri::{AppHandle, State};

use super::host::{perform, LABEL};

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn connector_reply(
    app: AppHandle,
    webview: tauri::webview::Webview<tauri::Wry>,
    state: State<'_, Arc<BridgeCore>>,
    reply: String,
) -> Result<(), String> {
    if webview.label() != LABEL {
        log::warn!("connector reply rejected: window");
        return Ok(());
    }
    if reply.len() > REPLY_LIMIT {
        log::warn!("connector reply rejected: Oversize");
        return Ok(());
    }
    if state.run_active() {
        if !state.accept_run_reply(&reply, now_ms()) {
            log::warn!("connector reply rejected: run");
        }
        return Ok(());
    }
    match state.linkedin_reply(&reply, now_ms()) {
        Ok(update) => perform(&app, &update),
        Err(error) => {
            log::warn!("connector reply rejected: {}", error.code());
            Ok(())
        }
    }
}
