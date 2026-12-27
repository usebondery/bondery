#[cfg(test)]
mod acl_tests;
mod commands;
mod connectors;
mod logging;
mod shell;
mod sync;
#[cfg(test)]
mod test_ipc;

pub use sync::uninstall_cleanup;

use std::sync::Arc;

use bridge_core::{computer_name, current_platform, BridgeCore, CoreConfig, OpenBrowser};
#[cfg(any(debug_assertions, test))]
use specta_typescript::Typescript;
use tauri::Manager;
use tauri_plugin_opener::OpenerExt;
use tauri_specta::{collect_commands, Builder};

/// The server of this build, from `BONDERY_PUBLIC_WEBAPP_URL`.
const DEFAULT_SERVER: &str = env!("BONDERY_DEFAULT_SERVER");

fn command_builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new().commands(collect_commands![
        commands::app_info,
        commands::cancel_sign_in,
        commands::change_server,
        commands::connect_linkedin_cancel,
        commands::connect_linkedin_here,
        commands::connect_linkedin_show,
        commands::connect_linkedin_start,
        commands::connect_linkedin_stay,
        commands::connect_linkedin_switch,
        commands::disconnect_linkedin,
        connectors::bridge::connector_reply::<tauri::Wry>,
        commands::export_diagnostics,
        commands::get_status,
        commands::open_bondery,
        commands::open_account_settings,
        commands::open_import,
        commands::open_linkedin_password,
        commands::open_notification_settings,
        commands::open_applications_folder,
        commands::open_people,
        commands::open_person,
        commands::synced_people,
        commands::synced_person_photo,
        commands::open_sign_in_link,
        commands::continue_without_move,
        commands::offer_attention_test,
        commands::set_attention,
        commands::remove_all_data,
        commands::set_paused,
        commands::sync_now,
        commands::uninstall,
        commands::set_people_added,
        commands::set_start_at_login,
        commands::set_ui_language,
        commands::set_ui_theme,
        commands::ui_preferences,
        commands::sign_out,
        commands::start_sign_in,
        commands::welcome_state,
        commands::window_snapshot,
        commands::main_view,
        commands::navigate_main,
        commands::skip_linkedin,
        commands::finish_setup,
        commands::run_tray_action,
        commands::window_control,
        commands::open_download,
        commands::tray_popup_view,
        commands::tray_popup_layout,
        commands::tray_popup_hide,
    ])
}

/// Start the Tauri application.
///
/// A failure to export bindings, open the core, or build the app is logged, and `run` returns.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = command_builder();

    #[cfg(debug_assertions)]
    if let Err(error) = builder.export(Typescript::default(), "../src/lib/bindings.ts") {
        log::error!("export TypeScript bindings: {error}");
        return;
    }

    let app = match tauri::Builder::default()
        // First, so a second process ends before it touches anything, the log file included.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if !shell::is_autostart(args) {
                shell::spawn_launch(app);
            }
        }))
        .plugin(logging::plugin())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![shell::AUTOSTART_ARG]),
        ))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .setup(setup_app)
        .on_window_event(shell::on_window_event)
        .invoke_handler(builder.invoke_handler())
        .build(tauri::generate_context!())
    {
        Ok(app) => app,
        Err(error) => {
            log::error!("build Bondery Bridge: {error}");
            return;
        }
    };

    app.run(|app_handle, event| {
        if let tauri::RunEvent::ExitRequested { code, api, .. } = &event {
            if shell::keeps_running(*code) {
                api.prevent_exit();
            }
        }
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Reopen { .. } = &event {
            shell::spawn_launch(app_handle);
        }
        #[cfg(not(target_os = "macos"))]
        let _ = app_handle;
    });
}

fn setup_app(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let handle = app.handle().clone();
    let opener: OpenBrowser = Arc::new(move |url: &str| {
        handle
            .opener()
            .open_url(url, None::<&str>)
            .map_err(|_error| {
                // The error repeats the sign-in URL.
                log::error!("open browser failed");
                bridge_core::Error::Browser
            })
    });
    let core = BridgeCore::open(
        &app.path().app_data_dir()?,
        CoreConfig {
            default_server: DEFAULT_SERVER.to_owned(),
            version: env!("CARGO_PKG_VERSION").to_owned(),
            platform: current_platform(),
            computer_name: computer_name(),
        },
        opener,
    )
    .map_err(|error| -> Box<dyn std::error::Error> { error.code().to_owned().into() })?;
    app.manage(Arc::new(core));
    // Before the first window, so no window opens in the other theme.
    shell::apply_theme(app.handle());
    #[cfg(target_os = "macos")]
    app.handle()
        .set_activation_policy(tauri::ActivationPolicy::Accessory)?;
    connectors::inbox::start(app.handle());
    shell::register(app.handle());
    shell::install(app.handle())?;
    shell::sync_autostart(app.handle());
    shell::watch_changes(app.handle());
    sync::start(app.handle());
    if !shell::is_autostart(std::env::args()) {
        shell::spawn_launch(app.handle());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn export_bindings() {
        command_builder()
            .export(Typescript::default(), "../src/lib/bindings.ts")
            .expect("export TypeScript bindings");
    }
}
