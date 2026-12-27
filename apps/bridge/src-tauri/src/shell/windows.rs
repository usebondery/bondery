//! Window creation and the main window.
//!
//! `WebviewWindowBuilder::build` deadlocks on Windows from a sync command or an event
//! handler. Every function here that can build a window is `async`. Sync callers use the
//! `spawn_*` functions.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use bridge_core::{allowed_view, BridgeCore, MainView, UiTheme, ViewTarget as CoreTarget};
use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::window::Color;
use tauri::{
    AppHandle, Emitter, Manager, Runtime, Theme, UserAttentionType, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, Window, WindowEvent,
};

use super::guard::{is_app_page, OFFLINE_ARGS};
use super::release::HiddenSince;
use super::view::{ViewTarget, WindowAction};
use super::{badge, notifications, popup};
use crate::connectors::host;
use crate::connectors::inbox::{self, ConnectorEvent};

pub const MAIN: &str = "main";
const MAIN_EVENT: &str = "main-view";

/// A page that never finishes loading is shown after this, so no window stays invisible.
const PAINT_WAIT: Duration = Duration::from_secs(3);
/// The body colour of the Mantine theme, painted before the page is.
const LIGHT_BODY: Color = Color(255, 255, 255, 255);
const DARK_BODY: Color = Color(36, 36, 36, 255);

/// Whether the current main window has been shown once.
static PAINTED: AtomicBool = AtomicBool::new(false);
/// The main window and the tray popup, as the release tick sees them.
static HIDDEN: Mutex<[(&str, HiddenSince); 2]> = Mutex::new([
    (MAIN, HiddenSince::new()),
    (popup::LABEL, HiddenSince::new()),
]);

/// Makes "does it exist, else build it" one step.
static CREATION: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

/// The view the main window was last asked to show. A new webview reads it.
static TARGET: Mutex<Option<CoreTarget>> = Mutex::new(None);

pub type SpecBuilder<'a, R> = WebviewWindowBuilder<'a, R, AppHandle<R>>;

type Configure<R> = Box<dyn for<'a> FnOnce(SpecBuilder<'a, R>) -> SpecBuilder<'a, R> + Send>;

/// What [`build_window`] needs to create a window that does not exist yet.
pub struct WindowSpec<R: Runtime> {
    label: &'static str,
    url: WebviewUrl,
    configure: Configure<R>,
}

impl<R: Runtime> WindowSpec<R> {
    pub fn new<F>(label: &'static str, url: WebviewUrl, configure: F) -> Self
    where
        F: for<'a> FnOnce(SpecBuilder<'a, R>) -> SpecBuilder<'a, R> + Send + 'static,
    {
        Self {
            label,
            url,
            configure: Box::new(configure),
        }
    }
}

/// Return the window with this label, and build it first when there is none.
///
/// Every window stays on the pages of the app and opens no other window. A spec that calls
/// `on_navigation` or `on_new_window` replaces that rule for its own window. A window with the
/// bundled pages also has no network. Another page needs its own data directory, because all
/// windows of one directory share their browser arguments.
pub async fn build_window<R: Runtime>(
    app: &AppHandle<R>,
    spec: WindowSpec<R>,
) -> tauri::Result<WebviewWindow<R>> {
    let _creation = CREATION.lock().await;
    if let Some(window) = app.get_webview_window(spec.label) {
        return Ok(window);
    }
    let bundled = matches!(spec.url, WebviewUrl::App(_));
    #[expect(
        clippy::disallowed_methods,
        reason = "the one place that creates a window: async, so off the main thread"
    )]
    let mut builder = WebviewWindowBuilder::new(app, spec.label, spec.url);
    let dev_url = tauri::is_dev()
        .then(|| app.config().build.dev_url.clone())
        .flatten();
    if bundled && dev_url.is_none() {
        builder = builder.additional_browser_args(OFFLINE_ARGS);
    }
    let builder = builder
        .on_navigation(move |url| is_app_page(url, dev_url.as_ref()))
        .on_new_window(|_url, _features| NewWindowResponse::Deny);
    (spec.configure)(builder).build()
}

/// Show `target` in the main window and bring the window to the front.
pub async fn open_main(app: &AppHandle, target: CoreTarget) {
    let target = ViewTarget::from(store_allowed(app, target));
    match build_window(app, main_spec(app)).await {
        Ok(window) => {
            // A new webview misses this event and reads the stored target instead.
            if let Err(error) = app.emit_to(MAIN, MAIN_EVENT, target) {
                log::error!("main view event: {error}");
            }
            paint_background(&window);
            // A new window is shown when its page has loaded.
            if PAINTED.load(Ordering::SeqCst) {
                present(&window);
            }
        }
        // Build errors can name the profile folder, so they are not logged.
        Err(_) => log::error!("open main window failed"),
    }
}

/// [`open_main`] for sync callers.
pub fn spawn_main(app: &AppHandle, view: MainView) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        open_main(&app, plain(view)).await;
    });
}

/// Open the view that a user launch would open now.
pub async fn open_launch_view(app: &AppHandle) {
    let Some(view) = launch_view(app) else {
        return;
    };
    open_main(app, plain(view)).await;
}

/// The user started the app: keep a visible window as it is, else open the launch view.
pub async fn open_for_launch(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        if window.is_visible().unwrap_or(false) {
            present(&window);
            return;
        }
    }
    open_launch_view(app).await;
}

/// [`open_for_launch`] for sync callers.
pub fn spawn_launch(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        open_for_launch(&app).await;
    });
}

/// The view a new main webview must show.
pub fn current_view(app: &AppHandle) -> ViewTarget {
    let stored = *TARGET.lock().unwrap_or_else(PoisonError::into_inner);
    let asked = stored.unwrap_or_else(|| plain(launch_view(app).unwrap_or(MainView::Welcome)));
    ViewTarget::from(allowed(app, asked))
}

/// A move the page asks for. It gets the view it may show.
pub fn navigate(app: &AppHandle, view: MainView) -> ViewTarget {
    ViewTarget::from(store_allowed(app, plain(view)))
}

/// The account went away. The window, shown or not, goes back to the sign-in.
pub fn leave_app_views(app: &AppHandle) {
    let target = plain(MainView::Welcome);
    store_target(target);
    if let Err(error) = app.emit_to(MAIN, MAIN_EVENT, ViewTarget::from(target)) {
        log::error!("main view event: {error}");
    }
}

fn allowed(app: &AppHandle, asked: CoreTarget) -> CoreTarget {
    let signed_in = app
        .try_state::<Arc<BridgeCore>>()
        .is_some_and(|core| core.is_signed_in());
    let view = allowed_view(asked.view, signed_in);
    if view == asked.view {
        asked
    } else {
        plain(view)
    }
}

fn store_allowed(app: &AppHandle, asked: CoreTarget) -> CoreTarget {
    let target = allowed(app, asked);
    store_target(target);
    target
}

pub fn hide_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN) {
        if let Err(error) = window.hide() {
            log::error!("hide main window: {error}");
        }
    }
}

/// The user closed the main window. The first time, say that the app is still running.
fn close_main(app: &AppHandle) {
    hide_main(app);
    if !cfg!(windows) {
        return;
    }
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    match core.take_tray_hint() {
        Ok(true) => notifications::send_still_running(app),
        Ok(false) => {}
        Err(error) => log::error!("tray hint: {}", error.code()),
    }
}

/// A button of the custom title bar.
pub fn control_main(app: &AppHandle, action: WindowAction) {
    let Some(window) = app.get_webview_window(MAIN) else {
        return;
    };
    let result = match action {
        WindowAction::Minimize => window.minimize(),
        WindowAction::ToggleMaximize => window.is_maximized().and_then(|maximized| {
            if maximized {
                window.unmaximize()
            } else {
                window.maximize()
            }
        }),
        WindowAction::Close => {
            close_main(app);
            Ok(())
        }
    };
    if let Err(error) = result {
        log::error!("title bar button: {error}");
    }
}

/// Closing the main window hides it. Closing the `LinkedIn` window ends the attempt.
pub fn on_window_event(window: &Window, event: &WindowEvent) {
    let app = window.app_handle();
    match (window.label(), event) {
        (MAIN, WindowEvent::CloseRequested { api, .. }) => {
            api.prevent_close();
            close_main(app);
        }
        (popup::LABEL, WindowEvent::CloseRequested { api, .. }) => {
            api.prevent_close();
            popup::hide(app);
        }
        (popup::LABEL, WindowEvent::Focused(false)) => popup::on_blur(app),
        (host::LABEL, WindowEvent::CloseRequested { .. }) => {
            inbox::post(app, ConnectorEvent::Closed);
        }
        (
            MAIN | host::LABEL,
            WindowEvent::Focused(true) | WindowEvent::ScaleFactorChanged { .. },
        ) => badge::apply(app),
        (MAIN | popup::LABEL, WindowEvent::ThemeChanged(_)) => repaint_background(app),
        _ => {}
    }
}

/// Apply the chosen theme to the windows, their pages and every later window.
pub fn apply_theme(app: &AppHandle) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    let theme = core.ui_theme().unwrap_or_else(|error| {
        log::warn!("read theme: {}", error.code());
        UiTheme::Auto
    });
    app.set_theme(match theme {
        UiTheme::Auto => None,
        UiTheme::Light => Some(Theme::Light),
        UiTheme::Dark => Some(Theme::Dark),
    });
    repaint_background(app);
}

fn repaint_background(app: &AppHandle) {
    for label in [MAIN, popup::LABEL] {
        if let Some(window) = app.get_webview_window(label) {
            paint_background(&window);
        }
    }
}

/// Paint the theme colour behind the page, so a new window does not flash white.
pub fn paint_background(window: &WebviewWindow) {
    let color = if window.theme().is_ok_and(|theme| theme == Theme::Dark) {
        DARK_BODY
    } else {
        LIGHT_BODY
    };
    if let Err(error) = window.set_background_color(Some(color)) {
        log::error!("set window background: {error}");
    }
}

/// A window is on screen again: the release wait starts over, and the badge is repainted.
pub fn mark_shown(app: &AppHandle, label: &str) {
    for (name, hidden) in HIDDEN
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .iter_mut()
    {
        if *name == label {
            hidden.shown();
        }
    }
    badge::apply(app);
}

/// Close the webviews that stayed hidden. The `LinkedIn` window is never touched: a run
/// uses it hidden.
pub async fn release_idle_windows(app: &AppHandle) {
    let _creation = CREATION.lock().await;
    let now = Instant::now();
    let mut idle = Vec::new();
    for (label, hidden) in HIDDEN
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .iter_mut()
    {
        let Some(window) = app.get_webview_window(label) else {
            hidden.shown();
            continue;
        };
        // A minimised window still counts as visible.
        if hidden.observe(!window.is_visible().unwrap_or(true), now) {
            hidden.shown();
            idle.push(window);
        }
    }
    for window in idle {
        if let Err(error) = window.destroy() {
            log::error!("release hidden window: {error}");
        }
    }
}

fn main_spec(app: &AppHandle) -> WindowSpec<tauri::Wry> {
    let app = app.clone();
    WindowSpec::new(
        MAIN,
        WebviewUrl::App("index.html".into()),
        move |builder: SpecBuilder<'_, tauri::Wry>| {
            // This runs only for a new window.
            PAINTED.store(false, Ordering::SeqCst);
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(PAINT_WAIT).await;
                if let Some(window) = app.get_webview_window(MAIN) {
                    reveal_main(&window);
                }
            });
            let builder = builder
                .title("Bondery Bridge")
                .inner_size(880.0, 640.0)
                .min_inner_size(640.0, 480.0)
                .resizable(true)
                .center()
                .visible(false)
                .focused(false)
                .on_page_load(|window, payload| {
                    if payload.event() == PageLoadEvent::Finished {
                        reveal_main(&window);
                    }
                });
            title_bar(builder)
        },
    )
}

/// The page draws the title bar.
#[cfg(windows)]
fn title_bar(builder: SpecBuilder<'_, tauri::Wry>) -> SpecBuilder<'_, tauri::Wry> {
    builder.decorations(false).shadow(true)
}

#[cfg(target_os = "macos")]
fn title_bar(builder: SpecBuilder<'_, tauri::Wry>) -> SpecBuilder<'_, tauri::Wry> {
    builder
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true)
        // Centres the 12 px buttons in the 40 px bar.
        .traffic_light_position(tauri::LogicalPosition::new(14.0, 14.0))
}

#[cfg(not(any(windows, target_os = "macos")))]
const fn title_bar(builder: SpecBuilder<'_, tauri::Wry>) -> SpecBuilder<'_, tauri::Wry> {
    builder
}

/// Show a new main window once.
fn reveal_main(window: &WebviewWindow) {
    if PAINTED.swap(true, Ordering::SeqCst) {
        return;
    }
    present(window);
    // "Sign in again" opens `LinkedIn` while this page loads. It stays in front.
    if let Some(linkedin) = window.app_handle().get_webview_window(host::LABEL) {
        if linkedin.is_visible().unwrap_or(false) {
            if let Err(error) = linkedin.set_focus() {
                log::error!("focus linkedin window: {error}");
            }
        }
    }
}

fn present(window: &WebviewWindow) {
    if let Err(error) = window.unminimize() {
        log::error!("unminimize main window: {error}");
    }
    if let Err(error) = window.show() {
        log::error!("show main window: {error}");
    }
    mark_shown(window.app_handle(), MAIN);
    if let Err(error) = window.set_focus() {
        log::error!("focus main window: {error}");
    }
    // Windows can refuse focus to a background process, for example behind the browser.
    if !window.is_focused().unwrap_or(false) {
        if let Err(error) = window.request_user_attention(Some(UserAttentionType::Informational)) {
            log::error!("request attention: {error}");
        }
    }
}

const fn plain(view: MainView) -> CoreTarget {
    CoreTarget {
        view,
        linkedin_connected_notice: false,
    }
}

fn store_target(target: CoreTarget) {
    *TARGET.lock().unwrap_or_else(PoisonError::into_inner) = Some(target);
}

fn launch_view(app: &AppHandle) -> Option<MainView> {
    let core = app.try_state::<Arc<BridgeCore>>()?;
    match core.launch_view(super::show_move_step()) {
        Ok(view) => Some(view),
        Err(error) => {
            log::error!("launch view: {}", error.code());
            None
        }
    }
}

pub fn open_path(app: &AppHandle, path: &str) {
    use tauri_plugin_opener::OpenerExt;
    // Opener errors repeat the target, so they are not logged.
    if app.opener().open_path(path, None::<&str>).is_err() {
        log::error!("open path failed");
    }
}

pub fn open_external(app: &AppHandle, url: &str) {
    use tauri_plugin_opener::OpenerExt;
    if app.opener().open_url(url, None::<&str>).is_err() {
        log::error!("open url failed");
    }
}

pub fn apply_autostart(app: &AppHandle, enabled: bool) {
    use tauri_plugin_autostart::ManagerExt;
    let manager = app.autolaunch();
    let enabled = enabled && super::autostart_allowed();
    let result = if enabled {
        manager.enable()
    } else {
        manager.disable()
    };
    if result.is_err() {
        log::error!("change autostart failed");
    }
}
