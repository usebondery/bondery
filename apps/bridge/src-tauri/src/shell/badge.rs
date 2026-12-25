//! The status on the taskbar button and in the native window title.

use std::sync::{Mutex, PoisonError};

use bridge_core::TrayBadge;
use tauri::{AppHandle, Manager};

use super::windows::MAIN;

const PLAIN_TITLE: &str = "Bondery Bridge";

/// The last badge and hover text, for a window that is shown after the change.
static LAST: Mutex<Option<(TrayBadge, String)>> = Mutex::new(None);

/// Remember the status and paint it on the open windows.
pub fn update(app: &AppHandle, badge: TrayBadge, hover: &str) {
    *LAST.lock().unwrap_or_else(PoisonError::into_inner) = Some((badge, hover.to_owned()));
    apply(app);
}

/// Paint the remembered status. Windows drops an overlay that is set before the taskbar
/// button exists, so this also runs after each show and on each scale change.
pub fn apply(app: &AppHandle) {
    let Some((badge, hover)) = LAST.lock().unwrap_or_else(PoisonError::into_inner).clone() else {
        return;
    };
    if let Some(window) = app.get_webview_window(MAIN) {
        if let Err(error) = window.set_title(title(badge, &hover)) {
            log::error!("set window title: {error}");
        }
    }
    #[cfg(windows)]
    overlay::apply(app, badge);
}

fn title(badge: TrayBadge, hover: &str) -> &str {
    if badge == TrayBadge::None {
        PLAIN_TITLE
    } else {
        hover
    }
}

#[cfg(windows)]
mod overlay {
    use bridge_core::TrayBadge;
    use tauri::image::Image;
    use tauri::{AppHandle, Manager};

    use super::MAIN;
    use crate::connectors::host;

    macro_rules! overlay_pngs {
        ($stem:literal) => {
            [
                include_bytes!(concat!("../../icons/overlay/", $stem, "-16.png")).as_slice(),
                include_bytes!(concat!("../../icons/overlay/", $stem, "-24.png")).as_slice(),
                include_bytes!(concat!("../../icons/overlay/", $stem, "-32.png")).as_slice(),
            ]
        };
    }

    pub fn apply(app: &AppHandle, badge: TrayBadge) {
        for label in [MAIN, host::LABEL] {
            let Some(window) = app.get_webview_window(label) else {
                continue;
            };
            let scale = window.scale_factor().unwrap_or(1.0);
            let result = png(badge, scale)
                .map(Image::from_bytes)
                .transpose()
                .and_then(|icon| window.set_overlay_icon(icon));
            if let Err(error) = result {
                log::error!("set taskbar badge: {error}");
            }
        }
    }

    /// The image for this scale, or `None` to clear the overlay.
    fn png(badge: TrayBadge, scale: f64) -> Option<&'static [u8]> {
        let images = match badge {
            TrayBadge::None => return None,
            TrayBadge::Syncing => overlay_pngs!("syncing"),
            TrayBadge::Paused => overlay_pngs!("paused"),
            TrayBadge::Waiting => overlay_pngs!("waiting"),
            TrayBadge::Attention => overlay_pngs!("attention"),
            TrayBadge::Stopped => overlay_pngs!("stopped"),
            TrayBadge::SignedOut => overlay_pngs!("signed_out"),
        };
        Some(images[size_index(scale)])
    }

    /// 16 px up to 100%, 24 px up to 150%, else 32 px.
    fn size_index(scale: f64) -> usize {
        if scale <= 1.0 {
            0
        } else if scale <= 1.5 {
            1
        } else {
            2
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn the_overlay_size_follows_the_scale() {
            assert_eq!([1.0, 1.25, 1.5, 1.75, 2.0].map(size_index), [0, 1, 1, 2, 2]);
            assert!(png(TrayBadge::None, 1.0).is_none());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_title_names_the_status_only_when_there_is_one() {
        assert_eq!(title(TrayBadge::None, "Bondery Bridge: OK"), PLAIN_TITLE);
        assert_eq!(
            title(TrayBadge::Paused, "Bondery Bridge: Paused"),
            "Bondery Bridge: Paused"
        );
    }
}
