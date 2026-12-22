#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DesktopPlatform {
    Macos,
    Windows,
}

impl DesktopPlatform {
    #[must_use]
    pub const fn as_wire(self) -> &'static str {
        match self {
            Self::Macos => "macos",
            Self::Windows => "windows",
        }
    }
}

#[must_use]
pub fn current_platform() -> Option<DesktopPlatform> {
    match std::env::consts::OS {
        "macos" => Some(DesktopPlatform::Macos),
        "windows" => Some(DesktopPlatform::Windows),
        _ => None,
    }
}

#[must_use]
pub fn computer_name() -> String {
    let raw = hostname::get()
        .ok()
        .map(|value| value.to_string_lossy().trim().to_owned())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "This computer".to_owned());
    raw.chars().take(80).collect()
}
