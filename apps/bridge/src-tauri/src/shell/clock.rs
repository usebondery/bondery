use std::time::{SystemTime, UNIX_EPOCH};

use bridge_core::{normalize_locale, BridgeCore};

pub fn now_unix() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| i64::try_from(duration.as_secs()).unwrap_or(i64::MAX))
        .unwrap_or(0)
}

pub fn utc_offset_seconds() -> i32 {
    let now = now_unix();
    #[cfg(unix)]
    {
        unix_offset(now)
    }
    #[cfg(windows)]
    {
        let _ = now;
        windows_offset()
    }
    #[cfg(not(any(unix, windows)))]
    {
        let _ = now;
        0
    }
}

pub fn locale(core: &BridgeCore) -> String {
    if let Ok(Some(stored)) = core.stored_locale() {
        return normalize_locale(&stored).to_owned();
    }
    sys_locale::get_locale()
        .map(|tag| normalize_locale(&tag).to_owned())
        .unwrap_or_else(|| "en".to_owned())
}

#[cfg(unix)]
fn unix_offset(now: i64) -> i32 {
    // SAFETY: `localtime_r` writes the broken-down time into `tm`. The timer pointer is the
    // address of a live local. A null result means the conversion failed.
    unsafe {
        let timer = libc::time_t::try_from(now).unwrap_or(0);
        let mut tm = std::mem::zeroed::<libc::tm>();
        if libc::localtime_r(&timer, &mut tm).is_null() {
            return 0;
        }
        i32::try_from(tm.tm_gmtoff).unwrap_or(0)
    }
}

#[cfg(windows)]
fn windows_offset() -> i32 {
    #[repr(C)]
    struct SystemTime {
        year: u16,
        month: u16,
        day_of_week: u16,
        day: u16,
        hour: u16,
        minute: u16,
        second: u16,
        milliseconds: u16,
    }
    #[repr(C)]
    struct TimeZoneInformation {
        bias: i32,
        standard_name: [u16; 32],
        standard_date: SystemTime,
        standard_bias: i32,
        daylight_name: [u16; 32],
        daylight_date: SystemTime,
        daylight_bias: i32,
    }
    extern "system" {
        fn GetTimeZoneInformation(info: *mut TimeZoneInformation) -> u32;
    }
    // SAFETY: the struct matches the Win32 TIME_ZONE_INFORMATION layout. The pointer is a live local.
    unsafe {
        let mut info = std::mem::zeroed::<TimeZoneInformation>();
        let kind = GetTimeZoneInformation(&mut info);
        let extra = match kind {
            1 => info.standard_bias,
            2 => info.daylight_bias,
            _ => 0,
        };
        -(info.bias + extra) * 60
    }
}
