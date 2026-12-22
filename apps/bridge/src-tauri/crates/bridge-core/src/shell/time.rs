use crate::i18n::translate;

const DAY_SECONDS: i64 = 86_400;

/// `HH:MM` on the local clock. The offset is seconds east of UTC.
#[must_use]
pub fn format_clock(unix: i64, offset_seconds: i32) -> String {
    let day_seconds = unix
        .saturating_add(i64::from(offset_seconds))
        .rem_euclid(DAY_SECONDS);
    let hour = day_seconds / 3_600;
    let minute = (day_seconds % 3_600) / 60;
    format!("{hour:02}:{minute:02}")
}

/// Absolute local time. The same local day uses the "today" catalog phrase.
#[must_use]
pub fn format_when(unix: i64, now: i64, offset_seconds: i32, locale: &str) -> String {
    let clock = format_clock(unix, offset_seconds);
    if civil_date(unix, offset_seconds) == civil_date(now, offset_seconds) {
        return translate(locale, "Tray.WhenToday", &[("time", &clock)]);
    }
    let (year, month, day) = civil_date(unix, offset_seconds);
    let date = format!("{year:04}-{month:02}-{day:02}");
    translate(
        locale,
        "Tray.WhenDate",
        &[("date", &date), ("time", &clock)],
    )
}

#[must_use]
pub fn local_day(unix: i64, offset_seconds: i32) -> String {
    let (year, month, day) = civil_date(unix, offset_seconds);
    format!("{year:04}-{month:02}-{day:02}")
}

#[must_use]
pub fn weekday_label(unix: i64, offset_seconds: i32, locale: &str) -> String {
    const KEYS: [&str; 7] = [
        "Weekday.Mon",
        "Weekday.Tue",
        "Weekday.Wed",
        "Weekday.Thu",
        "Weekday.Fri",
        "Weekday.Sat",
        "Weekday.Sun",
    ];
    let days = unix
        .saturating_add(i64::from(offset_seconds))
        .div_euclid(DAY_SECONDS);
    let index = usize::try_from((days + 3).rem_euclid(7)).unwrap_or(0);
    translate(locale, KEYS[index], &[])
}

/// Civil year, month, and day for a Unix time. 1970-01-01 is day zero.
fn civil_date(unix: i64, offset_seconds: i32) -> (i32, u32, u32) {
    let days = unix
        .saturating_add(i64::from(offset_seconds))
        .div_euclid(DAY_SECONDS);
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let year = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if month <= 2 { year + 1 } else { year };
    (
        i32::try_from(year).unwrap_or(1970),
        u32::try_from(month).unwrap_or(1),
        u32::try_from(day).unwrap_or(1),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clock_and_calendar_use_the_offset() {
        assert_eq!(format_clock(1_700_000_000, 0), "22:13");
        assert_eq!(civil_date(1_700_000_000, 0), (2023, 11, 14));
        assert_eq!(weekday_label(1_700_000_000, 0, "en"), "Tuesday");
        assert_eq!(format_clock(1_797_258_600, 0), "14:30");
        assert_eq!(
            format_when(1_797_214_440, 1_797_258_600, 0, "en"),
            "today at 02:14"
        );
        assert_eq!(local_day(1_797_258_600, 0), "2026-12-14");
        assert_eq!(format_clock(1_797_258_600, 3_600), "15:30");
    }
}
