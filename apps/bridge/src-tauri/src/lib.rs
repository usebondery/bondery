mod commands;
mod connectors;
mod shell;
mod sync;

pub use sync::uninstall_cleanup;

use std::sync::Arc;

use bridge_core::{computer_name, current_platform, BridgeCore, CoreConfig, OpenBrowser};
#[cfg(any(debug_assertions, test))]
use specta_typescript::Typescript;
use tauri::Manager;
use tauri_plugin_opener::OpenerExt;
use tauri_specta::{collect_commands, Builder};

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
        connectors::bridge::connector_reply,
        commands::export_diagnostics,
        commands::get_status,
        commands::open_bondery,
        commands::open_import,
        commands::open_linkedin_password,
        commands::open_notification_settings,
        commands::open_applications_folder,
        commands::open_people,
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
        commands::set_ui_locale,
        commands::set_updates_auto,
        commands::sign_out,
        commands::start_sign_in,
        commands::welcome_state,
        commands::window_snapshot,
    ])
}

/// Start the Tauri application.
///
/// A failure to export bindings, open the core, or build the app is logged, and `run` returns.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
#[expect(
    clippy::large_stack_frames,
    reason = "tauri::generate_context! builds the invoke handler on the stack"
)]
pub fn run() {
    let builder = command_builder();

    #[cfg(debug_assertions)]
    if let Err(error) = builder.export(Typescript::default(), "../src/lib/bindings.ts") {
        log::error!("export TypeScript bindings: {error}");
        return;
    }

    let app = match tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            shell::focus_for_launch(app);
        }))
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .setup(setup_app)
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
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Reopen { .. } = &event {
            shell::focus_for_launch(app_handle);
        }
        #[cfg(not(target_os = "macos"))]
        let _ = (app_handle, event);
    });
}

fn setup_app(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let handle = app.handle().clone();
    let opener: OpenBrowser = Arc::new(move |url: &str| {
        handle
            .opener()
            .open_url(url, None::<&str>)
            .map_err(|error| {
                log::error!("open browser: {error}");
                bridge_core::Error::Browser
            })
    });
    let core = BridgeCore::open(
        &app.path().app_data_dir()?,
        CoreConfig {
            version: env!("CARGO_PKG_VERSION").to_owned(),
            platform: current_platform(),
            computer_name: computer_name(),
        },
        opener,
    )
    .map_err(|error| -> Box<dyn std::error::Error> { error.to_string().into() })?;
    let signed_out = core
        .status()
        .map_or(true, |status| status.status_code() == "signed_out");
    app.manage(Arc::new(core));
    #[cfg(target_os = "macos")]
    app.handle()
        .set_activation_policy(tauri::ActivationPolicy::Accessory)?;
    shell::register(app.handle());
    shell::install(app.handle())?;
    shell::sync_autostart(app.handle());
    sync::start(app.handle());
    if signed_out || shell::show_move_step() {
        shell::focus(app.handle(), "welcome", None);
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
