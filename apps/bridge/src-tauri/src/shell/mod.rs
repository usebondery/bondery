mod badge;
mod clock;
mod guard;
mod install;
mod launch;
mod menu;
mod notifications;
mod popup;
mod release;
mod signal;
mod tray;
mod view;
mod windows;

use std::sync::atomic::{AtomicBool, Ordering};

pub use clock::{locale, now_unix, time_zone};
pub use install::{autostart_allowed, current_install_location};
pub use launch::{is_autostart, keeps_running, AUTOSTART_ARG};
pub use notifications::{offer_attention_test, register, send_attention_test};
pub use popup::{hide as hide_popup, layout as layout_popup, view as popup_view};
pub use signal::start as watch_changes;
pub use tray::{handle as run_action, install, menu_data, open_download, sync_autostart};
pub use view::{
    MainView as PageView, PrimaryAction, SyncedPeople, ThemeChoice, TrayBadge, TrayPopupView,
    UiPreferences, ViewTarget, WindowAction,
};
pub use windows::{
    apply_autostart, apply_theme, build_window, control_main, current_view, hide_main, mark_shown,
    navigate, on_window_event, open_external, open_launch_view, open_main, open_path, spawn_launch,
    SpecBuilder, WindowSpec,
};

static CONTINUED_WITHOUT_MOVE: AtomicBool = AtomicBool::new(false);

/// Record that the user chose to continue from a bundle that is not in Applications.
pub fn continue_without_move() {
    CONTINUED_WITHOUT_MOVE.store(true, Ordering::SeqCst);
}

/// True when the Move to Applications step should still block Welcome.
#[must_use]
pub fn show_move_step() -> bool {
    current_install_location() == bridge_core::InstallLocation::NeedsMove
        && !CONTINUED_WITHOUT_MOVE.load(Ordering::SeqCst)
}

/// True when Settings should keep the Applications notice.
#[must_use]
pub fn needs_move() -> bool {
    current_install_location() == bridge_core::InstallLocation::NeedsMove
}
