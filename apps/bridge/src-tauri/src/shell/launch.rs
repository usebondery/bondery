//! How the process was started, and when it may end.

/// The autostart entry passes this argument. Such a launch opens no window.
pub const AUTOSTART_ARG: &str = "--autostart";

pub fn is_autostart<I>(args: I) -> bool
where
    I: IntoIterator,
    I::Item: AsRef<str>,
{
    args.into_iter().any(|arg| arg.as_ref() == AUTOSTART_ARG)
}

/// An exit request without a code comes from closing the last window. The app lives in the
/// tray, so it stays. `AppHandle::exit` sends a code and ends the process.
pub const fn keeps_running(exit_code: Option<i32>) -> bool {
    exit_code.is_none()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn closing_the_last_window_does_not_end_the_process() {
        assert!(keeps_running(None));
        assert!(!keeps_running(Some(0)));
    }

    #[test]
    fn only_the_autostart_argument_marks_an_autostart_launch() {
        assert!(is_autostart(["bondery-bridge.exe", AUTOSTART_ARG]));
        assert!(!is_autostart(["bondery-bridge.exe"]));
        assert!(!is_autostart(["bondery-bridge.exe", "--autostart-later"]));
    }
}
