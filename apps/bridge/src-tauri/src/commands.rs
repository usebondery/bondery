use std::sync::Arc;

use bridge_core::{
    now_ms, BridgeCore, MenuPlatform, PresentQuery, StatusProjection, WelcomeState, WindowState,
};
use serde::Serialize;
use specta::Type;
use tauri::{AppHandle, State};

use crate::connectors::perform;
use crate::shell::{
    apply_autostart, continue_without_move as mark_continued_without_move, locale, needs_move,
    now_unix, offer_attention_test as send_done_attention_test, open_external, open_path, refresh,
    send_attention_test, show_move_step, time_zone,
};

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
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn get_status(state: State<'_, Arc<BridgeCore>>) -> Result<BridgeStatus, String> {
    state
        .status()
        .map(BridgeStatus::from)
        .map_err(|error| user_error(&error))
}

#[tauri::command]
pub async fn start_sign_in(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
    address: Option<String>,
) -> Result<SignedIn, String> {
    let core = Arc::clone(&state);
    let signed = core
        .sign_in(address.as_deref())
        .await
        .map_err(|error| user_error(&error))?;
    log_refresh(&app);
    Ok(SignedIn {
        user_id: signed.user_id,
        display_name: signed.display_name,
        api_origin: signed.api_origin,
    })
}

#[tauri::command]
pub async fn sign_out(app: AppHandle, state: State<'_, Arc<BridgeCore>>) -> Result<(), String> {
    let core = Arc::clone(&state);
    core.sign_out().await.map_err(|error| user_error(&error))?;
    log_refresh(&app);
    Ok(())
}

#[tauri::command]
pub async fn change_server(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
    address: String,
) -> Result<SignedIn, String> {
    let core = Arc::clone(&state);
    let signed = core
        .change_server(&address)
        .await
        .map_err(|error| user_error(&error))?;
    log_refresh(&app);
    Ok(SignedIn {
        user_id: signed.user_id,
        display_name: signed.display_name,
        api_origin: signed.api_origin,
    })
}

fn user_error(error: &bridge_core::Error) -> String {
    error.to_string()
}

#[derive(Clone, Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct WelcomeView {
    pub phase: String,
    pub server_address: String,
    pub host: String,
    pub default_server: bool,
    pub error_code: Option<String>,
    pub sign_in_url: Option<String>,
    pub needs_move: bool,
    pub show_move_step: bool,
}

#[derive(Clone, Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
#[expect(
    clippy::struct_excessive_bools,
    reason = "WindowSnapshot is the settings UI payload; each bool is an independent flag"
)]
pub struct WindowSnapshot {
    pub status: String,
    pub status_line: String,
    pub show_sync_now: bool,
    pub next_sync: Option<String>,
    pub paused: bool,
    pub signed_in: bool,
    pub display_name: String,
    pub email: String,
    pub picture: Option<String>,
    pub server_address: String,
    pub server_host: String,
    pub default_server: bool,
    pub linkedin_connected: bool,
    pub linkedin_name: String,
    pub connect_new_name: String,
    pub connect_old_name: String,
    pub connect_computer: String,
    pub start_at_login: bool,
    pub people_added: bool,
    pub attention: bool,
    pub updates_auto: bool,
    pub connect_phase: String,
    pub version: String,
    pub platform: String,
    pub needs_move: bool,
}

impl From<WelcomeState> for WelcomeView {
    fn from(state: WelcomeState) -> Self {
        Self {
            phase: state.phase,
            server_address: state.server_address,
            host: state.host,
            default_server: state.default_server,
            error_code: state.error_code,
            sign_in_url: state.sign_in_url,
            needs_move: needs_move(),
            show_move_step: show_move_step(),
        }
    }
}

impl WindowSnapshot {
    fn from_state(state: WindowState, version: &str) -> Self {
        Self {
            status: state.status,
            status_line: state.status_line,
            show_sync_now: state.show_sync_now,
            next_sync: state.next_sync,
            paused: state.paused,
            signed_in: state.signed_in,
            display_name: state.display_name,
            email: state.email,
            picture: state.picture,
            server_address: state.server_address,
            server_host: state.server_host,
            default_server: state.default_server,
            linkedin_connected: state.linkedin_connected,
            linkedin_name: state.linkedin_name,
            connect_new_name: state.connect_new_name,
            connect_old_name: state.connect_old_name,
            connect_computer: state.connect_computer,
            start_at_login: state.start_at_login,
            people_added: state.people_added,
            attention: state.attention,
            updates_auto: state.updates_auto,
            connect_phase: state.connect_phase,
            version: version.to_owned(),
            platform: std::env::consts::OS.to_owned(),
            needs_move: needs_move(),
        }
    }
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn welcome_state(state: State<'_, Arc<BridgeCore>>) -> Result<WelcomeView, String> {
    state
        .welcome_state()
        .map(WelcomeView::from)
        .map_err(|error| user_error(&error))
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn window_snapshot(state: State<'_, Arc<BridgeCore>>) -> Result<WindowSnapshot, String> {
    let locale = locale(&state);
    let view = state
        .window_state(&query(&locale))
        .map_err(|error| user_error(&error))?;
    Ok(WindowSnapshot::from_state(view, state.version_label()))
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn cancel_sign_in(state: State<'_, Arc<BridgeCore>>) {
    state.cancel_sign_in();
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn open_bondery(state: State<'_, Arc<BridgeCore>>) -> Result<(), String> {
    state
        .open_stored_url("/app/home")
        .map_err(|error| user_error(&error))
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn open_import(state: State<'_, Arc<BridgeCore>>) -> Result<(), String> {
    state
        .open_stored_url("/app/settings#data-management")
        .map_err(|error| user_error(&error))
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn open_people(state: State<'_, Arc<BridgeCore>>) -> Result<(), String> {
    state
        .open_stored_url("/app/people")
        .map_err(|error| user_error(&error))
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn open_sign_in_link(state: State<'_, Arc<BridgeCore>>) -> Result<(), String> {
    state.open_sign_in_url().map_err(|error| user_error(&error))
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn open_linkedin_password(app: AppHandle) {
    open_external(
        &app,
        "https://www.linkedin.com/psettings/sign-in-and-security",
    );
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn open_notification_settings(app: AppHandle) {
    let url = if cfg!(windows) {
        "ms-settings:notifications"
    } else if cfg!(target_os = "macos") {
        "x-apple.systempreferences:com.apple.preference.notifications"
    } else {
        return;
    };
    open_external(&app, url);
}

#[tauri::command]
pub async fn sync_now(app: AppHandle) -> Result<(), String> {
    crate::sync::sync_now(&app).await;
    log_refresh(&app);
    Ok(())
}

#[tauri::command]
pub async fn remove_all_data(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    crate::sync::run_cleanup(&app, &state)
        .await
        .map_err(|error| user_error(&error))?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
pub async fn uninstall(app: AppHandle, state: State<'_, Arc<BridgeCore>>) -> Result<(), String> {
    crate::sync::run_cleanup(&app, &state)
        .await
        .map_err(|error| user_error(&error))?;
    #[cfg(target_os = "macos")]
    crate::sync::move_app_to_trash().map_err(|error| user_error(&error))?;
    app.exit(0);
    Ok(())
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn set_paused(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
    paused: bool,
) -> Result<(), String> {
    state
        .set_paused(paused)
        .map_err(|error| user_error(&error))?;
    log_refresh(&app);
    Ok(())
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn set_start_at_login(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
    enabled: bool,
) -> Result<(), String> {
    state
        .set_start_at_login(enabled)
        .map_err(|error| user_error(&error))?;
    apply_autostart(&app, enabled);
    Ok(())
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn set_people_added(state: State<'_, Arc<BridgeCore>>, enabled: bool) -> Result<(), String> {
    state
        .set_people_added(enabled)
        .map_err(|error| user_error(&error))
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn set_attention(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
    enabled: bool,
) -> Result<(), String> {
    let send_test = state
        .set_attention(enabled)
        .map_err(|error| user_error(&error))?;
    if send_test {
        send_attention_test(&app);
    }
    Ok(())
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn offer_attention_test(app: AppHandle) {
    send_done_attention_test(&app);
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn continue_without_move(app: AppHandle, state: State<'_, Arc<BridgeCore>>) {
    mark_continued_without_move();
    let signed_in = state
        .status()
        .is_ok_and(|status| status.status_code() != "signed_out");
    if signed_in {
        crate::shell::focus(&app, "settings", None);
        if let Some(window) = tauri::Manager::get_webview_window(&app, "welcome") {
            if let Err(error) = window.close() {
                log::error!("close welcome: {error}");
            }
        }
    }
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn open_applications_folder(app: AppHandle) {
    open_path(&app, "/Applications");
    app.exit(0);
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn set_updates_auto(state: State<'_, Arc<BridgeCore>>, enabled: bool) -> Result<(), String> {
    state
        .set_updates_auto(enabled)
        .map_err(|error| user_error(&error))
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn set_ui_locale(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
    locale_tag: String,
) -> Result<(), String> {
    state
        .set_ui_locale(&locale_tag)
        .map_err(|error| user_error(&error))?;
    log_refresh(&app);
    Ok(())
}

#[tauri::command]
pub async fn connect_linkedin_start(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    if let Err(error) = state.refresh_linkedin_elsewhere().await {
        log::warn!("linkedin heartbeat skipped: {}", error.code());
    }
    let update = state
        .linkedin_start(now_ms())
        .map_err(|error| user_error(&error))?;
    perform(&app, &update)
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn connect_linkedin_cancel(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    perform(&app, &state.linkedin_cancel())
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn connect_linkedin_show(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    perform(&app, &state.linkedin_show())
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn connect_linkedin_switch(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    let update = state
        .linkedin_switch(now_ms())
        .map_err(|error| user_error(&error))?;
    perform(&app, &update)
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn connect_linkedin_stay(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    perform(&app, &state.linkedin_stay())
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn connect_linkedin_here(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    perform(&app, &state.linkedin_confirm_here(now_ms()))
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn disconnect_linkedin(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    let update = state
        .disconnect_linkedin()
        .map_err(|error| user_error(&error))?;
    perform(&app, &update)
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn export_diagnostics(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<String, String> {
    let locale = locale(&state);
    let path = state
        .export_diagnostics(&query(&locale))
        .map_err(|error| user_error(&error))?;
    let text = path.display().to_string();
    open_path(&app, &text);
    Ok(text)
}

fn log_refresh(app: &AppHandle) {
    if let Err(error) = refresh(app) {
        log::error!("refresh tray: {error}");
    }
}

fn query(locale: &str) -> PresentQuery<'_> {
    PresentQuery {
        platform: if cfg!(windows) {
            MenuPlatform::Windows
        } else {
            MenuPlatform::Macos
        },
        locale,
        now_unix: now_unix(),
        time_zone: time_zone(),
        update_version: None,
    }
}
