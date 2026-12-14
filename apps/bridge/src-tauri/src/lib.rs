mod commands;
mod tray;
mod window;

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
        commands::change_server,
        commands::get_status,
        commands::sign_out,
        commands::start_sign_in,
    ])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = command_builder();

    #[cfg(debug_assertions)]
    builder
        .export(Typescript::default(), "../src/lib/bindings.ts")
        .expect("export TypeScript bindings");

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            window::focus_settings(app);
        }))
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let handle = app.handle().clone();
            let opener: OpenBrowser = Arc::new(move |url: &str| {
                handle
                    .opener()
                    .open_url(url, None::<&str>)
                    .map_err(|_| bridge_core::Error::Browser)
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
            app.manage(Arc::new(core));
            #[cfg(target_os = "macos")]
            app.handle()
                .set_activation_policy(tauri::ActivationPolicy::Accessory)?;
            tray::install(app.handle())?;
            Ok(())
        })
        .invoke_handler(builder.invoke_handler())
        .run(tauri::generate_context!())
        .expect("error while running Bondery Bridge");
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
