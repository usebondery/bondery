//! Where the macOS app bundle lives.
//!
//! Launch at login and a later updater need a stable path. A bundle under
//! `/Applications` or the user's Applications folder is in the right place.
//! Anything else, including a disk image or App Translocation, needs a move.

/// Result of the install-location check.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum InstallLocation {
    /// The bundle is under `/Applications` or `<home>/Applications`.
    Applications,
    /// The bundle is somewhere else, so the user should move it.
    NeedsMove,
}

impl InstallLocation {
    /// Wire value for the UI snapshot.
    #[must_use]
    pub const fn as_wire(self) -> &'static str {
        match self {
            Self::Applications => "applications",
            Self::NeedsMove => "needs_move",
        }
    }

    /// True when launch at login may record this path.
    #[must_use]
    pub const fn allows_autostart(self) -> bool {
        matches!(self, Self::Applications)
    }
}

/// Classify a bundle path against the system and user Applications folders.
///
/// A nested folder under Applications still counts as Applications. A path that
/// contains `/AppTranslocation/` always needs a move.
#[must_use]
pub fn install_location(bundle_path: &str, home: &str) -> InstallLocation {
    let path = normalize_path(bundle_path);
    if path.contains("/AppTranslocation/") {
        return InstallLocation::NeedsMove;
    }
    if is_under_applications(&path, "/Applications") {
        return InstallLocation::Applications;
    }
    let home = normalize_path(home);
    if !home.is_empty() {
        let user_apps = format!("{home}/Applications");
        if is_under_applications(&path, &user_apps) {
            return InstallLocation::Applications;
        }
    }
    InstallLocation::NeedsMove
}

fn normalize_path(path: &str) -> String {
    let trimmed = path.trim().trim_end_matches('/');
    trimmed.to_owned()
}

fn is_under_applications(path: &str, applications: &str) -> bool {
    path == applications || path.starts_with(&format!("{applications}/"))
}

#[cfg(test)]
mod tests {
    use super::*;

    const HOME: &str = "/Users/ada";

    #[test]
    fn applications_folders_count_as_installed() {
        assert_eq!(
            install_location("/Applications/Bondery Bridge.app", HOME),
            InstallLocation::Applications
        );
        assert_eq!(
            install_location("/Users/ada/Applications/Bondery Bridge.app", HOME),
            InstallLocation::Applications
        );
        assert_eq!(
            install_location("/Applications/Utilities/Bondery Bridge.app", HOME),
            InstallLocation::Applications
        );
    }

    #[test]
    fn disk_image_translocation_downloads_and_desktop_need_a_move() {
        assert_eq!(
            install_location("/Volumes/Bondery Bridge/Bondery Bridge.app", HOME),
            InstallLocation::NeedsMove
        );
        assert_eq!(
            install_location(
                "/private/var/folders/xx/yy/T/AppTranslocation/ABC/d/Bondery Bridge.app",
                HOME
            ),
            InstallLocation::NeedsMove
        );
        assert_eq!(
            install_location("/Users/ada/Downloads/Bondery Bridge.app", HOME),
            InstallLocation::NeedsMove
        );
        assert_eq!(
            install_location("/Users/ada/Desktop/Bondery Bridge.app", HOME),
            InstallLocation::NeedsMove
        );
    }

    #[test]
    fn translocation_under_applications_still_needs_a_move() {
        assert_eq!(
            install_location(
                "/Applications/AppTranslocation/ABC/Bondery Bridge.app",
                HOME
            ),
            InstallLocation::NeedsMove
        );
    }
}
