use std::sync::Arc;
use std::time::Duration;

use bridge_core::{BridgeCore, MenuAction, MenuPlatform, PresentQuery};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager};

use super::clock::{locale, now_unix, time_zone};
use super::menu::render;
use super::notifications::deliver;
use super::windows::{apply_autostart, focus};

const TRAY_ID: &str = "main";

pub fn install(app: &AppHandle) -> tauri::Result<()> {
    let (menu, tooltip) = current(app)?;
    let mut tray = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(tooltip)
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| {
            if let Some(action) = MenuAction::parse(event.id.as_ref()) {
                handle(app, action);
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    let handle = app.clone();
    #[expect(
        clippy::infinite_loop,
        reason = "the tray refresh thread runs until the process exits"
    )]
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_mins(1));
        let tick = handle.clone();
        if let Err(error) = handle.run_on_main_thread(move || {
            if let Err(error) = refresh(&tick) {
                log::error!("tray refresh: {error}");
            }
        }) {
            log::error!("tray tick: {error}");
        }
    });
    Ok(())
}

pub fn refresh(app: &AppHandle) -> tauri::Result<()> {
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return Ok(());
    };
    let (menu, tooltip) = current(app)?;
    tray.set_menu(Some(menu))?;
    tray.set_tooltip(Some(tooltip))?;
    deliver(app);
    Ok(())
}

fn current(app: &AppHandle) -> tauri::Result<(tauri::menu::Menu<tauri::Wry>, String)> {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        let menu = render(app, &[])?;
        return Ok((menu, "Bondery Bridge".to_owned()));
    };
    let locale = locale(core.inner());
    let query = PresentQuery {
        platform: platform(),
        locale: &locale,
        now_unix: now_unix(),
        time_zone: time_zone(),
        update_version: None,
    };
    match core.tray_menu(&query) {
        Ok(menu) => Ok((render(app, &menu.items)?, menu.tooltip)),
        Err(error) => {
            log::error!("tray menu: {error}");
            Ok((render(app, &[])?, "Bondery Bridge".to_owned()))
        }
    }
}

fn handle(app: &AppHandle, action: MenuAction) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    match action {
        MenuAction::SignIn => focus(app, "welcome", None),
        MenuAction::ConnectLinkedIn
        | MenuAction::SignInLinkedIn
        | MenuAction::CheckInLinkedIn
        | MenuAction::ReconnectLinkedIn => focus(app, "connect", None),
        MenuAction::SyncNow => {
            let handle = app.clone();
            tauri::async_runtime::spawn(async move {
                crate::sync::sync_now(&handle).await;
            });
        }
        MenuAction::Pause | MenuAction::Resume => {
            let paused = matches!(action, MenuAction::Pause);
            if let Err(error) = core.set_paused(paused) {
                log::error!("pause: {error}");
            }
            if let Err(error) = refresh(app) {
                log::error!("refresh after pause: {error}");
            }
        }
        MenuAction::OpenBondery => open_home(core.inner()),
        MenuAction::Settings
        | MenuAction::UpdateNow
        | MenuAction::RestartToUpdate
        | MenuAction::CheckForUpdates => {
            focus(app, "settings", Some("general"));
        }
        MenuAction::Quit => app.exit(0),
    }
}

fn open_home(core: &BridgeCore) {
    if let Err(error) = core.open_stored_url("/app/home") {
        log::error!("open Bondery: {error}");
    }
}

const fn platform() -> MenuPlatform {
    if cfg!(windows) {
        MenuPlatform::Windows
    } else {
        MenuPlatform::Macos
    }
}

pub fn sync_autostart(app: &AppHandle) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    let locale = locale(core.inner());
    let query = PresentQuery {
        platform: platform(),
        locale: &locale,
        now_unix: now_unix(),
        time_zone: time_zone(),
        update_version: None,
    };
    let enabled = core
        .window_state(&query)
        .map_or(true, |state| state.start_at_login);
    apply_autostart(app, enabled);
}
