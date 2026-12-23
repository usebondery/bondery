mod clock;
mod install;
mod menu;
mod notifications;
mod tray;
mod windows;

use std::sync::atomic::{AtomicBool, Ordering};

pub use clock::{locale, now_unix, time_zone};
pub use install::{autostart_allowed, current_install_location};
pub use notifications::{offer_attention_test, register, send_attention_test};
pub use tray::{install, refresh, sync_autostart};
pub use windows::{apply_autostart, focus, focus_for_launch, open_external, open_path};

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
