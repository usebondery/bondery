use std::sync::Arc;

use bridge_core::{BridgeCore, StatusProjection};
use serde::Serialize;
use specta::Type;
use tauri::State;

#[derive(Clone, Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub platform: String,
    pub version: String,
}

#[derive(Clone, Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct BridgeStatus {
    pub status: String,
    pub tray_icon: String,
    pub tray_line: String,
    pub tray_action: Option<String>,
    pub show_sync_now: bool,
    pub notify: String,
}

#[derive(Clone, Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SignedIn {
    pub user_id: String,
    pub display_name: String,
    pub api_origin: String,
}

impl From<StatusProjection> for BridgeStatus {
    fn from(projection: StatusProjection) -> Self {
        Self {
            status: projection.status_code(),
            tray_icon: projection.tray_icon.as_str().to_owned(),
            tray_line: projection.tray_line,
            tray_action: projection.tray_action,
            show_sync_now: projection.show_sync_now,
            notify: projection.notify.as_str().to_owned(),
        }
    }
}

#[tauri::command]
pub fn app_info() -> AppInfo {
    AppInfo {
        platform: std::env::consts::OS.to_owned(),
        version: env!("CARGO_PKG_VERSION").to_owned(),
    }
}

#[tauri::command]
pub fn get_status(state: State<'_, Arc<BridgeCore>>) -> Result<BridgeStatus, String> {
    state.status().map(BridgeStatus::from).map_err(user_error)
}

#[tauri::command]
pub async fn start_sign_in(
    state: State<'_, Arc<BridgeCore>>,
    address: Option<String>,
) -> Result<SignedIn, String> {
    let core = Arc::clone(&state);
    let signed = core.sign_in(address.as_deref()).await.map_err(user_error)?;
    Ok(SignedIn {
        user_id: signed.user_id,
        display_name: signed.display_name,
        api_origin: signed.api_origin,
    })
}

#[tauri::command]
pub async fn sign_out(state: State<'_, Arc<BridgeCore>>) -> Result<(), String> {
    let core = Arc::clone(&state);
    core.sign_out().await.map_err(user_error)
}

#[tauri::command]
pub async fn change_server(
    state: State<'_, Arc<BridgeCore>>,
    address: String,
) -> Result<SignedIn, String> {
    let core = Arc::clone(&state);
    let signed = core.change_server(&address).await.map_err(user_error)?;
    Ok(SignedIn {
        user_id: signed.user_id,
        display_name: signed.display_name,
        api_origin: signed.api_origin,
    })
}

fn user_error(error: bridge_core::Error) -> String {
    error.to_string()
}
