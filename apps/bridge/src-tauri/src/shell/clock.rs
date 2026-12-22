use std::time::{SystemTime, UNIX_EPOCH};

use bridge_core::{normalize_locale, BridgeCore};

#[must_use]
pub fn now_unix() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| {
            i64::try_from(duration.as_secs()).unwrap_or(i64::MAX)
        })
}

#[must_use]
pub fn utc_offset_seconds() -> i32 {
    jiff::ZonedDateTime::now().offset().seconds()
}

pub fn locale(core: &BridgeCore) -> String {
    if let Ok(Some(stored)) = core.stored_locale() {
        return normalize_locale(&stored).to_owned();
    }
    sys_locale::get_locale()
        .map_or_else(|| "en".to_owned(), |tag| normalize_locale(&tag).to_owned())
}
