use jiff::tz::TimeZone;
use jiff::Timestamp;

use crate::i18n::translate;

/// `HH:MM` for this instant in `tz`.
#[must_use]
pub fn format_clock(unix: i64, tz: &TimeZone) -> String {
    zoned(unix, tz).map_or_else(
        || "00:00".to_owned(),
        |zoned| format!("{:02}:{:02}", zoned.hour(), zoned.minute()),
    )
}

/// Absolute local time. The same local day uses the "today" catalog phrase.
#[must_use]
pub fn format_when(unix: i64, now: i64, tz: &TimeZone, locale: &str) -> String {
    let clock = format_clock(unix, tz);
    if local_day(unix, tz) == local_day(now, tz) {
        return translate(locale, "Tray.WhenToday", &[("time", &clock)]);
    }
    let date = local_day(unix, tz);
    translate(
        locale,
        "Tray.WhenDate",
        &[("date", &date), ("time", &clock)],
    )
}

#[must_use]
pub fn local_day(unix: i64, tz: &TimeZone) -> String {
    zoned(unix, tz).map_or_else(
        || "1970-01-01".to_owned(),
        |zoned| {
            format!(
                "{:04}-{:02}-{:02}",
                zoned.year(),
                zoned.month(),
                zoned.day()
            )
        },
    )
}

#[must_use]
pub fn weekday_label(unix: i64, tz: &TimeZone, locale: &str) -> String {
    const KEYS: [&str; 7] = [
        "Weekday.Mon",
        "Weekday.Tue",
        "Weekday.Wed",
        "Weekday.Thu",
        "Weekday.Fri",
        "Weekday.Sat",
        "Weekday.Sun",
    ];
    let index = zoned(unix, tz).map_or(0, |zoned| {
        usize::try_from(zoned.weekday().to_monday_zero_offset()).unwrap_or(0)
    });
    translate(locale, KEYS[index.min(6)], &[])
}

fn zoned(unix: i64, tz: &TimeZone) -> Option<jiff::ZonedDateTime> {
    Timestamp::from_second(unix)
        .ok()
        .map(|stamp| stamp.to_zoned_datetime(tz.clone()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn utc() -> TimeZone {
        TimeZone::UTC
    }

    #[test]
    fn clock_and_calendar_use_the_zone() {
        let tz = utc();
        assert_eq!(format_clock(1_700_000_000, &tz), "22:13");
        assert_eq!(local_day(1_700_000_000, &tz), "2023-11-14");
        assert_eq!(weekday_label(1_700_000_000, &tz, "en"), "Tuesday");
        assert_eq!(format_clock(1_797_258_600, &tz), "14:30");
        assert_eq!(
            format_when(1_797_214_440, 1_797_258_600, &tz, "en"),
            "today at 02:14"
        );
        assert_eq!(local_day(1_797_258_600, &tz), "2026-12-14");
        let prague = TimeZone::get("Europe/Prague").expect("zone");
        assert_eq!(format_clock(1_797_258_600, &prague), "15:30");
    }

    #[test]
    fn an_instant_on_the_other_side_of_dst_keeps_its_own_hour() {
        let tz = TimeZone::get("America/New_York").expect("zone");
        // 2026-03-08 spring-forward: 01:30 EST, then 03:30 EDT. The offset now is not the offset then.
        let before = Timestamp::from_second(1_772_951_400).expect("before");
        let after = Timestamp::from_second(1_772_955_000).expect("after");
        assert_eq!(
            before.to_zoned_datetime(tz.clone()).datetime().to_string(),
            "2026-03-08T01:30:00"
        );
        assert_eq!(
            after.to_zoned_datetime(tz.clone()).datetime().to_string(),
            "2026-03-08T03:30:00"
        );
        assert_eq!(format_clock(before.as_second(), &tz), "01:30");
        assert_eq!(format_clock(after.as_second(), &tz), "03:30");
        let now_offset = after.to_zoned_datetime(tz).offset().seconds();
        let wrong_hour = before
            .as_second()
            .saturating_add(i64::from(now_offset))
            .rem_euclid(86_400)
            / 3_600;
        assert_ne!(
            wrong_hour, 1,
            "current offset must not format a past DST hour"
        );
    }
}
