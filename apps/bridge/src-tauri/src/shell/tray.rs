use std::sync::Arc;
use std::time::Duration;

use bridge_core::{BridgeCore, MenuAction, MenuPlatform, PresentQuery};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager};

use super::clock::{locale, now_unix, utc_offset_seconds};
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
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(60));
        let tick = handle.clone();
        let _ = handle.run_on_main_thread(move || {
            let _ = refresh(&tick);
        });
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
        utc_offset_seconds: utc_offset_seconds(),
        update_version: None,
    };
    match core.tray_menu(&query) {
        Ok(menu) => Ok((render(app, &menu.items)?, menu.tooltip)),
        Err(error) => {
            eprintln!("tray menu: {error}");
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
        MenuAction::SyncNow => focus(app, "settings", Some("sync")),
        MenuAction::Pause | MenuAction::Resume => {
            let paused = matches!(action, MenuAction::Pause);
            if let Err(error) = core.set_paused(paused) {
                eprintln!("pause: {error}");
            }
            let _ = refresh(app);
        }
        MenuAction::OpenBondery => open_home(core.inner()),
        MenuAction::Settings => focus(app, "settings", Some("general")),
        MenuAction::UpdateNow | MenuAction::RestartToUpdate | MenuAction::CheckForUpdates => {
            focus(app, "settings", Some("general"))
        }
        MenuAction::Quit => app.exit(0),
    }
}

fn open_home(core: &BridgeCore) {
    if let Err(error) = core.open_stored_url("/app/home") {
        eprintln!("open Bondery: {error}");
    }
}

fn platform() -> MenuPlatform {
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
        utc_offset_seconds: utc_offset_seconds(),
        update_version: None,
    };
    let enabled = core
        .window_state(&query)
        .map(|state| state.start_at_login)
        .unwrap_or(true);
    apply_autostart(app, enabled);
}
