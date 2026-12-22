//! View data for the tray and the windows. Status comes from the projection.

use std::path::PathBuf;

use crate::account::{BridgeCore, SignInPhase};
use crate::error::Error;
use crate::i18n::{normalize_locale, translate};
use crate::settings::DEFAULT_SERVER;
use crate::shell::{
    build_menu, commit_notice, format_clock, local_day, plan_notice, reconcile, status_line,
    tooltip, weekday_label, MenuContext, MenuItem, MenuPlatform, NoticeInput, NoticeKind,
    NoticeLedger, PlannedNotice,
};
use crate::sync::state::{load_facts, project_status, LiveFlags, StatusFacts, StatusProjection};

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TrayMenu {
    pub items: Vec<MenuItem>,
    pub tooltip: String,
    pub status_line: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WelcomeState {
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
    pub status_line: String,
    pub show_sync_now: bool,
    pub next_sync: Option<String>,
    pub paused: bool,
    pub signed_in: bool,
    pub display_name: String,
    pub email: String,
    pub picture: Option<String>,
    pub server_address: String,
    pub server_host: String,
    pub default_server: bool,
    pub linkedin_connected: bool,
    pub linkedin_name: String,
    pub linkedin_deferred: bool,
    pub start_at_login: bool,
    pub people_added: bool,
    pub attention: bool,
    pub updates_auto: bool,
    pub connect_phase: String,
}

pub struct PresentQuery<'a> {
    pub platform: MenuPlatform,
    pub locale: &'a str,
    pub now_unix: i64,
    pub utc_offset_seconds: i32,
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
        let account = self.db.account()?;
        let host = host_label(&account.server_address);
        let (phase, error_code, sign_in_url, phase_host) = match self.sign_in_phase() {
            SignInPhase::Idle => ("idle".to_owned(), None, None, None),
            SignInPhase::Checking { host } => ("checking".to_owned(), None, None, Some(host)),
            SignInPhase::Waiting { host, url } => {
                ("waiting".to_owned(), None, Some(url), Some(host))
            }
            SignInPhase::Failed { code, host } => {
                ("error".to_owned(), Some(code), None, Some(host))
            }
        };
        Ok(WelcomeState {
            phase,
            server_address: account.server_address.clone(),
            host: phase_host.unwrap_or(host),
            default_server: is_default_server(&account.server_address),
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
        let name = account_name(&account);
        let email = account_email(&account);
        let ctx = menu_context(&parts, query, &name, &email);
        let next_sync = next_sync_clock(&parts, query);
        let linkedin_name = parts
            .facts
            .linkedin_connected
            .then(|| connector_label(self))
            .flatten()
            .unwrap_or_default();
        Ok(WindowState {
            status: parts.projection.status_code(),
            status_line: if parts.projection.status_code() == "signed_out" {
                translate(query.locale, "Tray.NotSignedIn", &[])
            } else {
                status_line(&ctx)
            },
            show_sync_now: parts.projection.show_sync_now
                && next_allowed_passed(parts.live.next_allowed_at, query.now_unix),
            next_sync,
            paused: account.paused,
            signed_in: account.signed_in,
            display_name: account.display_name.unwrap_or_default(),
            email: account.email.unwrap_or_default(),
            picture: account.picture,
            server_address: account.server_address.clone(),
            server_host: host_label(&account.server_address),
            default_server: is_default_server(&account.server_address),
            linkedin_connected: parts.facts.linkedin_connected,
            linkedin_name,
            linkedin_deferred: self.db.linkedin_deferred()?,
            start_at_login: account.start_at_login,
            people_added: self.db.people_added()?,
            attention: self.db.attention()?,
            updates_auto: self.db.updates_auto()?,
            connect_phase: connect_phase(self, parts.facts.linkedin_connected)?,
        })
    }

    /// Build the tray menu, tooltip, and status line.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the account or live facts cannot be read.
    pub fn tray_menu(&self, query: &PresentQuery<'_>) -> Result<TrayMenu, Error> {
        let account = self.db.account()?;
        let parts = self.parts(query.now_unix)?;
        let name = account_name(&account);
        let email = account_email(&account);
        let ctx = menu_context(&parts, query, &name, &email);
        let items = build_menu(&ctx);
        let line = if parts.projection.status_code() == "signed_out" {
            translate(query.locale, "Tray.NotSignedIn", &[])
        } else {
            status_line(&ctx)
        };
        Ok(TrayMenu {
            items,
            tooltip: tooltip(&ctx),
            status_line: line,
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
        let status = parts.projection.status_code();
        reconcile(&mut ledger, &status);
        self.save_notice_ledger(&ledger)?;
        let names: Vec<&str> = Vec::new();
        let weekday = parts.facts.last_success_unix.map_or_else(
            || weekday_label(query.now_unix, query.utc_offset_seconds, query.locale),
            |unix| weekday_label(unix, query.utc_offset_seconds, query.locale),
        );
        let day = local_day(query.now_unix, query.utc_offset_seconds);
        let input = NoticeInput {
            status: &status,
            previously_signed_in: parts.facts.previously_signed_in,
            throttle_streak: parts.facts.throttle_streak,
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
        offset: i32,
    ) -> Result<(), Error> {
        let mut ledger = self.notice_ledger()?;
        commit_notice(&mut ledger, kind, now, &local_day(now, offset));
        self.save_notice_ledger(&ledger)
    }

    /// Store the paused flag.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be written.
    pub fn set_paused(&self, paused: bool) -> Result<(), Error> {
        self.db.set_paused(paused)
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
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be written.
    pub fn set_attention(&self, enabled: bool) -> Result<(), Error> {
        self.db.set_attention(enabled)
    }

    /// Store the automatic-updates flag.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be written.
    pub fn set_updates_auto(&self, enabled: bool) -> Result<(), Error> {
        self.db.set_updates_auto(enabled)
    }

    /// Store the start-at-login flag.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be written.
    pub fn set_start_at_login(&self, enabled: bool) -> Result<(), Error> {
        self.db.set_start_at_login(enabled)
    }

    /// Store the UI locale after mapping it to a catalog language.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be written.
    pub fn set_ui_locale(&self, locale: &str) -> Result<(), Error> {
        self.db.set_ui_locale(normalize_locale(locale))
    }

    /// Read the stored UI locale, if one is set.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be read.
    pub fn stored_locale(&self) -> Result<Option<String>, Error> {
        self.db.ui_locale()
    }

    /// Record that the user deferred the connect step.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be written.
    pub fn defer_linkedin(&self) -> Result<(), Error> {
        self.db.set_linkedin_deferred(true)
    }

    /// Clear the connector session and the deferred flag.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the account, connector row, or deferred flag cannot be read or written.
    pub fn disconnect_linkedin(&self) -> Result<(), Error> {
        let account = self.db.account()?;
        let (Some(origin), Some(user_id)) = (account.api_origin, account.user_id) else {
            return self.db.set_linkedin_deferred(false);
        };
        if let Some(mut row) = crate::sync::state::connector_row(
            &self.db,
            &origin,
            &user_id,
            crate::sync::state::LINKEDIN,
        )? {
            "not_connected".clone_into(&mut row.session);
            crate::sync::state::upsert_connector(&self.db, &row)?;
        }
        self.db.set_linkedin_deferred(false)
    }

    /// Write a diagnostics JSON file into the data directory.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the window state cannot be read or the file cannot be written.
    pub fn export_diagnostics(&self, query: &PresentQuery<'_>) -> Result<PathBuf, Error> {
        let state = self.window_state(query)?;
        let body = serde_json::json!({
            "version": self.version_label(),
            "platform": query.platform_name(),
            "status": state.status,
            "statusLine": state.status_line,
            "paused": state.paused,
            "signedIn": state.signed_in,
            "serverHost": state.server_host,
            "linkedinConnected": state.linkedin_connected,
            "startAtLogin": state.start_at_login,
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
        let account = self.db.account()?;
        let origin = account.server_address.trim_end_matches('/');
        let url = if path.is_empty() {
            origin.to_owned()
        } else {
            format!("{origin}{path}")
        };
        (self.open_browser)(&url)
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
        (self.open_browser)(&url)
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

fn menu_context<'a>(
    parts: &'a ViewParts,
    query: &'a PresentQuery<'a>,
    name: &'a str,
    email: &'a str,
) -> MenuContext<'a> {
    MenuContext {
        projection: &parts.projection,
        platform: query.platform,
        locale: query.locale,
        account_name: name,
        account_email: email,
        server_host: &parts.facts.server_host,
        default_server: is_default_server(&parts.facts.server_host),
        linkedin_connected: parts.facts.linkedin_connected,
        next_allowed_at: parts.live.next_allowed_at,
        now_unix: query.now_unix,
        utc_offset_seconds: query.utc_offset_seconds,
        last_success_unix: parts.facts.last_success_unix,
        added_count: parts.facts.added_count,
        throttle_day: &parts.facts.throttle_day,
        elsewhere_computer: &parts.facts.elsewhere_computer,
        elsewhere_time: &parts.facts.elsewhere_time,
        update_version: query.update_version,
        watching_line: parts.facts.watching,
    }
}

fn next_sync_clock(parts: &ViewParts, query: &PresentQuery<'_>) -> Option<String> {
    let at = parts.live.next_allowed_at?;
    if query.now_unix >= at {
        return None;
    }
    Some(format_clock(at, query.utc_offset_seconds))
}

const fn next_allowed_passed(next_allowed_at: Option<i64>, now: i64) -> bool {
    match next_allowed_at {
        None => true,
        Some(at) => now >= at,
    }
}

fn connect_phase(core: &BridgeCore, connected: bool) -> Result<String, Error> {
    if connected {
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

fn account_name(account: &crate::settings::AccountRecord) -> String {
    account.display_name.clone().unwrap_or_default()
}

fn account_email(account: &crate::settings::AccountRecord) -> String {
    account.email.clone().unwrap_or_default()
}

fn host_label(address: &str) -> String {
    let with_scheme = if address.contains("://") {
        address.to_owned()
    } else {
        format!("https://{address}")
    };
    crate::error::host_of(&with_scheme)
}

#[must_use]
pub fn is_default_server(address: &str) -> bool {
    let host = host_label(address);
    host == "usebondery.com" || address.trim_end_matches('/') == DEFAULT_SERVER
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_server_ignores_the_scheme() {
        assert!(is_default_server("https://usebondery.com"));
        assert!(is_default_server("usebondery.com"));
        assert!(!is_default_server("https://bondery.example.com"));
    }
}
