use std::sync::{Arc, Mutex, PoisonError};

use bridge_core::{
    hover_text, BridgeCore, Error, MainView, MenuAction, MenuPlatform, PresentQuery, TrayBadge,
    TrayMenu,
};
use tauri::image::Image;
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager};

use super::clock::{locale, now_unix, time_zone};
use super::menu::render;
use super::notifications::deliver;
use super::windows::{apply_autostart, open_external, open_main, spawn_main};
use super::{badge as taskbar, popup};
use crate::connectors::host;

const TRAY_ID: &str = "main";

static LAST_BADGE: Mutex<Option<TrayBadge>> = Mutex::new(None);

/// Windows opens the popup on a click. The other platforms show a native menu.
pub fn install(app: &AppHandle) -> tauri::Result<()> {
    let (menu, tooltip, badge) = current(app);
    let mut tray = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(&tooltip)
        .icon(badge_image(badge)?);
    tray = if cfg!(windows) {
        tray.show_menu_on_left_click(false)
            .on_tray_icon_event(|tray, event| popup::on_tray_event(tray.app_handle(), &event))
    } else {
        tray.menu(&render(app, &menu)?)
            .show_menu_on_left_click(true)
            .on_menu_event(|app, event| {
                if let Some(action) = MenuAction::parse(event.id.as_ref()) {
                    handle(app, action);
                }
            })
    };
    tray.build(app)?;
    remember_badge(badge);
    taskbar::update(app, badge, &tooltip);
    Ok(())
}

pub fn refresh(app: &AppHandle) -> tauri::Result<()> {
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return Ok(());
    };
    let (menu, tooltip, badge) = current(app);
    if !cfg!(windows) {
        tray.set_menu(Some(render(app, &menu)?))?;
    }
    tray.set_tooltip(Some(&tooltip))?;
    if badge_changed(badge) {
        tray.set_icon(Some(badge_image(badge)?))?;
        remember_badge(badge);
    }
    taskbar::update(app, badge, &tooltip);
    deliver(app);
    Ok(())
}

/// The rows, hover text and badge of this moment.
pub fn menu_data(core: &BridgeCore) -> Result<TrayMenu, Error> {
    let locale = locale(core);
    core.tray_menu(&PresentQuery {
        platform: platform(),
        locale: &locale,
        now_unix: now_unix(),
        time_zone: time_zone(),
        update_version: None,
    })
}

fn current(app: &AppHandle) -> (Vec<bridge_core::MenuItem>, String, TrayBadge) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return (Vec::new(), fallback_hover(app), TrayBadge::None);
    };
    match menu_data(&core) {
        Ok(menu) => (menu.items, menu.tooltip, menu.badge),
        Err(error) => {
            log::error!("tray menu: {}", error.code());
            (Vec::new(), fallback_hover(app), TrayBadge::None)
        }
    }
}

fn fallback_hover(app: &AppHandle) -> String {
    app.try_state::<Arc<BridgeCore>>().map_or_else(
        || "Bondery Bridge".to_owned(),
        |core| hover_text(&locale(core.inner()), TrayBadge::None),
    )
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

/// One row of the tray menu, the popup or a page.
pub fn handle(app: &AppHandle, action: MenuAction) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    match action.guarded(core.is_signed_in()) {
        MenuAction::Open => open_app(app, &core),
        MenuAction::SignIn => spawn_main(app, MainView::Welcome),
        // These two show the disclosure first.
        MenuAction::ConnectLinkedIn | MenuAction::ReconnectLinkedIn => {
            spawn_main(app, MainView::Connect);
        }
        MenuAction::SignInLinkedIn | MenuAction::CheckInLinkedIn => sign_in_linkedin(app),
        MenuAction::SyncNow => {
            let handle = app.clone();
            tauri::async_runtime::spawn(async move {
                // The menu is closed by now, so a failure opens the page that shows the state.
                if crate::sync::sync_now(&handle).await.is_err() {
                    spawn_main(&handle, MainView::Sync);
                }
            });
        }
        MenuAction::Pause | MenuAction::Resume => {
            let paused = matches!(action, MenuAction::Pause);
            if let Err(error) = core.set_paused(paused) {
                log::error!("pause: {}", error.code());
            }
        }
        MenuAction::OpenBondery => open_home(core.inner()),
        MenuAction::Settings => spawn_main(app, MainView::General),
        MenuAction::UpdateNow | MenuAction::RestartToUpdate => open_download(app, &core),
        MenuAction::Quit => app.exit(0),
    }
}

pub fn open_download(app: &AppHandle, core: &BridgeCore) {
    match core.download_url() {
        Ok(url) => open_external(app, &url),
        Err(error) => log::error!("download page: {}", error.code()),
    }
}

/// The tray header: Sync when signed in, else Welcome.
fn open_app(app: &AppHandle, core: &BridgeCore) {
    let signed_out = core
        .status()
        .map_or(true, |status| status.status_code() == "signed_out");
    spawn_main(
        app,
        if signed_out {
            MainView::Welcome
        } else {
            MainView::Sync
        },
    );
}

/// Open the `LinkedIn` window at once, with the waiting view behind it.
fn sign_in_linkedin(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        open_main(
            &app,
            bridge_core::ViewTarget {
                view: MainView::Connect,
                linkedin_connected_notice: false,
            },
        )
        .await;
        if host::start_connect(&app).await.is_err() {
            log::error!("start linkedin sign-in failed");
        }
    });
}

fn open_home(core: &BridgeCore) {
    if let Err(error) = core.open_stored_url("/app/home") {
        log::error!("open Bondery: {}", error.code());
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
