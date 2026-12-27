//! Notification frequency limits from the UX table S3.
//!
//! The shell shows a planned notice, then commits it. Limits live in this module so a test can
//! run them without a display.

use serde::{Deserialize, Serialize};

use crate::i18n::translate;

const SIGN_IN_GAP_SECONDS: i64 = 3 * 86_400;
const SIGN_IN_MAX: usize = 2;
const THROTTLE_NOTIFY_STREAK: i64 = 3;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NoticeKind {
    LinkedInSignIn,
    CheckIn,
    SignedOut,
    Restricted,
    Throttled,
    UpdateRequired,
    Watchdog,
    PeopleAdded,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NoticeTarget {
    Connect,
    Welcome,
    Settings,
    People,
    Update,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PlannedNotice {
    pub kind: NoticeKind,
    pub title: String,
    pub body: String,
    pub target: NoticeTarget,
}

/// Sends already made for the active episode. People-added days stay across episodes.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
#[expect(
    clippy::struct_excessive_bools,
    reason = "NoticeLedger stores one sent-flag per notice kind from the UX table"
)]
pub struct NoticeLedger {
    pub linkedin_sign_in: Vec<i64>,
    pub check_in: bool,
    pub signed_out: bool,
    pub restricted: bool,
    pub throttled: bool,
    pub update_required: bool,
    pub watchdog: bool,
    pub people_added_days: Vec<String>,
    pub attention_test_sent: bool,
}

pub struct NoticeInput<'a> {
    pub status: &'a str,
    pub previously_signed_in: bool,
    pub throttle_streak: i64,
    pub attention_opt_in: bool,
    pub people_opt_in: bool,
    pub added_count: u32,
    pub names: &'a [&'a str],
    pub host: &'a str,
    pub weekday: &'a str,
    pub now: i64,
    pub local_day: &'a str,
    pub locale: &'a str,
    pub ledger: &'a NoticeLedger,
}

/// True when the attention switch moved from off to on.
#[must_use]
pub const fn attention_switch_turned_on(was_enabled: bool, enabled: bool) -> bool {
    enabled && !was_enabled
}

/// True when the Done screen should send the test notification once.
#[must_use]
pub const fn attention_test_on_done(attention_on: bool, already_sent: bool) -> bool {
    attention_on && !already_sent
}

/// Drop episode flags that no longer match the projected status.
///
/// People-added days stay, because that limit is one send per local day.
pub fn reconcile(ledger: &mut NoticeLedger, status: &str) {
    if status != "auth_required" {
        ledger.linkedin_sign_in.clear();
    }
    if status != "check_in" {
        ledger.check_in = false;
    }
    if status != "signed_out" {
        ledger.signed_out = false;
    }
    if status != "restricted" {
        ledger.restricted = false;
    }
    if status != "throttled" {
        ledger.throttled = false;
    }
    if status != "update_required" {
        ledger.update_required = false;
    }
    if status != "stale" {
        ledger.watchdog = false;
    }
}

#[must_use]
pub fn plan_notice(input: &NoticeInput<'_>) -> Option<PlannedNotice> {
    let kind = kind_for(input)?;
    if kind != NoticeKind::PeopleAdded && !input.attention_opt_in {
        return None;
    }
    if !allowed(kind, input) {
        return None;
    }
    Some(render(kind, input))
}

pub fn commit_notice(ledger: &mut NoticeLedger, kind: NoticeKind, now: i64, local_day: &str) {
    match kind {
        NoticeKind::LinkedInSignIn => ledger.linkedin_sign_in.push(now),
        NoticeKind::CheckIn => ledger.check_in = true,
        NoticeKind::SignedOut => ledger.signed_out = true,
        NoticeKind::Restricted => ledger.restricted = true,
        NoticeKind::Throttled => ledger.throttled = true,
        NoticeKind::UpdateRequired => ledger.update_required = true,
        NoticeKind::Watchdog => ledger.watchdog = true,
        NoticeKind::PeopleAdded => {
            if !ledger.people_added_days.iter().any(|day| day == local_day) {
                ledger.people_added_days.push(local_day.to_owned());
            }
        }
    }
}

fn kind_for(input: &NoticeInput<'_>) -> Option<NoticeKind> {
    match input.status {
        "auth_required" => Some(NoticeKind::LinkedInSignIn),
        "check_in" => Some(NoticeKind::CheckIn),
        "signed_out" if input.previously_signed_in => Some(NoticeKind::SignedOut),
        "restricted" => Some(NoticeKind::Restricted),
        "throttled" if input.throttle_streak >= THROTTLE_NOTIFY_STREAK => {
            Some(NoticeKind::Throttled)
        }
        "update_required" => Some(NoticeKind::UpdateRequired),
        "stale" => Some(NoticeKind::Watchdog),
        "ok" if input.people_opt_in && input.added_count >= 1 => Some(NoticeKind::PeopleAdded),
        _ => None,
    }
}

fn allowed(kind: NoticeKind, input: &NoticeInput<'_>) -> bool {
    let ledger = input.ledger;
    match kind {
        NoticeKind::LinkedInSignIn => sign_in_allowed(&ledger.linkedin_sign_in, input.now),
        NoticeKind::CheckIn => !ledger.check_in,
        NoticeKind::SignedOut => !ledger.signed_out,
        NoticeKind::Restricted => !ledger.restricted,
        NoticeKind::Throttled => !ledger.throttled,
        NoticeKind::UpdateRequired => !ledger.update_required,
        NoticeKind::Watchdog => !ledger.watchdog,
        NoticeKind::PeopleAdded => !ledger
            .people_added_days
            .iter()
            .any(|day| day == input.local_day),
    }
}

const fn sign_in_allowed(sent: &[i64], now: i64) -> bool {
    if sent.len() >= SIGN_IN_MAX {
        return false;
    }
    match sent.last() {
        None => true,
        Some(at) => now.saturating_sub(*at) >= SIGN_IN_GAP_SECONDS,
    }
}

fn render(kind: NoticeKind, input: &NoticeInput<'_>) -> PlannedNotice {
    let locale = input.locale;
    let (title_key, body_key, target) = match kind {
        NoticeKind::LinkedInSignIn => (
            "Notice.LinkedInSignIn.Title",
            "Notice.LinkedInSignIn.Body",
            NoticeTarget::Connect,
        ),
        NoticeKind::CheckIn => (
            "Notice.CheckIn.Title",
            "Notice.CheckIn.Body",
            NoticeTarget::Connect,
        ),
        NoticeKind::SignedOut => (
            "Notice.SignedOut.Title",
            "Notice.SignedOut.Body",
            NoticeTarget::Welcome,
        ),
        NoticeKind::Restricted => (
            "Notice.Restricted.Title",
            "Notice.Restricted.Body",
            NoticeTarget::Settings,
        ),
        NoticeKind::Throttled => (
            "Notice.Throttled.Title",
            "Notice.Throttled.Body",
            NoticeTarget::Settings,
        ),
        NoticeKind::UpdateRequired => (
            "Notice.UpdateRequired.Title",
            "Notice.UpdateRequired.Body",
            NoticeTarget::Update,
        ),
        NoticeKind::Watchdog => (
            "Notice.Watchdog.Title",
            "Notice.Watchdog.Body",
            NoticeTarget::Settings,
        ),
        NoticeKind::PeopleAdded => (
            "Notice.PeopleAdded.Title",
            "Notice.PeopleAdded.BodyCount",
            NoticeTarget::People,
        ),
    };
    let count = input.added_count.to_string();
    let vars = [
        ("host", input.host),
        ("weekday", input.weekday),
        ("count", count.as_str()),
    ];
    let body = if kind == NoticeKind::PeopleAdded {
        people_body(input)
    } else {
        translate(locale, body_key, &vars)
    };
    PlannedNotice {
        kind,
        title: translate(locale, title_key, &vars),
        body,
        target,
    }
}

fn people_body(input: &NoticeInput<'_>) -> String {
    let locale = input.locale;
    match input.names {
        [name] => translate(locale, "Notice.PeopleAdded.BodyOne", &[("name", name)]),
        [first, second] => translate(
            locale,
            "Notice.PeopleAdded.BodyTwo",
            &[("first", first), ("second", second)],
        ),
        [first, second, rest @ ..] if !rest.is_empty() => {
            let count = rest.len().to_string();
            translate(
                locale,
                "Notice.PeopleAdded.BodyMore",
                &[
                    ("first", first),
                    ("second", second),
                    ("count", count.as_str()),
                ],
            )
        }
        _ => translate(locale, "Notice.PeopleAdded.BodyCount", &[]),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn input<'a>(status: &'a str, ledger: &'a NoticeLedger) -> NoticeInput<'a> {
        NoticeInput {
            status,
            previously_signed_in: true,
            throttle_streak: 3,
            attention_opt_in: true,
            people_opt_in: true,
            added_count: 3,
            names: &["Ada", "Grace", "Lin"],
            host: "bondery.example.com",
            weekday: "Monday",
            now: 1_000_000,
            local_day: "2026-12-14",
            locale: "en",
            ledger,
        }
    }

    fn commit(ledger: &mut NoticeLedger, kind: NoticeKind, now: i64, day: &str) {
        commit_notice(ledger, kind, now, day);
    }

    #[test]
    fn linkedin_sign_in_allows_two_sends_three_days_apart() {
        let mut ledger = NoticeLedger::default();
        let notice = plan_notice(&input("auth_required", &ledger)).expect("first");
        assert_eq!(notice.kind, NoticeKind::LinkedInSignIn);
        assert_eq!(notice.title, "Sign in to LinkedIn again");
        commit(&mut ledger, notice.kind, 1_000_000, "2026-12-14");
        assert!(plan_notice(&input("auth_required", &ledger)).is_none());

        let second_at = 1_000_000 + SIGN_IN_GAP_SECONDS;
        let second = {
            let mut later = input("auth_required", &ledger);
            later.now = second_at;
            plan_notice(&later).expect("second")
        };
        commit(&mut ledger, second.kind, second_at, "2026-12-14");
        let mut third = input("auth_required", &ledger);
        third.now = second_at + SIGN_IN_GAP_SECONDS;
        assert!(plan_notice(&third).is_none());
    }

    #[test]
    fn episode_notices_fire_once_until_the_status_clears() {
        let mut ledger = NoticeLedger::default();
        for status in ["check_in", "restricted", "update_required", "stale"] {
            let notice = plan_notice(&input(status, &ledger)).expect(status);
            commit(&mut ledger, notice.kind, 1_000_000, "2026-12-14");
            assert!(plan_notice(&input(status, &ledger)).is_none(), "{status}");
            reconcile(&mut ledger, "ok");
            assert!(
                plan_notice(&input(status, &ledger)).is_some(),
                "{status} after clear"
            );
            reconcile(&mut ledger, "ok");
        }
    }

    #[test]
    fn signed_out_notifies_once_only_after_a_previous_session() {
        let ledger = NoticeLedger::default();
        let mut fresh = input("signed_out", &ledger);
        fresh.previously_signed_in = false;
        assert!(plan_notice(&fresh).is_none());

        let notice = plan_notice(&input("signed_out", &ledger)).expect("signed out");
        assert_eq!(notice.target, NoticeTarget::Welcome);
        let mut ledger = ledger;
        commit(&mut ledger, notice.kind, 1_000_000, "2026-12-14");
        assert!(plan_notice(&input("signed_out", &ledger)).is_none());
    }

    #[test]
    fn throttled_waits_for_three_and_then_once_per_streak() {
        let ledger = NoticeLedger::default();
        let mut early = input("throttled", &ledger);
        early.throttle_streak = 2;
        assert!(plan_notice(&early).is_none());

        let notice = plan_notice(&input("throttled", &ledger)).expect("third");
        assert_eq!(notice.title, "LinkedIn is slowing things down");
        let mut ledger = ledger;
        commit(&mut ledger, notice.kind, 1_000_000, "2026-12-14");
        assert!(plan_notice(&input("throttled", &ledger)).is_none());

        reconcile(&mut ledger, "ok");
        assert!(plan_notice(&input("throttled", &ledger)).is_some());
    }

    #[test]
    fn people_added_is_opt_in_and_once_per_local_day() {
        let ledger = NoticeLedger::default();
        let mut off = input("ok", &ledger);
        off.people_opt_in = false;
        assert!(plan_notice(&off).is_none());

        let mut empty = input("ok", &ledger);
        empty.added_count = 0;
        assert!(plan_notice(&empty).is_none());

        let notice = plan_notice(&input("ok", &ledger)).expect("people");
        assert_eq!(notice.title, "3 new people in Bondery");
        assert_eq!(notice.body, "Ada, Grace and 1 more from LinkedIn.");
        assert_eq!(notice.target, NoticeTarget::People);
        let mut ledger = ledger;
        commit(&mut ledger, notice.kind, 1_000_000, "2026-12-14");
        assert!(plan_notice(&input("ok", &ledger)).is_none());

        let mut next_day = input("ok", &ledger);
        next_day.local_day = "2026-12-15";
        next_day.names = &["Ada"];
        let again = plan_notice(&next_day).expect("next day");
        assert_eq!(again.body, "Ada from LinkedIn.");
    }

    #[test]
    fn offline_and_a_short_throttle_do_not_notify() {
        let ledger = NoticeLedger::default();
        assert!(plan_notice(&input("offline", &ledger)).is_none());
        assert!(plan_notice(&input("server_unreachable", &ledger)).is_none());
        assert!(plan_notice(&input("watching", &ledger)).is_none());
    }

    #[test]
    fn attention_off_blocks_problem_notices_and_keeps_people_added() {
        let ledger = NoticeLedger::default();
        let mut off = input("auth_required", &ledger);
        off.attention_opt_in = false;
        assert!(plan_notice(&off).is_none());

        let mut people = input("ok", &ledger);
        people.attention_opt_in = false;
        assert!(plan_notice(&people).is_some());
    }

    #[test]
    fn attention_test_sends_once_per_switch_on_and_once_on_done() {
        assert!(!attention_switch_turned_on(true, true));
        assert!(!attention_switch_turned_on(true, false));
        assert!(!attention_switch_turned_on(false, false));
        assert!(attention_switch_turned_on(false, true));

        assert!(attention_test_on_done(true, false));
        assert!(!attention_test_on_done(true, true));
        assert!(!attention_test_on_done(false, false));
        assert!(!attention_test_on_done(false, true));
    }
}
