//! View data for the tray and the windows. Status comes from the projection.

use std::path::PathBuf;

use jiff::tz::TimeZone;

use crate::account::{BridgeCore, SignInPhase};
use crate::error::Error;
use crate::photo::PhotoOwner;
use crate::shell::{
    attention_switch_turned_on, attention_test_on_done, build_menu, commit_notice, format_clock,
    local_day, plan_notice, reconcile, status_line, tooltip, weekday_label, MenuAction,
    MenuContext, MenuItem, MenuPlatform, NoticeInput, NoticeKind, NoticeLedger, PlannedNotice,
    TrayBadge,
};
use crate::sync::state::{
    load_facts, project_status, LiveFlags, StatusFacts, StatusProjection, STALE_AFTER_DAYS,
};

const DOWNLOAD_PATH: &str = "/app/settings#data-management";

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TrayMenu {
    pub items: Vec<MenuItem>,
    pub tooltip: String,
    pub status_line: String,
    pub badge: TrayBadge,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WelcomeState {
    /// What the user typed for this attempt. None is the server of this build.
    pub typed_address: Option<String>,
    pub phase: String,
    pub server_address: String,
    pub host: String,
    pub default_server: bool,
    pub error_code: Option<String>,
    pub sign_in_url: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
#[expect(
    clippy::struct_excessive_bools,
    reason = "WindowState is the settings snapshot; each bool is an independent stored flag"
)]
pub struct WindowState {
    pub status: String,
    pub badge: TrayBadge,
    pub badge_label: String,
    /// The same row that the tray marks as primary.
    pub primary_action: Option<(MenuAction, String)>,
    pub status_line: String,
    pub show_sync_now: bool,
    pub next_sync: Option<String>,
    pub paused: bool,
    pub signed_in: bool,
    pub display_name: String,
    pub email: String,
    pub server_address: String,
    pub server_host: String,
    pub default_server: bool,
    pub linkedin_connected: bool,
    pub linkedin_name: String,
    /// The stored photos as `data:` URLs. The webviews load no remote image.
    pub linkedin_photo: Option<String>,
    pub user_photo: Option<String>,
    pub linkedin_deferred: bool,
    pub connect_new_name: String,
    pub connect_old_name: String,
    pub connect_computer: String,
    pub start_at_login: bool,
    pub people_added: bool,
    pub attention: bool,
    pub connect_phase: String,
}

pub struct PresentQuery<'a> {
    pub platform: MenuPlatform,
    pub locale: &'a str,
    pub now_unix: i64,
    pub time_zone: TimeZone,
    pub update_version: Option<&'a str>,
}

struct ViewParts {
    facts: StatusFacts,
    projection: StatusProjection,
    live: LiveFlags,
}

impl BridgeCore {
    /// Build the welcome window state from the stored account and the sign-in phase.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the account row cannot be read.
    pub fn welcome_state(&self) -> Result<WelcomeState, Error> {
        let account = self.account()?;
        let host = host_label(&account.server_address);
        let (phase, error_code, sign_in_url, phase_host) = match self.sign_in_phase() {
            SignInPhase::Idle => ("idle".to_owned(), None, None, None),
            SignInPhase::Checking { host } => ("checking".to_owned(), None, None, Some(host)),
            SignInPhase::Waiting {
                host,
                url,
                browser_failed,
            } => (
                "waiting".to_owned(),
                browser_failed.then(|| Error::Browser.code().to_owned()),
                Some(url),
                Some(host),
            ),
            SignInPhase::Failed { code, host } => {
                ("error".to_owned(), Some(code), None, Some(host))
            }
        };
        Ok(WelcomeState {
            typed_address: self.typed_address(),
            phase,
            server_address: account.server_address.clone(),
            host: phase_host.unwrap_or(host),
            default_server: self.is_default_server(&account.server_address),
            error_code,
            sign_in_url,
        })
    }

    /// Build the settings window snapshot.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the account, live flags, or stored settings cannot be read.
    pub fn window_state(&self, query: &PresentQuery<'_>) -> Result<WindowState, Error> {
        let account = self.db.account()?;
        let parts = self.parts(query.now_unix)?;
        let ctx = menu_context(&parts, query);
        let badge = TrayBadge::from_projection(&parts.projection);
        let next_sync = next_sync_clock(&parts, query);
        let linkedin_name = parts
            .facts
            .linkedin_connected
            .then(|| connector_label(self))
            .flatten()
            .unwrap_or_default();
        let prompt = self.linkedin_prompt();
        Ok(WindowState {
            status: parts.projection.status_code(),
            badge,
            badge_label: badge.label(query.locale),
            primary_action: primary_of(build_menu(&ctx)),
            status_line: status_line(&ctx),
            show_sync_now: parts.projection.show_sync_now
                && next_allowed_passed(parts.live.next_allowed_at, query.now_unix),
            next_sync,
            paused: account.paused,
            signed_in: account.signed_in,
            display_name: account.display_name.unwrap_or_default(),
            email: account.email.unwrap_or_default(),
            server_address: account.server_address.clone(),
            server_host: host_label(&account.server_address),
            default_server: self.is_default_server(&account.server_address),
            linkedin_connected: parts.facts.linkedin_connected,
            linkedin_name,
            linkedin_photo: self.stored_photo(PhotoOwner::LinkedIn)?,
            user_photo: self.stored_photo(PhotoOwner::User)?,
            linkedin_deferred: self.db.linkedin_deferred()?,
            connect_new_name: prompt.new_name,
            connect_old_name: prompt.old_name,
            connect_computer: prompt.computer,
            start_at_login: account.start_at_login,
            people_added: self.db.people_added()?,
            attention: self.db.attention()?,
            connect_phase: connect_phase(
                self,
                parts.facts.linkedin_connected,
                parts.facts.auth_required || parts.facts.challenge || parts.facts.restricted,
            )?,
        })
    }

    /// Build the tray menu, tooltip, and status line.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the account or live facts cannot be read.
    pub fn tray_menu(&self, query: &PresentQuery<'_>) -> Result<TrayMenu, Error> {
        let parts = self.parts(query.now_unix)?;
        let ctx = menu_context(&parts, query);
        Ok(TrayMenu {
            items: build_menu(&ctx),
            tooltip: tooltip(&ctx),
            status_line: status_line(&ctx),
            badge: TrayBadge::from_projection(&parts.projection),
        })
    }

    /// Plan the next notice and persist the reconciled ledger.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the ledger, facts, or people-added flag cannot be read or stored.
    pub fn peek_notice(&self, query: &PresentQuery<'_>) -> Result<Option<PlannedNotice>, Error> {
        let mut ledger = self.notice_ledger()?;
        let parts = self.parts(query.now_unix)?;
        let status = notice_status(&parts);
        reconcile(&mut ledger, &status);
        self.save_notice_ledger(&ledger)?;
        let names: Vec<&str> = Vec::new();
        let weekday = parts.facts.last_success_unix.map_or_else(
            || weekday_label(query.now_unix, &query.time_zone, query.locale),
            |unix| weekday_label(unix, &query.time_zone, query.locale),
        );
        let day = local_day(query.now_unix, &query.time_zone);
        let input = NoticeInput {
            status: &status,
            previously_signed_in: parts.facts.previously_signed_in,
            throttle_streak: parts.facts.throttle_streak,
            attention_opt_in: self.db.attention()?,
            people_opt_in: self.db.people_added()?,
            added_count: parts.facts.added_count,
            names: &names,
            host: &parts.facts.server_host,
            weekday: &weekday,
            now: query.now_unix,
            local_day: &day,
            locale: query.locale,
            ledger: &ledger,
        };
        Ok(plan_notice(&input))
    }

    /// Record that a planned notice was shown.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the ledger cannot be read or stored.
    pub fn commit_planned_notice(
        &self,
        kind: NoticeKind,
        now: i64,
        tz: &TimeZone,
    ) -> Result<(), Error> {
        let mut ledger = self.notice_ledger()?;
        commit_notice(&mut ledger, kind, now, &local_day(now, tz));
        self.save_notice_ledger(&ledger)
    }

    /// Store the paused flag.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be written.
    pub fn set_paused(&self, paused: bool) -> Result<(), Error> {
        self.db.set_paused(paused)?;
        self.touch();
        Ok(())
    }

    /// Store the people-added notification flag.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be written.
    pub fn set_people_added(&self, enabled: bool) -> Result<(), Error> {
        self.db.set_people_added(enabled)
    }

    /// Store the attention notification flag.
    ///
    /// Returns true when the shell should send the test notification.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row or the notice ledger cannot be read or written.
    pub fn set_attention(&self, enabled: bool) -> Result<bool, Error> {
        let was_enabled = self.db.attention()?;
        self.db.set_attention(enabled)?;
        let mut ledger = self.notice_ledger()?;
        if !enabled {
            ledger.attention_test_sent = false;
            self.save_notice_ledger(&ledger)?;
            return Ok(false);
        }
        if attention_switch_turned_on(was_enabled, enabled) {
            ledger.attention_test_sent = true;
            self.save_notice_ledger(&ledger)?;
            return Ok(true);
        }
        Ok(false)
    }

    /// Mark the Done-screen test notification as due, once.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the attention flag or the notice ledger cannot be read or written.
    pub fn take_attention_test(&self) -> Result<bool, Error> {
        let attention_on = self.db.attention()?;
        let mut ledger = self.notice_ledger()?;
        if !attention_test_on_done(attention_on, ledger.attention_test_sent) {
            return Ok(false);
        }
        ledger.attention_test_sent = true;
        self.save_notice_ledger(&ledger)?;
        Ok(true)
    }

    /// Store the start-at-login flag.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be written.
    pub fn set_start_at_login(&self, enabled: bool) -> Result<(), Error> {
        self.db.set_start_at_login(enabled)
    }

    /// Record that the user deferred the connect step.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be written.
    pub fn defer_linkedin(&self) -> Result<(), Error> {
        self.db.set_linkedin_deferred(true)?;
        self.touch();
        Ok(())
    }

    /// Write a diagnostics JSON file into the data directory. `log_tail` is the last lines
    /// of the app log. The file holds no name, address, or server host.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the window state cannot be read or the file cannot be written.
    pub fn export_diagnostics(
        &self,
        query: &PresentQuery<'_>,
        log_tail: &[String],
    ) -> Result<PathBuf, Error> {
        let state = self.window_state(query)?;
        let body = serde_json::json!({
            "version": self.version_label(),
            "platform": query.platform_name(),
            "status": state.status,
            "paused": state.paused,
            "signedIn": state.signed_in,
            "defaultServer": state.default_server,
            "linkedinConnected": state.linkedin_connected,
            "startAtLogin": state.start_at_login,
            "logTail": log_tail,
        });
        let path = self.data_dir.join("diagnostics.json");
        std::fs::write(&path, serde_json::to_vec_pretty(&body)?)?;
        Ok(path)
    }

    /// Open a path on the stored Bondery server in the system browser.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the account cannot be read or the browser cannot open.
    pub fn open_stored_url(&self, path: &str) -> Result<(), Error> {
        let account = self.account()?;
        let origin = account.server_address.trim_end_matches('/');
        let url = if path.is_empty() {
            origin.to_owned()
        } else {
            format!("{origin}{path}")
        };
        (self.open_browser)(&url)
    }

    /// Where to get a newer Bridge: the server that refused this version at sign-in, else the
    /// stored server.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the account cannot be read.
    pub fn download_url(&self) -> Result<String, Error> {
        let origin = match self.sign_in_phase() {
            SignInPhase::Failed { host, .. } if !host.is_empty() => format!("https://{host}"),
            _ => self.account()?.server_address,
        };
        Ok(format!("{}{DOWNLOAD_PATH}", origin.trim_end_matches('/')))
    }

    /// Open the pending sign-in URL, if sign-in is waiting.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the browser cannot open.
    pub fn open_sign_in_url(&self) -> Result<(), Error> {
        let SignInPhase::Waiting { url, .. } = self.sign_in_phase() else {
            return Ok(());
        };
        let opened = (self.open_browser)(&url);
        self.set_browser_failed(opened.is_err());
        opened
    }

    pub fn version_label(&self) -> &str {
        &self.version
    }

    fn parts(&self, now: i64) -> Result<ViewParts, Error> {
        let live = self
            .live
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .clone();
        let facts = load_facts(&self.db, &live, now)?;
        let projection = project_status(&facts);
        Ok(ViewParts {
            facts,
            projection,
            live,
        })
    }

    fn notice_ledger(&self) -> Result<NoticeLedger, Error> {
        let Some(raw) = self.db.get(crate::settings::KEY_NOTICE_LEDGER)? else {
            return Ok(NoticeLedger::default());
        };
        Ok(serde_json::from_str(&raw).unwrap_or_default())
    }

    fn save_notice_ledger(&self, ledger: &NoticeLedger) -> Result<(), Error> {
        self.db.set(
            crate::settings::KEY_NOTICE_LEDGER,
            &serde_json::to_string(ledger)?,
        )
    }
}

impl PresentQuery<'_> {
    const fn platform_name(&self) -> &'static str {
        match self.platform {
            MenuPlatform::Macos => "macos",
            MenuPlatform::Windows => "windows",
        }
    }
}

fn menu_context<'a>(parts: &'a ViewParts, query: &'a PresentQuery<'a>) -> MenuContext<'a> {
    MenuContext {
        projection: &parts.projection,
        platform: query.platform,
        locale: query.locale,
        server_host: &parts.facts.server_host,
        next_allowed_at: parts.live.next_allowed_at,
        now_unix: query.now_unix,
        time_zone: query.time_zone.clone(),
        last_success_unix: parts.facts.last_success_unix,
        added_count: parts.facts.added_count,
        throttle_day: &parts.facts.throttle_day,
        elsewhere_computer: &parts.facts.elsewhere_computer,
        elsewhere_time: &parts.facts.elsewhere_time,
        update_version: query.update_version,
        watching_line: parts.facts.watching,
    }
}

fn primary_of(items: Vec<MenuItem>) -> Option<(MenuAction, String)> {
    items.into_iter().find_map(|item| match item {
        MenuItem::Entry {
            action: Some(action),
            label,
            primary: true,
            ..
        } => Some((action, label)),
        _ => None,
    })
}

/// The status that notices read. A server that stays unreachable is what the watchdog is for,
/// while the shown status keeps naming the cause.
fn notice_status(parts: &ViewParts) -> String {
    let status = parts.projection.status_code();
    let waiting = status == "server_unreachable" || status == "offline";
    let stale = parts
        .facts
        .days_since_success
        .is_some_and(|days| days >= STALE_AFTER_DAYS);
    if waiting && stale {
        "stale".to_owned()
    } else {
        status
    }
}

fn next_sync_clock(parts: &ViewParts, query: &PresentQuery<'_>) -> Option<String> {
    let at = parts.live.next_allowed_at?;
    if query.now_unix >= at {
        return None;
    }
    Some(format_clock(at, &query.time_zone))
}

const fn next_allowed_passed(next_allowed_at: Option<i64>, now: i64) -> bool {
    match next_allowed_at {
        None => true,
        Some(at) => now >= at,
    }
}

fn connect_phase(core: &BridgeCore, connected: bool, needs_sign_in: bool) -> Result<String, Error> {
    let flow_phase = core.linkedin_phase();
    if matches!(
        flow_phase.as_str(),
        "waiting" | "elsewhere" | "wrong_account" | "closed"
    ) {
        return Ok(flow_phase);
    }
    if connected && !needs_sign_in {
        return Ok("connected".to_owned());
    }
    if core.db.linkedin_deferred()? {
        return Ok("not_now".to_owned());
    }
    Ok("disclosure".to_owned())
}

fn connector_label(core: &BridgeCore) -> Option<String> {
    let account = core.db.account().ok()?;
    let origin = account.api_origin?;
    let user_id = account.user_id?;
    crate::sync::state::connector_row(&core.db, &origin, &user_id, crate::sync::state::LINKEDIN)
        .ok()
        .flatten()
        .and_then(|row| row.account_label)
}

fn host_label(address: &str) -> String {
    let with_scheme = if address.contains("://") {
        address.to_owned()
    } else {
        format!("https://{address}")
    };
    crate::error::host_of(&with_scheme)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_default_server_is_the_one_of_the_build() {
        let (dir, core) = temp_core();
        assert!(core.is_default_server("https://app.example.test"));
        assert!(core.is_default_server("app.example.test/settings"));
        assert!(!core.is_default_server("https://bondery.example.com"));
        let state = core.welcome_state().expect("welcome");
        assert_eq!(state.server_address, "https://app.example.test");
        assert_eq!(state.host, "app.example.test");
        assert!(state.default_server);
        remove(dir);
    }

    fn temp_core() -> (PathBuf, BridgeCore) {
        let dir = std::env::temp_dir().join(format!("bridge-present-{}", uuid::Uuid::now_v7()));
        let core = BridgeCore::open_with(
            &dir,
            crate::account::CoreConfig {
                default_server: "https://app.example.test".to_owned(),
                version: "0.1.0".to_owned(),
                platform: None,
                computer_name: "Laptop".to_owned(),
            },
            std::sync::Arc::new(crate::account::MemorySecretStore::new()),
            std::sync::Arc::new(|_| Ok(())),
        )
        .expect("open");
        (dir, core)
    }

    const QUERY: PresentQuery<'static> = PresentQuery {
        platform: MenuPlatform::Windows,
        locale: "en",
        now_unix: 0,
        time_zone: TimeZone::UTC,
        update_version: None,
    };

    fn remove(dir: PathBuf) {
        if let Err(error) = std::fs::remove_dir_all(dir) {
            log::warn!("remove temp present dir: {error}");
        }
    }

    #[test]
    fn a_signed_out_window_has_the_tray_badge_and_primary_action() {
        let (dir, core) = temp_core();
        let state = core.window_state(&QUERY).expect("state");
        assert_eq!(state.badge, TrayBadge::Attention);
        assert_eq!(state.badge_label, "Action needed");
        assert_eq!(state.status_line, "Not signed in");
        assert_eq!(
            state.primary_action.map(|(action, _)| action),
            Some(MenuAction::SignIn)
        );
        let menu = core.tray_menu(&QUERY).expect("menu");
        assert_eq!(
            menu.items.first(),
            Some(&MenuItem::Header {
                title: "Action needed".to_owned(),
                line: Some("Not signed in".to_owned()),
            })
        );
        remove(dir);
    }

    #[test]
    fn the_download_url_prefers_the_server_that_refused_the_sign_in() {
        let (dir, core) = temp_core();
        assert_eq!(
            core.download_url().expect("stored"),
            "https://app.example.test/app/settings#data-management"
        );
        core.fail_sign_in_for_test("bondery.example.com:8443");
        assert_eq!(
            core.download_url().expect("failed"),
            "https://bondery.example.com:8443/app/settings#data-management"
        );
        remove(dir);
    }

    #[test]
    fn a_server_away_for_days_still_reaches_the_watchdog_notice() {
        let (dir, core) = temp_core();
        let facts = load_facts(&core.db, &LiveFlags::default(), 0).expect("facts");
        let mut parts = ViewParts {
            projection: project_status(&StatusFacts {
                signed_in: true,
                linkedin_connected: true,
                server_unreachable: true,
                ..facts.clone()
            }),
            facts,
            live: LiveFlags::default(),
        };
        parts.facts.days_since_success = Some(STALE_AFTER_DAYS - 1);
        assert_eq!(notice_status(&parts), "server_unreachable");
        parts.facts.days_since_success = Some(STALE_AFTER_DAYS);
        assert_eq!(notice_status(&parts), "stale");
        remove(dir);
    }

    #[test]
    fn diagnostics_hold_the_log_tail_and_no_server_host() {
        let (dir, core) = temp_core();
        core.db
            .set(
                crate::settings::KEY_SERVER_ADDRESS,
                "https://bondery.example.com",
            )
            .expect("server");
        let tail = ["first line".to_owned(), "last line".to_owned()];
        let path = core.export_diagnostics(&QUERY, &tail).expect("export");
        let text = std::fs::read_to_string(path).expect("read");
        let body: serde_json::Value = serde_json::from_str(&text).expect("json");
        assert_eq!(body["logTail"], serde_json::json!(tail));
        assert_eq!(body["defaultServer"], serde_json::json!(false));
        assert!(!text.contains("bondery.example.com"));
        remove(dir);
    }
}
