//! Where the tray popup opens, and when a click on the tray icon shows or hides it.
//!
//! Pure rules, so the shell only reads the screen and paints the result.

/// A click this soon after the popup lost focus counts as a click on the open popup.
/// Windows takes the focus away before it reports the click that closes the popup.
const BLUR_REOPEN_MS: i64 = 250;

/// A rectangle in physical pixels. The origin can be negative on a second monitor.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PxRect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

/// Inputs for [`popup_origin`], all in the physical pixels of the icon's monitor.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PopupPlacement {
    pub icon: PxRect,
    pub work_area: PxRect,
    pub width: i32,
    pub height: i32,
    pub gap: i32,
    pub margin: i32,
}

/// Top-left corner of the popup.
///
/// The popup is centred on the icon and opens above it, or above the work area bottom when
/// that is higher. Without room above, which is the case for a taskbar at the top, it opens
/// below the icon.
#[must_use]
pub fn popup_origin(placement: &PopupPlacement) -> (i32, i32) {
    let PopupPlacement {
        icon,
        work_area,
        width,
        height,
        gap,
        margin,
    } = *placement;
    let centred = icon
        .x
        .saturating_add(icon.width / 2)
        .saturating_sub(width / 2);
    let rightmost = work_area
        .x
        .saturating_add(work_area.width)
        .saturating_sub(margin)
        .saturating_sub(width);
    let x = centred
        .min(rightmost)
        .max(work_area.x.saturating_add(margin));

    let work_bottom = work_area.y.saturating_add(work_area.height);
    let above = icon
        .y
        .min(work_bottom)
        .saturating_sub(gap)
        .saturating_sub(height);
    if above >= work_area.y.saturating_add(margin) {
        return (x, above);
    }
    let below = icon
        .y
        .saturating_add(icon.height)
        .max(work_area.y)
        .saturating_add(gap);
    let lowest = work_bottom.saturating_sub(margin).saturating_sub(height);
    (x, below.min(lowest).max(work_area.y))
}

/// What a finished click does to the popup.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PopupStep {
    Show,
    Hide,
    Stay,
}

/// Turns tray icon events into show and hide.
///
/// The decision is made on press, so a long press cannot reopen a popup that the press closed.
#[derive(Debug, Default)]
pub struct PopupToggle {
    /// Set between press and release: whether the popup was open at the press.
    pressed_open: Option<bool>,
    blurred_at: Option<i64>,
}

impl PopupToggle {
    /// A button went down on the tray icon, or the icon was double-clicked.
    pub fn press(&mut self, visible: bool, now_ms: i64) {
        let was_open = self.take_was_open(visible, now_ms);
        self.pressed_open = Some(was_open);
    }

    /// A button came up on the tray icon. The keyboard sends this with no press before it.
    pub fn release(&mut self, visible: bool, now_ms: i64) -> PopupStep {
        let was_open = self
            .pressed_open
            .take()
            .unwrap_or_else(|| self.take_was_open(visible, now_ms));
        match (was_open, visible) {
            (true, true) => PopupStep::Hide,
            (false, false) => PopupStep::Show,
            _ => PopupStep::Stay,
        }
    }

    /// The popup lost focus.
    pub const fn blurred(&mut self, now_ms: i64) {
        self.blurred_at = Some(now_ms);
    }

    /// A blur is used once, so the click after the closing click opens the popup again.
    fn take_was_open(&mut self, visible: bool, now_ms: i64) -> bool {
        let just_blurred = self
            .blurred_at
            .take()
            .is_some_and(|at| now_ms.saturating_sub(at) <= BLUR_REOPEN_MS);
        visible || just_blurred
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn rect(x: i32, y: i32, width: i32, height: i32) -> PxRect {
        PxRect {
            x,
            y,
            width,
            height,
        }
    }

    /// A 320 by 240 popup with the 8 px gap and 12 px margin of a 100% screen.
    fn origin(icon: PxRect, work_area: PxRect) -> (i32, i32) {
        popup_origin(&PopupPlacement {
            icon,
            work_area,
            width: 320,
            height: 240,
            gap: 8,
            margin: 12,
        })
    }

    const FULL_HD: PxRect = rect(0, 0, 1920, 1040);

    #[test]
    fn taskbar_at_the_bottom_centres_above_the_work_area() {
        assert_eq!(
            origin(rect(1500, 1048, 24, 24), FULL_HD),
            (1352, 1040 - 8 - 240)
        );
    }

    #[test]
    fn a_popup_near_the_edge_keeps_the_margin() {
        assert_eq!(
            origin(rect(1890, 1048, 24, 24), FULL_HD),
            (1920 - 12 - 320, 792)
        );
    }

    #[test]
    fn taskbar_at_the_top_opens_below() {
        let work = rect(0, 40, 1920, 1040);
        assert_eq!(origin(rect(1500, 8, 24, 24), work), (1352, 48));
    }

    #[test]
    fn taskbar_at_the_left_stays_inside_the_work_area() {
        let work = rect(48, 0, 1872, 1080);
        assert_eq!(
            origin(rect(12, 1000, 24, 24), work),
            (48 + 12, 1000 - 8 - 240)
        );
    }

    #[test]
    fn taskbar_at_the_right_stays_inside_the_work_area() {
        let work = rect(0, 0, 1872, 1080);
        assert_eq!(
            origin(rect(1884, 1000, 24, 24), work),
            (1872 - 12 - 320, 752)
        );
    }

    #[test]
    fn an_icon_in_the_overflow_flyout_is_not_covered() {
        assert_eq!(
            origin(rect(1600, 900, 24, 24), FULL_HD),
            (1452, 900 - 8 - 240)
        );
    }

    #[test]
    fn a_second_monitor_left_of_the_main_one_has_negative_x() {
        let work = rect(-1920, 0, 1920, 1040);
        assert_eq!(origin(rect(-420, 1048, 24, 24), work), (-568, 792));
        assert_eq!(origin(rect(-1915, 1048, 24, 24), work), (-1908, 792));
    }

    #[test]
    fn a_scaled_screen_uses_the_scaled_sizes() {
        let placement = PopupPlacement {
            icon: rect(2400, 1572, 36, 36),
            work_area: rect(0, 0, 2880, 1560),
            width: 480,
            height: 360,
            gap: 12,
            margin: 18,
        };
        assert_eq!(popup_origin(&placement), (2178, 1560 - 12 - 360));
    }

    /// One click: down and up. Returns the step of the release.
    fn click(toggle: &mut PopupToggle, visible: bool, at: i64) -> PopupStep {
        toggle.press(visible, at);
        toggle.release(visible, at + 50)
    }

    #[test]
    fn a_click_opens_and_a_second_click_closes() {
        let mut toggle = PopupToggle::default();
        assert_eq!(click(&mut toggle, false, 0), PopupStep::Show);
        assert_eq!(click(&mut toggle, true, 1_000), PopupStep::Hide);
    }

    #[test]
    fn a_click_that_blurred_the_popup_does_not_reopen_it() {
        let mut toggle = PopupToggle::default();
        toggle.blurred(1_000);
        assert_eq!(click(&mut toggle, false, 1_100), PopupStep::Stay);
        assert_eq!(click(&mut toggle, false, 1_200), PopupStep::Show);
    }

    #[test]
    fn a_long_press_keeps_the_decision_of_the_press() {
        let mut toggle = PopupToggle::default();
        toggle.press(true, 0);
        toggle.blurred(10);
        assert_eq!(toggle.release(false, 2_000), PopupStep::Stay);

        toggle.blurred(5_000);
        toggle.press(false, 5_010);
        assert_eq!(toggle.release(false, 8_000), PopupStep::Stay);
    }

    #[test]
    fn a_double_click_opens_and_then_closes() {
        let mut toggle = PopupToggle::default();
        assert_eq!(click(&mut toggle, false, 0), PopupStep::Show);
        toggle.press(true, 120);
        assert_eq!(toggle.release(true, 170), PopupStep::Hide);
    }

    #[test]
    fn a_keyboard_release_needs_no_press() {
        let mut toggle = PopupToggle::default();
        assert_eq!(toggle.release(false, 0), PopupStep::Show);
        assert_eq!(toggle.release(true, 1_000), PopupStep::Hide);
        toggle.blurred(2_000);
        assert_eq!(toggle.release(false, 2_100), PopupStep::Stay);
    }

    #[test]
    fn a_click_300_ms_after_a_blur_opens_the_popup() {
        let mut toggle = PopupToggle::default();
        toggle.blurred(1_000);
        assert_eq!(click(&mut toggle, false, 1_300), PopupStep::Show);
    }
}
