use std::sync::Arc;

use bridge_core::{
    now_ms, BridgeCore, MainView, MenuAction, MenuPlatform, PresentQuery, StatusProjection,
    WelcomeState, WhenFormat, WindowState,
};
use serde::Serialize;
use specta::Type;
use tauri::{AppHandle, Manager, State};

use crate::connectors::{host, perform};
use crate::logging;
use crate::shell::{
    apply_autostart, continue_without_move as mark_continued_without_move, current_view, hide_main,
    locale, navigate, needs_move, now_unix, offer_attention_test as send_done_attention_test,
    open_external, open_launch_view, open_main, open_path, send_attention_test, show_move_step,
    time_zone, ViewTarget,
};
use crate::shell::{
    control_main, hide_popup, layout_popup, menu_data, popup_view, run_action, PageView,
    PrimaryAction, SyncedPeople, ThemeChoice, TrayBadge, TrayPopupView, UiPreferences,
    WindowAction,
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
    open_launch_view(&app).await;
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
    open_launch_view(&app).await;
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
    open_launch_view(&app).await;
    Ok(SignedIn {
        user_id: signed.user_id,
        display_name: signed.display_name,
        api_origin: signed.api_origin,
    })
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn main_view(app: AppHandle) -> ViewTarget {
    current_view(&app)
}

/// A move inside the main window. The answer is the view the page may show.
#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn navigate_main(app: AppHandle, view: PageView) -> ViewTarget {
    navigate(&app, view.into())
}

/// "Not now" on Connect.
#[tauri::command]
pub async fn skip_linkedin(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    state.defer_linkedin().map_err(|error| user_error(&error))?;
    open_main(
        &app,
        bridge_core::ViewTarget {
            view: MainView::Sync,
            linkedin_connected_notice: false,
        },
    )
    .await;
    Ok(())
}

/// "Done" at the end of setup.
#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn finish_setup(app: AppHandle, state: State<'_, Arc<BridgeCore>>) -> Result<(), String> {
    state.finish_setup().map_err(|error| user_error(&error))?;
    hide_main(&app);
    Ok(())
}

/// A row of the popup, or the primary button of a page.
#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn run_tray_action(app: AppHandle, action: String) -> Result<(), String> {
    let action = MenuAction::parse(&action).ok_or_else(|| "Unknown action.".to_owned())?;
    hide_popup(&app);
    run_action(&app, action);
    Ok(())
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn window_control(app: AppHandle, action: WindowAction) {
    control_main(&app, action);
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn open_download(app: AppHandle, state: State<'_, Arc<BridgeCore>>) {
    crate::shell::open_download(&app, &state);
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn tray_popup_view(state: State<'_, Arc<BridgeCore>>) -> Result<TrayPopupView, String> {
    menu_data(&state)
        .map(popup_view)
        .map_err(|error| user_error(&error))
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn tray_popup_layout(app: AppHandle, height: f64) {
    layout_popup(&app, height);
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn tray_popup_hide(app: AppHandle) {
    hide_popup(&app);
}

fn user_error(error: &bridge_core::Error) -> String {
    error.to_string()
}

#[derive(Clone, Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct WelcomeView {
    pub phase: String,
    pub server_address: String,
    /// What the user typed for this attempt. Null is the server of this build.
    pub typed_address: Option<String>,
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
    pub server_address: String,
    pub server_host: String,
    pub default_server: bool,
    pub linkedin_connected: bool,
    pub linkedin_name: String,
    pub linkedin_photo: Option<String>,
    pub user_photo: Option<String>,
    pub connect_new_name: String,
    pub connect_old_name: String,
    pub connect_computer: String,
    pub start_at_login: bool,
    pub people_added: bool,
    pub attention: bool,
    pub connect_phase: String,
    pub version: String,
    pub platform: String,
    pub needs_move: bool,
    pub badge: TrayBadge,
    pub badge_label: String,
    pub primary_action: Option<PrimaryAction>,
}

impl From<WelcomeState> for WelcomeView {
    fn from(state: WelcomeState) -> Self {
        Self {
            phase: state.phase,
            server_address: state.server_address,
            typed_address: state.typed_address,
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
            server_address: state.server_address,
            server_host: state.server_host,
            default_server: state.default_server,
            linkedin_connected: state.linkedin_connected,
            linkedin_name: state.linkedin_name,
            linkedin_photo: state.linkedin_photo,
            user_photo: state.user_photo,
            connect_new_name: state.connect_new_name,
            connect_old_name: state.connect_old_name,
            connect_computer: state.connect_computer,
            start_at_login: state.start_at_login,
            people_added: state.people_added,
            attention: state.attention,
            connect_phase: state.connect_phase,
            version: version.to_owned(),
            platform: std::env::consts::OS.to_owned(),
            needs_move: needs_move(),
            badge: state.badge.into(),
            badge_label: state.badge_label,
            primary_action: state.primary_action.map(|(action, label)| PrimaryAction {
                id: action.id().to_owned(),
                label,
            }),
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
pub fn open_account_settings(state: State<'_, Arc<BridgeCore>>) -> Result<(), String> {
    state
        .open_stored_url("/app/settings")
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

/// One page of the people that runs added or read.
#[tauri::command]
pub async fn synced_people(
    state: State<'_, Arc<BridgeCore>>,
    search: String,
    offset: u32,
) -> Result<SyncedPeople, String> {
    let core = Arc::clone(&state);
    let locale = locale(&core);
    let format = WhenFormat {
        locale: &locale,
        now_unix: now_unix(),
        time_zone: time_zone(),
    };
    core.synced_people(&search, offset, &format)
        .await
        .map(SyncedPeople::from)
        .map_err(|error| {
            log::warn!("read synced people: {}", error.code());
            user_error(&error)
        })
}

/// The photo of a listed person as a `data:` URL.
#[tauri::command]
pub async fn synced_person_photo(
    state: State<'_, Arc<BridgeCore>>,
    person_id: String,
) -> Result<Option<String>, String> {
    let core = Arc::clone(&state);
    Ok(core.synced_person_photo(&person_id).await)
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn open_person(state: State<'_, Arc<BridgeCore>>, person_id: String) -> Result<(), String> {
    state
        .open_person(&person_id)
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
    crate::sync::sync_now(&app)
        .await
        .map_err(|error| user_error(&error))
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
pub fn set_paused(state: State<'_, Arc<BridgeCore>>, paused: bool) -> Result<(), String> {
    state.set_paused(paused).map_err(|error| user_error(&error))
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
pub async fn continue_without_move(app: AppHandle) {
    mark_continued_without_move();
    open_launch_view(&app).await;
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
pub fn ui_preferences(state: State<'_, Arc<BridgeCore>>) -> Result<UiPreferences, String> {
    Ok(UiPreferences {
        language: locale(&state),
        theme: state.ui_theme().map_err(|error| user_error(&error))?.into(),
    })
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn set_ui_language(state: State<'_, Arc<BridgeCore>>, language: String) -> Result<(), String> {
    state
        .set_ui_language(&language)
        .map_err(|error| user_error(&error))
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass AppHandle, State, and deserialized arguments by value"
)]
pub fn set_ui_theme(state: State<'_, Arc<BridgeCore>>, theme: ThemeChoice) -> Result<(), String> {
    state
        .set_ui_theme(theme.into())
        .map_err(|error| user_error(&error))
}

#[tauri::command]
pub async fn connect_linkedin_start(app: AppHandle) -> Result<(), String> {
    host::start_connect(&app).await
}

#[tauri::command]
pub async fn connect_linkedin_cancel(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    perform(&app, &state.linkedin_cancel()).await
}

#[tauri::command]
pub async fn connect_linkedin_show(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    perform(&app, &state.linkedin_show()).await
}

#[tauri::command]
pub async fn connect_linkedin_switch(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    let update = state
        .linkedin_switch(now_ms())
        .map_err(|error| user_error(&error))?;
    perform(&app, &update).await
}

#[tauri::command]
pub async fn connect_linkedin_stay(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    perform(&app, &state.linkedin_stay()).await
}

#[tauri::command]
pub async fn connect_linkedin_here(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    perform(&app, &state.linkedin_confirm_here(now_ms())).await
}

#[tauri::command]
pub async fn disconnect_linkedin(
    app: AppHandle,
    state: State<'_, Arc<BridgeCore>>,
) -> Result<(), String> {
    let update = state
        .disconnect_linkedin()
        .map_err(|error| user_error(&error))?;
    perform(&app, &update).await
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
    let log_tail = app
        .path()
        .app_log_dir()
        .map_or_default(|dir| logging::tail(&dir));
    let path = state
        .export_diagnostics(&query(&locale), &log_tail)
        .map_err(|error| user_error(&error))?;
    let text = path.display().to_string();
    open_path(&app, &text);
    Ok(text)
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
