//! Tray menu as data. The popup and the native menu paint it. Tests read the labels with no
//! display.

use jiff::tz::TimeZone;

use crate::i18n::translate;
use crate::shell::badge::{hover_text, TrayBadge};
use crate::shell::time::{format_clock, format_when};
use crate::sync::state::StatusProjection;

const QUIT_ACCELERATOR: &str = "CmdOrCtrl+Q";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MenuPlatform {
    Macos,
    Windows,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MenuAction {
    /// The header row: Sync when signed in, else Welcome.
    Open,
    SignIn,
    ConnectLinkedIn,
    SignInLinkedIn,
    CheckInLinkedIn,
    ReconnectLinkedIn,
    SyncNow,
    Pause,
    Resume,
    OpenBondery,
    Settings,
    UpdateNow,
    RestartToUpdate,
    Quit,
}

impl MenuAction {
    /// What this action does for someone who is signed in or not. A row from a menu that
    /// is out of date only leads to the sign-in.
    #[must_use]
    pub const fn guarded(self, signed_in: bool) -> Self {
        match self {
            Self::Open | Self::SignIn | Self::UpdateNow | Self::RestartToUpdate | Self::Quit => {
                self
            }
            _ if signed_in => self,
            _ => Self::SignIn,
        }
    }

    #[must_use]
    pub const fn id(self) -> &'static str {
        match self {
            Self::Open => "open",
            Self::SignIn => "sign_in",
            Self::ConnectLinkedIn => "connect_linkedin",
            Self::SignInLinkedIn => "sign_in_linkedin",
            Self::CheckInLinkedIn => "check_in_linkedin",
            Self::ReconnectLinkedIn => "reconnect_linkedin",
            Self::SyncNow => "sync_now",
            Self::Pause => "pause",
            Self::Resume => "resume",
            Self::OpenBondery => "open_bondery",
            Self::Settings => "settings",
            Self::UpdateNow => "update_now",
            Self::RestartToUpdate => "restart_to_update",
            Self::Quit => "quit",
        }
    }

    #[must_use]
    pub fn parse(id: &str) -> Option<Self> {
        Some(match id {
            "open" => Self::Open,
            "sign_in" => Self::SignIn,
            "connect_linkedin" => Self::ConnectLinkedIn,
            "sign_in_linkedin" => Self::SignInLinkedIn,
            "check_in_linkedin" => Self::CheckInLinkedIn,
            "reconnect_linkedin" => Self::ReconnectLinkedIn,
            "sync_now" => Self::SyncNow,
            "pause" => Self::Pause,
            "resume" => Self::Resume,
            "open_bondery" => Self::OpenBondery,
            "settings" => Self::Settings,
            "update_now" => Self::UpdateNow,
            "restart_to_update" => Self::RestartToUpdate,
            "quit" => Self::Quit,
            _ => return None,
        })
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum MenuItem {
    /// Always first. `line` is `None` when it would repeat the title.
    Header {
        title: String,
        line: Option<String>,
    },
    Separator,
    Entry {
        action: Option<MenuAction>,
        label: String,
        enabled: bool,
        /// The one thing the user must do now.
        primary: bool,
        accelerator: Option<&'static str>,
    },
}

/// Inputs for one menu. Status comes from the projection. This struct does not choose it again.
pub struct MenuContext<'a> {
    pub projection: &'a StatusProjection,
    pub platform: MenuPlatform,
    pub locale: &'a str,
    pub server_host: &'a str,
    pub next_allowed_at: Option<i64>,
    pub now_unix: i64,
    pub time_zone: TimeZone,
    pub last_success_unix: Option<i64>,
    pub added_count: u32,
    pub throttle_day: &'a str,
    pub elsewhere_computer: &'a str,
    pub elsewhere_time: &'a str,
    pub update_version: Option<&'a str>,
    /// `stale` keeps the watching line when the connector is still in the cold-run state.
    pub watching_line: bool,
}

#[must_use]
pub fn build_menu(ctx: &MenuContext<'_>) -> Vec<MenuItem> {
    let mut items = vec![header(ctx), MenuItem::Separator];
    if ctx.projection.status_code() == "signed_out" {
        push_signed_out(&mut items, ctx);
    } else {
        push_signed_in(&mut items, ctx);
    }
    items
}

fn header(ctx: &MenuContext<'_>) -> MenuItem {
    let title = TrayBadge::from_projection(ctx.projection).label(ctx.locale);
    let line = Some(status_line(ctx)).filter(|line| *line != title);
    MenuItem::Header { title, line }
}

#[must_use]
pub fn status_line(ctx: &MenuContext<'_>) -> String {
    if ctx.projection.status_code() == "signed_out" {
        return text(ctx, "Tray.NotSignedIn");
    }
    let code = line_code(ctx);
    let when = ctx.last_success_unix.map_or_else(String::new, |unix| {
        format_when(unix, ctx.now_unix, &ctx.time_zone, ctx.locale)
    });
    let count = ctx.added_count.to_string();
    translate(
        ctx.locale,
        &format!("Tray.Status.{code}"),
        &[
            ("time", elsewhere_or_when(ctx, &when)),
            ("count", count.as_str()),
            ("day", ctx.throttle_day),
            ("host", ctx.server_host),
            ("computer", ctx.elsewhere_computer),
        ],
    )
}

#[must_use]
pub fn tooltip(ctx: &MenuContext<'_>) -> String {
    hover_text(ctx.locale, TrayBadge::from_projection(ctx.projection))
}

#[must_use]
pub fn menu_labels(items: &[MenuItem]) -> String {
    items
        .iter()
        .map(|item| match item {
            MenuItem::Header { title, line } => line.as_ref().map_or_else(
                || format!("= {title}"),
                |line| format!("= {title} / {line}"),
            ),
            MenuItem::Separator => "---".to_owned(),
            MenuItem::Entry {
                label,
                enabled,
                primary,
                accelerator,
                ..
            } => {
                let accel = accelerator.map_or_else(String::new, |value| format!(" [{value}]"));
                let state = match (*enabled, *primary) {
                    (false, _) => " | disabled",
                    (true, true) => " | primary",
                    (true, false) => "",
                };
                format!("{label}{accel}{state}")
            }
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn elsewhere_or_when<'a>(ctx: &'a MenuContext<'a>, when: &'a str) -> &'a str {
    if line_code(ctx) == "synced_elsewhere" {
        ctx.elsewhere_time
    } else {
        when
    }
}

fn line_code(ctx: &MenuContext<'_>) -> &'static str {
    let status = ctx.projection.status_code();
    if status == "stale" {
        if ctx.watching_line {
            "watching"
        } else {
            "ok"
        }
    } else {
        // The status code is one of the catalog keys. Leak is avoided by matching.
        match status.as_str() {
            "signed_out" => "signed_out",
            "update_required" => "update_required",
            "unsupported_server" => "unsupported_server",
            "linkedin_not_connected" => "linkedin_not_connected",
            "auth_required" => "auth_required",
            "check_in" => "check_in",
            "restricted" => "restricted",
            "paused" => "paused",
            "syncing" => "syncing",
            "throttled" => "throttled",
            "offline" => "offline",
            "server_unreachable" => "server_unreachable",
            "synced_elsewhere" => "synced_elsewhere",
            "watching" => "watching",
            _ => "ok",
        }
    }
}

fn push_signed_out(items: &mut Vec<MenuItem>, ctx: &MenuContext<'_>) {
    push_primary(items, MenuAction::SignIn, text(ctx, "Tray.SignIn"));
    items.push(MenuItem::Separator);
    push_quit(items, ctx);
}

fn push_signed_in(items: &mut Vec<MenuItem>, ctx: &MenuContext<'_>) {
    push_sync_slot(items, ctx);
    let (action, key) = if ctx.projection.status_code() == "paused" {
        (MenuAction::Resume, "Tray.Resume")
    } else {
        (MenuAction::Pause, "Tray.Pause")
    };
    push_action(items, action, text(ctx, key), None);
    items.push(MenuItem::Separator);
    push_action(
        items,
        MenuAction::OpenBondery,
        text(ctx, "Tray.OpenBondery"),
        None,
    );
    push_action(
        items,
        MenuAction::Settings,
        text(ctx, "Tray.Settings"),
        None,
    );
    items.push(MenuItem::Separator);
    if let Some(version) = ctx.update_version.filter(|value| !value.is_empty()) {
        push_action(
            items,
            MenuAction::RestartToUpdate,
            translate(ctx.locale, "Tray.RestartToUpdate", &[("version", version)]),
            None,
        );
    }
    push_quit(items, ctx);
}

fn push_sync_slot(items: &mut Vec<MenuItem>, ctx: &MenuContext<'_>) {
    if let Some((action, key)) = primary_action(ctx.projection.status_code().as_str()) {
        push_primary(items, action, text(ctx, key));
        return;
    }
    if sync_now_allowed(ctx) {
        push_action(items, MenuAction::SyncNow, text(ctx, "Tray.SyncNow"), None);
        return;
    }
    if let Some(label) = next_sync_label(ctx) {
        push_disabled(items, label);
    }
}

fn primary_action(status: &str) -> Option<(MenuAction, &'static str)> {
    match status {
        "update_required" => Some((MenuAction::UpdateNow, "Tray.UpdateNow")),
        "linkedin_not_connected" => Some((MenuAction::ConnectLinkedIn, "Tray.ConnectLinkedIn")),
        "auth_required" => Some((MenuAction::SignInLinkedIn, "Tray.SignInLinkedIn")),
        "check_in" => Some((MenuAction::CheckInLinkedIn, "Tray.CheckIn")),
        "restricted" => Some((MenuAction::ReconnectLinkedIn, "Tray.Reconnect")),
        _ => None,
    }
}

/// Sync now is shown only when the projection allows a run and `nextAllowedAt` has passed.
const fn sync_now_allowed(ctx: &MenuContext<'_>) -> bool {
    ctx.projection.show_sync_now && next_allowed_passed(ctx.next_allowed_at, ctx.now_unix)
}

const fn next_allowed_passed(next_allowed_at: Option<i64>, now: i64) -> bool {
    match next_allowed_at {
        None => true,
        Some(at) => now >= at,
    }
}

fn next_sync_label(ctx: &MenuContext<'_>) -> Option<String> {
    if !shows_next_sync(ctx.projection.status_code().as_str()) {
        return None;
    }
    let at = ctx.next_allowed_at?;
    if ctx.now_unix >= at {
        return None;
    }
    let time = format_clock(at, &ctx.time_zone);
    Some(translate(ctx.locale, "Tray.NextSync", &[("time", &time)]))
}

fn shows_next_sync(status: &str) -> bool {
    matches!(
        status,
        "ok" | "watching" | "paused" | "throttled" | "synced_elsewhere" | "stale"
    )
}

fn push_quit(items: &mut Vec<MenuItem>, ctx: &MenuContext<'_>) {
    let accelerator = match ctx.platform {
        MenuPlatform::Macos => Some(QUIT_ACCELERATOR),
        MenuPlatform::Windows => None,
    };
    push_action(items, MenuAction::Quit, text(ctx, "Tray.Quit"), accelerator);
}

fn text(ctx: &MenuContext<'_>, key: &str) -> String {
    translate(ctx.locale, key, &[])
}

fn push_disabled(items: &mut Vec<MenuItem>, label: String) {
    items.push(MenuItem::Entry {
        action: None,
        label,
        enabled: false,
        primary: false,
        accelerator: None,
    });
}

fn push_primary(items: &mut Vec<MenuItem>, action: MenuAction, label: String) {
    items.push(MenuItem::Entry {
        action: Some(action),
        label,
        enabled: true,
        primary: true,
        accelerator: None,
    });
}

fn push_action(
    items: &mut Vec<MenuItem>,
    action: MenuAction,
    label: String,
    accelerator: Option<&'static str>,
) {
    items.push(MenuItem::Entry {
        action: Some(action),
        label,
        enabled: true,
        primary: false,
        accelerator,
    });
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::PathBuf;

    use super::*;
    use crate::i18n::translate;
    use crate::sync::state::{project_status, StatusFacts, TrayIcon};

    const NOW: i64 = 1_797_258_600;
    const LAST_SUCCESS: i64 = 1_797_214_440;
    const NEXT_PAST: i64 = 1_797_249_600;

    fn baseline() -> StatusFacts {
        StatusFacts {
            signed_in: true,
            previously_signed_in: true,
            update_required: false,
            server_supports_sync: true,
            linkedin_connected: true,
            auth_required: false,
            challenge: false,
            check_in_due: false,
            restricted: false,
            paused: false,
            syncing: false,
            throttled: false,
            throttle_day: "Thursday".to_owned(),
            offline: false,
            server_unreachable: false,
            server_host: "bondery.example.com".to_owned(),
            synced_elsewhere: false,
            elsewhere_computer: "MacBook Pro".to_owned(),
            elsewhere_time: "14:30".to_owned(),
            watching: false,
            last_sync_time: "2 h ago".to_owned(),
            added_count: 3,
            lease_allows_sync: true,
            days_since_success: Some(0),
            last_success_unix: Some(LAST_SUCCESS),
            throttle_streak: 0,
        }
    }

    fn facts_for(status: &str) -> StatusFacts {
        let mut facts = baseline();
        match status {
            "signed_out" => facts.signed_in = false,
            "update_required" => facts.update_required = true,
            "unsupported_server" => facts.server_supports_sync = false,
            "linkedin_not_connected" => facts.linkedin_connected = false,
            "auth_required" => facts.auth_required = true,
            "check_in" => facts.check_in_due = true,
            "restricted" => facts.restricted = true,
            "paused" => facts.paused = true,
            "syncing" => facts.syncing = true,
            "throttled" => facts.throttled = true,
            "offline" => facts.offline = true,
            "server_unreachable" => facts.server_unreachable = true,
            "synced_elsewhere" => facts.synced_elsewhere = true,
            "watching" => facts.watching = true,
            "ok" => {}
            "stale" => facts.days_since_success = Some(3),
            "stale_watching" => {
                facts.watching = true;
                facts.days_since_success = Some(4);
            }
            other => panic!("unknown status {other}"),
        }
        facts
    }

    fn render(
        status: &str,
        platform: MenuPlatform,
        next_allowed_at: Option<i64>,
        update: Option<&str>,
    ) -> String {
        let facts = facts_for(status);
        let projection = project_status(&facts);
        let ctx = MenuContext {
            projection: &projection,
            platform,
            locale: "en",
            server_host: "bondery.example.com",
            next_allowed_at,
            now_unix: NOW,
            time_zone: TimeZone::UTC,
            last_success_unix: Some(LAST_SUCCESS),
            added_count: facts.added_count,
            throttle_day: &facts.throttle_day,
            elsewhere_computer: &facts.elsewhere_computer,
            elsewhere_time: &facts.elsewhere_time,
            update_version: update,
            watching_line: facts.watching,
        };
        menu_labels(&build_menu(&ctx))
    }

    fn snapshot() -> String {
        let mut out = String::new();
        for status in [
            "signed_out",
            "update_required",
            "unsupported_server",
            "linkedin_not_connected",
            "auth_required",
            "check_in",
            "restricted",
            "paused",
            "syncing",
            "throttled",
            "offline",
            "server_unreachable",
            "synced_elsewhere",
            "watching",
            "ok",
            "stale",
            "stale_watching",
        ] {
            for platform in [MenuPlatform::Macos, MenuPlatform::Windows] {
                let name = match platform {
                    MenuPlatform::Macos => "macos",
                    MenuPlatform::Windows => "windows",
                };
                out.push_str("# ");
                out.push_str(status);
                out.push(' ');
                out.push_str(name);
                out.push('\n');
                out.push_str(&render(status, platform, Some(NEXT_PAST), None));
                out.push_str("\n\n");
            }
        }
        out.push_str("# ok_waiting macos\n");
        out.push_str(&render("ok", MenuPlatform::Macos, Some(NOW + 3_600), None));
        out.push_str("\n\n# ok_update windows\n");
        out.push_str(&render(
            "ok",
            MenuPlatform::Windows,
            Some(NEXT_PAST),
            Some("1.13.0"),
        ));
        out.push('\n');
        out
    }

    #[test]
    fn menu_item_labels_match_the_snapshot_for_every_status() {
        let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("fixtures/menu-snapshot.txt");
        let actual = snapshot();
        if std::env::var("UPDATE_MENU_SNAPSHOT").is_ok() {
            fs::write(&path, &actual).expect("write snapshot");
        }
        let expected =
            fs::read_to_string(&path).unwrap_or_else(|error| panic!("read snapshot: {error}"));
        assert_eq!(actual, expected);
    }

    #[test]
    fn challenge_uses_the_auth_required_menu() {
        let mut facts = baseline();
        facts.challenge = true;
        let projection = project_status(&facts);
        assert_eq!(projection.status_code(), "auth_required");
        assert_eq!(projection.tray_icon, TrayIcon::Attention);
        let ctx = MenuContext {
            projection: &projection,
            platform: MenuPlatform::Macos,
            locale: "en",
            server_host: "bondery.example.com",
            next_allowed_at: Some(NEXT_PAST),
            now_unix: NOW,
            time_zone: TimeZone::UTC,
            last_success_unix: Some(LAST_SUCCESS),
            added_count: 3,
            throttle_day: "Thursday",
            elsewhere_computer: "MacBook Pro",
            elsewhere_time: "14:30",
            update_version: None,
            watching_line: false,
        };
        let labels = menu_labels(&build_menu(&ctx));
        assert!(labels.contains("Sign in to LinkedIn again…"));
        assert!(!labels.contains("bondery.example.com"));
        assert_eq!(tooltip(&ctx), "Bondery Bridge: Action needed");
    }

    #[test]
    fn sync_now_hides_until_next_allowed_at_and_uses_the_catalog() {
        let mut facts = baseline();
        facts.lease_allows_sync = true;
        let projection = project_status(&facts);
        assert!(projection.show_sync_now);
        let mut ctx = MenuContext {
            projection: &projection,
            platform: MenuPlatform::Windows,
            locale: "de",
            server_host: "usebondery.com",
            next_allowed_at: Some(NOW + 60),
            now_unix: NOW,
            time_zone: TimeZone::UTC,
            last_success_unix: Some(LAST_SUCCESS),
            added_count: 3,
            throttle_day: "Thursday",
            elsewhere_computer: "",
            elsewhere_time: "",
            update_version: None,
            watching_line: false,
        };
        let waiting = menu_labels(&build_menu(&ctx));
        let next_sync = translate("de", "Tray.NextSync", &[("time", "14:31")]);
        assert!(waiting.contains(&next_sync));
        assert!(!waiting.contains("Sync now"));
        assert_ne!(next_sync, "Next sync: 14:31");
        ctx.next_allowed_at = Some(NOW);
        let ready = menu_labels(&build_menu(&ctx));
        let sync_now = translate("de", "Tray.SyncNow", &[]);
        assert!(ready.contains(&sync_now));
        assert_ne!(sync_now, "Sync now");
    }

    #[test]
    fn pause_is_the_only_stop_control() {
        let labels = render("ok", MenuPlatform::Macos, Some(NEXT_PAST), None);
        assert!(labels.contains("Pause syncing"));
        assert!(!labels.to_ascii_lowercase().contains("stop"));
        assert!(
            render("paused", MenuPlatform::Windows, Some(NEXT_PAST), None)
                .contains("Resume syncing")
        );
    }

    #[test]
    fn every_action_id_parses_back() {
        for id in [
            "open",
            "sign_in",
            "connect_linkedin",
            "sign_in_linkedin",
            "check_in_linkedin",
            "reconnect_linkedin",
            "sync_now",
            "pause",
            "resume",
            "open_bondery",
            "settings",
            "update_now",
            "restart_to_update",
            "quit",
        ] {
            assert_eq!(MenuAction::parse(id).map(MenuAction::id), Some(id));
        }
        assert_eq!(MenuAction::parse("check_for_updates"), None);
    }
}
