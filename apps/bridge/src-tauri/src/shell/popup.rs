//! The tray popup (Windows). `bridge-core` decides where it goes and what a click does;
//! this module owns the window.

use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use bridge_core::{
    now_ms, popup_origin, BridgeCore, MenuItem, PopupPlacement, PopupStep, PopupToggle, PxRect,
    TrayMenu,
};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconEvent};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, Rect, WebviewUrl, WebviewWindow};

use super::view::{TrayPopupView, TrayRow};
use super::windows::{build_window, mark_shown, paint_background, WindowSpec};

pub const LABEL: &str = "tray";

// Sizes in CSS px.
const WIDTH: f64 = 320.0;
const GAP: f64 = 8.0;
const MARGIN: f64 = 12.0;
const MIN_HEIGHT: f64 = 56.0;
const MAX_HEIGHT: f64 = 640.0;
const FALLBACK_HEIGHT: f64 = 240.0;
/// A page that reports no height by then is shown anyway.
const LAYOUT_WAIT: Duration = Duration::from_secs(1);

#[derive(Default)]
struct Popup {
    toggle: PopupToggle,
    icon: Option<Rect>,
    /// The last height the page reported, kept when the window is released.
    height: Option<f64>,
    /// A show waits for the first height.
    pending: bool,
}

static STATE: LazyLock<Mutex<Popup>> = LazyLock::new(Mutex::default);

fn state() -> MutexGuard<'static, Popup> {
    STATE.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Left and right click both toggle. Enter on the focused icon arrives as a right click.
pub fn on_tray_event(app: &AppHandle, event: &TrayIconEvent) {
    match event {
        // The pointer is over the icon: create the window before the click.
        TrayIconEvent::Enter { .. } => {
            let app = app.clone();
            tauri::async_runtime::spawn(async move {
                ensure(&app).await;
            });
        }
        TrayIconEvent::Click {
            button: MouseButton::Left | MouseButton::Right,
            button_state,
            rect,
            ..
        } => {
            let visible = is_visible(app);
            let step = {
                let mut popup = state();
                popup.icon = Some(*rect);
                match button_state {
                    MouseButtonState::Down => {
                        popup.toggle.press(visible, now_ms());
                        PopupStep::Stay
                    }
                    MouseButtonState::Up => popup.toggle.release(visible, now_ms()),
                }
            };
            match step {
                PopupStep::Show => {
                    let app = app.clone();
                    tauri::async_runtime::spawn(async move {
                        show(&app).await;
                    });
                }
                PopupStep::Hide => hide(app),
                PopupStep::Stay => {}
            }
        }
        // Windows sends this in place of the second press.
        TrayIconEvent::DoubleClick {
            button: MouseButton::Left | MouseButton::Right,
            ..
        } => {
            let visible = is_visible(app);
            state().toggle.press(visible, now_ms());
        }
        _ => {}
    }
}

pub fn hide(app: &AppHandle) {
    state().pending = false;
    if let Some(window) = app.get_webview_window(LABEL) {
        if let Err(error) = window.hide() {
            log::error!("hide tray popup: {error}");
        }
    }
}

/// The popup lost focus. A blur that our own hide caused does not count.
pub fn on_blur(app: &AppHandle) {
    if is_visible(app) {
        state().toggle.blurred(now_ms());
        hide(app);
    }
}

/// The page measured its content, in CSS px.
pub fn layout(app: &AppHandle, height: f64) {
    if !height.is_finite() {
        return;
    }
    let height = height.clamp(MIN_HEIGHT, MAX_HEIGHT);
    let pending = {
        let mut popup = state();
        popup.height = Some(height);
        std::mem::take(&mut popup.pending)
    };
    let Some(window) = app.get_webview_window(LABEL) else {
        return;
    };
    place(&window, height);
    if pending {
        reveal(app, &window);
    }
}

pub fn view(menu: TrayMenu) -> TrayPopupView {
    let mut title = String::new();
    let mut line = None;
    let mut rows = Vec::new();
    for item in menu.items {
        match item {
            MenuItem::Header {
                title: header,
                line: detail,
            } => {
                title = header;
                line = detail;
            }
            MenuItem::Separator => rows.push(TrayRow::Separator),
            MenuItem::Entry {
                action,
                label,
                enabled,
                primary,
                ..
            } => rows.push(TrayRow::Action {
                id: action.map_or_else(String::new, |action| action.id().to_owned()),
                label,
                enabled,
                primary,
            }),
        }
    }
    TrayPopupView {
        badge: menu.badge.into(),
        label: menu.tooltip,
        title,
        line,
        rows,
    }
}

async fn show(app: &AppHandle) {
    if app.try_state::<Arc<BridgeCore>>().is_none() {
        return;
    }
    let Some(window) = ensure(app).await else {
        return;
    };
    let height = {
        let mut popup = state();
        popup.pending = popup.height.is_none();
        popup.height
    };
    if let Some(height) = height {
        place(&window, height);
        reveal(app, &window);
        return;
    }
    tokio::time::sleep(LAYOUT_WAIT).await;
    let still_pending = std::mem::take(&mut state().pending);
    if still_pending {
        place(&window, FALLBACK_HEIGHT);
        reveal(app, &window);
    }
}

async fn ensure(app: &AppHandle) -> Option<WebviewWindow> {
    let built = build_window(app, spec()).await;
    // Build errors can name the profile folder, so they are not logged.
    if built.is_err() {
        log::error!("open tray popup failed");
    }
    built.ok()
}

fn spec() -> WindowSpec<tauri::Wry> {
    WindowSpec::new(LABEL, WebviewUrl::App("index.html".into()), |builder| {
        builder
            .title("Bondery Bridge")
            .inner_size(WIDTH, FALLBACK_HEIGHT)
            .decorations(false)
            .shadow(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .maximizable(false)
            .minimizable(false)
            .visible(false)
            .focused(false)
    })
}

fn reveal(app: &AppHandle, window: &WebviewWindow) {
    paint_background(window);
    mark_shown(app, LABEL);
    if let Err(error) = window.show() {
        log::error!("show tray popup: {error}");
    }
    if let Err(error) = window.set_focus() {
        log::error!("focus tray popup: {error}");
    }
}

fn is_visible(app: &AppHandle) -> bool {
    app.get_webview_window(LABEL)
        .is_some_and(|window| window.is_visible().unwrap_or(false))
}

/// Put the popup next to the tray icon, at the scale of the icon's monitor.
fn place(window: &WebviewWindow, height: f64) {
    let Some(icon) = state().icon else {
        return;
    };
    // The tray reports physical pixels, so the scale passed here changes nothing.
    let position = icon.position.to_physical::<i32>(1.0);
    let size = icon.size.to_physical::<i32>(1.0);
    let centre_x = f64::from(position.x) + f64::from(size.width) / 2.0;
    let centre_y = f64::from(position.y) + f64::from(size.height) / 2.0;
    // Windows parks the icons of a closed overflow flyout below the screen, so the point can
    // be on no monitor. The flyout itself is on the primary one.
    let found = window
        .monitor_from_point(centre_x, centre_y)
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());
    let Some(monitor) = found else {
        log::error!("no monitor for the tray popup");
        return;
    };
    let scale = monitor.scale_factor();
    let area = monitor.work_area();
    let width = device_px(WIDTH, scale);
    let height = device_px(height, scale);
    let (x, y) = popup_origin(&PopupPlacement {
        icon: PxRect {
            x: position.x,
            y: position.y,
            width: size.width,
            height: size.height,
        },
        work_area: PxRect {
            x: area.position.x,
            y: area.position.y,
            width: i32::try_from(area.size.width).unwrap_or(i32::MAX),
            height: i32::try_from(area.size.height).unwrap_or(i32::MAX),
        },
        width,
        height,
        gap: device_px(GAP, scale),
        margin: device_px(MARGIN, scale),
    });
    let size = PhysicalSize::new(width.unsigned_abs(), height.unsigned_abs());
    // A move to a monitor with another scale resizes the window, so size it after the
    // move and place it once more.
    let placed = window
        .set_position(PhysicalPosition::new(x, y))
        .and_then(|()| window.set_size(size))
        .and_then(|()| {
            let (left, top) = frame_offset(window)?;
            window.set_position(PhysicalPosition::new(x - left, y - top))
        });
    if let Err(error) = placed {
        log::error!("place tray popup: {error}");
    }
}

/// The distance from the window corner to its content. A window with a shadow keeps an
/// invisible resize frame, which would widen the gap to the taskbar.
fn frame_offset(window: &WebviewWindow) -> tauri::Result<(i32, i32)> {
    let outer = window.outer_position()?;
    let inner = window.inner_position()?;
    Ok((inner.x - outer.x, inner.y - outer.y))
}

#[expect(
    clippy::cast_possible_truncation,
    reason = "screen sizes are far inside the i32 range"
)]
fn device_px(css: f64, scale: f64) -> i32 {
    (css * scale).round() as i32
}
