//! Wall-clock daily slot, jitter, and the 12-hour catch-up window.

use jiff::civil::{Date, DateTime};
use jiff::tz::TimeZone;
use jiff::Timestamp;

pub const TICK_SECONDS: i64 = 300;
pub const CATCH_UP_SECONDS: i64 = 12 * 3_600;
pub const JITTER_MAX_MINUTES: u32 = 25;
pub const RESUME_MAX_AGE_SECONDS: i64 = 6 * 3_600;
pub const DEFAULT_SYNC_HOUR: u8 = 2;

/// Jitter in `0..=25` minutes. The same seed always yields the same value.
#[must_use]
pub fn jitter_minutes(seed: u64) -> u32 {
    u32::try_from(seed % u64::from(JITTER_MAX_MINUTES + 1)).unwrap_or(0)
}

/// Next daily slot at `hour` plus `jitter_minutes` in `tz`.
///
/// A slot that does not exist on a spring-forward day moves forward with jiff's compatible rule.
#[must_use]
pub fn next_daily_run_at(hour: u8, jitter_minutes: u32, now: i64, tz: &TimeZone) -> i64 {
    let Some(today) = slot_on(civil_date(now, tz), hour, jitter_minutes, tz) else {
        return now.saturating_add(TICK_SECONDS);
    };
    if now < today {
        return today;
    }
    let tomorrow = civil_date(now, tz)
        .tomorrow()
        .unwrap_or_else(|_| civil_date(now, tz));
    slot_on(tomorrow, hour, jitter_minutes, tz).unwrap_or(today)
}

/// Most recent slot that is at or before `now`.
#[must_use]
pub fn last_passed_slot(hour: u8, jitter_minutes: u32, now: i64, tz: &TimeZone) -> i64 {
    let Some(today) = slot_on(civil_date(now, tz), hour, jitter_minutes, tz) else {
        return now;
    };
    if now >= today {
        return today;
    }
    let yesterday = civil_date(now, tz)
        .yesterday()
        .unwrap_or_else(|_| civil_date(now, tz));
    slot_on(yesterday, hour, jitter_minutes, tz).unwrap_or(today)
}

/// True when the last passed slot is inside the 12-hour window and no success covers it.
#[must_use]
pub fn should_catch_up(last_success: Option<i64>, passed_slot: i64, now: i64) -> bool {
    if now < passed_slot {
        return false;
    }
    if now.saturating_sub(passed_slot) > CATCH_UP_SECONDS {
        return false;
    }
    last_success.is_none_or(|at| at < passed_slot)
}

/// True when a scheduled or catch-up run should start.
#[must_use]
pub fn should_start_scheduled(
    last_success: Option<i64>,
    hour: u8,
    jitter_minutes: u32,
    now: i64,
    tz: &TimeZone,
) -> bool {
    let passed = last_passed_slot(hour, jitter_minutes, now, tz);
    should_catch_up(last_success, passed, now)
}

/// "Sync now" is allowed only when the heartbeat window has passed and sync is not paused.
#[must_use]
pub const fn sync_now_allowed(next_allowed_at: Option<i64>, now: i64, paused: bool) -> bool {
    if paused {
        return false;
    }
    match next_allowed_at {
        None => true,
        Some(at) => now >= at,
    }
}

/// An unfinished run younger than 6 hours resumes. An older one is discarded.
#[must_use]
pub const fn should_resume(started_at: i64, now: i64) -> bool {
    now.saturating_sub(started_at) <= RESUME_MAX_AGE_SECONDS && now >= started_at
}

fn civil_date(now: i64, tz: &TimeZone) -> Date {
    Timestamp::from_second(now).map_or_else(
        |_| Date::constant(1970, 1, 1),
        |stamp| stamp.to_zoned_datetime(tz.clone()).date(),
    )
}

fn slot_on(date: Date, hour: u8, jitter_minutes: u32, tz: &TimeZone) -> Option<i64> {
    let hour = i8::try_from(hour.min(23)).ok()?;
    let minute = i8::try_from(jitter_minutes.min(JITTER_MAX_MINUTES)).ok()?;
    let civil = DateTime::constant(date.year(), date.month(), date.day(), hour, minute, 0, 0);
    civil
        .to_zoned_datetime(tz.clone())
        .ok()
        .map(|zoned| zoned.timestamp().as_second())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn utc() -> TimeZone {
        TimeZone::UTC
    }

    fn unix(text: &str) -> i64 {
        text.parse::<Timestamp>().expect("timestamp").as_second()
    }

    #[test]
    fn next_daily_run_is_today_before_the_slot_and_tomorrow_after() {
        let tz = utc();
        let before = unix("2026-12-14T01:00:00Z");
        let after = unix("2026-12-14T03:00:00Z");
        assert_eq!(
            next_daily_run_at(2, 0, before, &tz),
            unix("2026-12-14T02:00:00Z")
        );
        assert_eq!(
            next_daily_run_at(2, 0, after, &tz),
            unix("2026-12-15T02:00:00Z")
        );
        assert_eq!(
            next_daily_run_at(2, 10, before, &tz),
            unix("2026-12-14T02:10:00Z")
        );
    }

    #[test]
    fn catch_up_covers_twelve_hours_after_the_slot() {
        let slot = unix("2026-12-14T02:00:00Z");
        assert!(should_catch_up(None, slot, slot));
        assert!(should_catch_up(
            Some(slot - 10),
            slot,
            slot + CATCH_UP_SECONDS
        ));
        assert!(!should_catch_up(
            Some(slot - 10),
            slot,
            slot + CATCH_UP_SECONDS + 1
        ));
        assert!(!should_catch_up(Some(slot), slot, slot + 60));
        assert!(!should_catch_up(None, slot, slot - 1));
    }

    #[test]
    fn spring_forward_keeps_a_slot_that_the_clock_skips() {
        let tz = TimeZone::get("America/New_York").expect("zone");
        let before = unix("2026-03-08T06:00:00Z");
        let slot = next_daily_run_at(2, 0, before, &tz);
        let zoned = Timestamp::from_second(slot)
            .expect("slot")
            .to_zoned_datetime(tz);
        assert_eq!(zoned.date().to_string(), "2026-03-08");
        assert!(zoned.hour() >= 2);
        assert!(slot > before);
    }

    #[test]
    fn fall_back_picks_one_local_hour() {
        let tz = TimeZone::get("America/New_York").expect("zone");
        let before = unix("2026-11-01T04:00:00Z");
        let slot = next_daily_run_at(1, 0, before, &tz);
        let zoned = Timestamp::from_second(slot)
            .expect("slot")
            .to_zoned_datetime(tz);
        assert_eq!(zoned.hour(), 1);
        assert_eq!(zoned.date().to_string(), "2026-11-01");
    }

    #[test]
    fn jitter_stays_inside_the_window() {
        assert_eq!(jitter_minutes(0), 0);
        assert_eq!(jitter_minutes(25), 25);
        assert_eq!(jitter_minutes(26), 0);
        assert!(jitter_minutes(99) <= JITTER_MAX_MINUTES);
    }

    #[test]
    fn sync_now_follows_the_heartbeat_and_pause() {
        assert!(sync_now_allowed(None, 10, false));
        assert!(sync_now_allowed(Some(10), 10, false));
        assert!(!sync_now_allowed(Some(11), 10, false));
        assert!(!sync_now_allowed(None, 10, true));
    }

    #[test]
    fn resume_window_is_six_hours() {
        assert!(should_resume(100, 100));
        assert!(should_resume(100, 100 + RESUME_MAX_AGE_SECONDS));
        assert!(!should_resume(100, 100 + RESUME_MAX_AGE_SECONDS + 1));
    }
}
