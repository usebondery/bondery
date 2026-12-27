//! The app runs all day, so a webview that stays hidden is closed to free its memory.

use std::time::{Duration, Instant};

pub const RELEASE_AFTER: Duration = Duration::from_mins(10);

/// Since when one window is hidden, as the minute tick sees it.
#[derive(Clone, Copy, Debug, Default)]
pub struct HiddenSince(Option<Instant>);

impl HiddenSince {
    pub const fn new() -> Self {
        Self(None)
    }

    pub const fn shown(&mut self) {
        self.0 = None;
    }

    /// Record what the tick saw. True when the window has been hidden long enough.
    pub fn observe(&mut self, hidden: bool, now: Instant) -> bool {
        if !hidden {
            self.shown();
            return false;
        }
        let since = *self.0.get_or_insert(now);
        now.duration_since(since) >= RELEASE_AFTER
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_window_is_released_after_ten_hidden_minutes() {
        let start = Instant::now();
        let mut hidden = HiddenSince::new();
        assert!(!hidden.observe(true, start));
        assert!(!hidden.observe(true, start + Duration::from_secs(599)));
        assert!(hidden.observe(true, start + RELEASE_AFTER));
    }

    #[test]
    fn showing_a_window_starts_the_wait_again() {
        let start = Instant::now();
        let mut hidden = HiddenSince::new();
        assert!(!hidden.observe(true, start));
        assert!(!hidden.observe(false, start + RELEASE_AFTER));
        assert!(!hidden.observe(true, start + RELEASE_AFTER * 2));
    }
}
