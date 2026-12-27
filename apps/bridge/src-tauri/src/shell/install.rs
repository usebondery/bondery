//! macOS install location. Debug builds skip the check so `tauri dev` is not blocked.

use bridge_core::InstallLocation;

/// Current install location for this process.
#[cfg(not(target_os = "macos"))]
#[must_use]
pub const fn current_install_location() -> InstallLocation {
    InstallLocation::Applications
}

/// Current install location for this process.
#[cfg(target_os = "macos")]
#[must_use]
pub fn current_install_location() -> InstallLocation {
    if cfg!(debug_assertions) {
        InstallLocation::Applications
    } else {
        release_install_location()
    }
}

/// True when launch at login may record the current bundle path.
#[cfg(not(target_os = "macos"))]
#[must_use]
pub const fn autostart_allowed() -> bool {
    current_install_location().allows_autostart()
}

/// True when launch at login may record the current bundle path.
#[cfg(target_os = "macos")]
#[must_use]
pub fn autostart_allowed() -> bool {
    current_install_location().allows_autostart()
}

#[cfg(target_os = "macos")]
fn release_install_location() -> InstallLocation {
    let Some(bundle) = bundle_path() else {
        return InstallLocation::NeedsMove;
    };
    let home = std::env::var("HOME").unwrap_or_default();
    bridge_core::install_location(&bundle, &home)
}

/// `.app` bundle is three parents up from the executable.
#[cfg(target_os = "macos")]
fn bundle_path() -> Option<String> {
    let exe = std::env::current_exe().ok()?;
    let bundle = exe.parent()?.parent()?.parent()?;
    Some(bundle.to_string_lossy().into_owned())
}
