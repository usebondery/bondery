use std::time::{SystemTime, UNIX_EPOCH};

use bridge_core::BridgeCore;

#[must_use]
pub fn now_unix() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| {
            i64::try_from(duration.as_secs()).unwrap_or(i64::MAX)
        })
}

#[must_use]
pub fn time_zone() -> jiff::tz::TimeZone {
    jiff::tz::TimeZone::system()
}

pub fn locale(core: &BridgeCore) -> String {
    core.ui_language(sys_locale::get_locale().as_deref())
}
