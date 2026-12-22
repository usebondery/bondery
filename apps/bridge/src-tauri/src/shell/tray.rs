use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use bridge_core::{hover_text, BridgeCore, MenuAction, MenuPlatform, PresentQuery, TrayBadge};
use tauri::image::Image;
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager};

use super::clock::{locale, now_unix, time_zone};
use super::menu::render;
use super::notifications::deliver;
use super::windows::{apply_autostart, focus};

const TRAY_ID: &str = "main";

static LAST_BADGE: Mutex<Option<TrayBadge>> = Mutex::new(None);

pub fn install(app: &AppHandle) -> tauri::Result<()> {
    let (menu, tooltip, badge) = current(app)?;
    let mut tray = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(&tooltip)
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| {
            if let Some(action) = MenuAction::parse(event.id.as_ref()) {
                handle(app, action);
            }
        });
    tray = tray.icon(badge_image(badge)?);
    let built = tray.build(app)?;
    apply_accessibility(&built, &tooltip)?;
    remember_badge(badge);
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
    let (menu, tooltip, badge) = current(app)?;
    tray.set_menu(Some(menu))?;
    apply_accessibility(&tray, &tooltip)?;
    if badge_changed(badge) {
        tray.set_icon(Some(badge_image(badge)?))?;
        remember_badge(badge);
    }
    deliver(app);
    Ok(())
}

fn current(app: &AppHandle) -> tauri::Result<(tauri::menu::Menu<tauri::Wry>, String, TrayBadge)> {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        let menu = render(app, &[])?;
        return Ok((menu, fallback_hover(app), TrayBadge::None));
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
        Ok(menu) => Ok((render(app, &menu.items)?, menu.tooltip, menu.badge)),
        Err(error) => {
            log::error!("tray menu: {error}");
            Ok((render(app, &[])?, fallback_hover(app), TrayBadge::None))
        }
    }
}

fn fallback_hover(app: &AppHandle) -> String {
    app.try_state::<Arc<BridgeCore>>().map_or_else(
        || "Bondery Bridge".to_owned(),
        |core| hover_text(&locale(core.inner()), TrayBadge::None),
    )
}

fn apply_accessibility(tray: &tauri::tray::TrayIcon, tooltip: &str) -> tauri::Result<()> {
    tray.set_tooltip(Some(tooltip))?;
    Ok(())
}

fn badge_changed(badge: TrayBadge) -> bool {
    LAST_BADGE
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .as_ref()
        != Some(&badge)
}

fn remember_badge(badge: TrayBadge) {
    *LAST_BADGE.lock().unwrap_or_else(PoisonError::into_inner) = Some(badge);
}

fn badge_image(badge: TrayBadge) -> tauri::Result<Image<'static>> {
    Image::from_bytes(badge_png(badge))
}

const fn badge_png(badge: TrayBadge) -> &'static [u8] {
    match badge {
        TrayBadge::None => tray_png_none(),
        TrayBadge::Syncing => tray_png_syncing(),
        TrayBadge::Paused => tray_png_paused(),
        TrayBadge::Waiting => tray_png_waiting(),
        TrayBadge::Attention => tray_png_attention(),
        TrayBadge::Stopped => tray_png_stopped(),
        TrayBadge::SignedOut => tray_png_signed_out(),
    }
}

macro_rules! tray_png {
    ($name:ident, $stem:literal) => {
        const fn $name() -> &'static [u8] {
            #[cfg(windows)]
            {
                include_bytes!(concat!("../../icons/tray/", $stem, "-32.png"))
            }
            #[cfg(not(windows))]
            {
                include_bytes!(concat!("../../icons/tray/", $stem, "-64.png"))
            }
        }
    };
}

tray_png!(tray_png_none, "none");
tray_png!(tray_png_syncing, "syncing");
tray_png!(tray_png_paused, "paused");
tray_png!(tray_png_waiting, "waiting");
tray_png!(tray_png_attention, "attention");
tray_png!(tray_png_stopped, "stopped");
tray_png!(tray_png_signed_out, "signed_out");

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
