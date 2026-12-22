use rusqlite::OptionalExtension;

use crate::error::Error;
use crate::schemas::bridge_connector_status::BridgeConnectorStatus;
use crate::settings::Database;

pub const LINKEDIN: &str = "linkedin";
pub const STALE_AFTER_DAYS: u32 = 3;
const DAY_SECONDS: i64 = 86_400;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ConnectorRow {
    pub api_origin: String,
    pub user_id: String,
    pub connector: String,
    pub account_ref: String,
    pub account_label: Option<String>,
    pub watermark_ms: Option<i64>,
    pub recent_urns: String,
    pub session: String,
    pub last_success_at: Option<i64>,
    pub throttle_day: Option<String>,
    pub throttle_streak: i64,
    pub watching: bool,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DeviceRow {
    pub api_origin: String,
    pub user_id: String,
    pub install_id: String,
    pub server_id: Option<String>,
    pub name: String,
    pub platform: String,
    pub app_version: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SyncRunRow {
    pub id: String,
    pub api_origin: String,
    pub user_id: String,
    pub connector: String,
    pub account_ref: String,
    pub trigger: String,
    pub status: String,
    pub started_at: String,
    pub finished_at: Option<String>,
    pub cursor_json: Option<String>,
    pub discovered: i64,
    pub imported: i64,
    pub enriched: i64,
    pub failed: i64,
    pub error_code: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
#[expect(
    clippy::struct_excessive_bools,
    reason = "LiveFlags stores independent runtime conditions that the status projection reads"
)]
pub struct LiveFlags {
    pub syncing: bool,
    pub offline: bool,
    pub server_unreachable: bool,
    pub synced_elsewhere: bool,
    pub elsewhere_computer: String,
    pub elsewhere_time: String,
    pub lease_allows_sync: bool,
    pub next_allowed_at: Option<i64>,
}

impl Default for LiveFlags {
    fn default() -> Self {
        Self {
            syncing: false,
            offline: false,
            server_unreachable: false,
            synced_elsewhere: false,
            elsewhere_computer: String::new(),
            elsewhere_time: String::new(),
            lease_allows_sync: true,
            next_allowed_at: None,
        }
    }
}

/// Inputs for [`project_status`]. The first matching UX state wins.
#[derive(Clone, Debug, PartialEq, Eq)]
#[expect(
    clippy::struct_excessive_bools,
    reason = "StatusFacts is the UX table input; each bool is one independent condition"
)]
pub struct StatusFacts {
    pub signed_in: bool,
    pub previously_signed_in: bool,
    pub update_required: bool,
    pub server_supports_sync: bool,
    pub linkedin_connected: bool,
    pub auth_required: bool,
    pub challenge: bool,
    pub check_in_due: bool,
    pub restricted: bool,
    pub paused: bool,
    pub syncing: bool,
    pub throttled: bool,
    pub throttle_day: String,
    pub offline: bool,
    pub server_unreachable: bool,
    pub server_host: String,
    pub synced_elsewhere: bool,
    pub elsewhere_computer: String,
    pub elsewhere_time: String,
    pub watching: bool,
    pub last_sync_time: String,
    pub added_count: u32,
    pub lease_allows_sync: bool,
    pub days_since_success: Option<u32>,
    pub last_success_unix: Option<i64>,
    pub throttle_streak: i64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TrayIcon {
    Outline,
    Attention,
    Idle,
    IdleDim,
    Syncing,
}

impl TrayIcon {
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Outline => "outline",
            Self::Attention => "attention",
            Self::Idle => "idle",
            Self::IdleDim => "idle_dim",
            Self::Syncing => "syncing",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NotifyPlan {
    OnceIfPreviouslySignedIn,
    Once,
    No,
    OnceThenAfterThreeDaysMaxTwo,
    AfterThreeInARow,
    WatchdogOnly,
    OptInPeopleAdded,
}

impl NotifyPlan {
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::OnceIfPreviouslySignedIn => "once_if_previously_signed_in",
            Self::Once => "once",
            Self::No => "no",
            Self::OnceThenAfterThreeDaysMaxTwo => "once_then_after_three_days_max_two",
            Self::AfterThreeInARow => "after_three_in_a_row",
            Self::WatchdogOnly => "watchdog_only",
            Self::OptInPeopleAdded => "opt_in_people_added",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StatusProjection {
    pub status: BridgeConnectorStatus,
    pub tray_icon: TrayIcon,
    pub tray_line: String,
    pub tray_action: Option<String>,
    pub show_sync_now: bool,
    pub notify: NotifyPlan,
}

impl StatusProjection {
    #[must_use]
    pub fn status_code(&self) -> String {
        status_wire(self.status)
    }
}

pub fn whole_days_between(last_unix_seconds: i64, now_unix_seconds: i64) -> u32 {
    if now_unix_seconds <= last_unix_seconds {
        return 0;
    }
    let elapsed = now_unix_seconds.saturating_sub(last_unix_seconds);
    u32::try_from(elapsed / DAY_SECONDS).unwrap_or(u32::MAX)
}

/// Project stored and live facts onto the connector status and the tray text.
///
/// Precedence follows the UX state table from top to bottom.
/// `stale` replaces `ok` or `watching` after three days without a success and keeps that line.
#[must_use]
pub fn project_status(facts: &StatusFacts) -> StatusProjection {
    apply_stale(status_view(facts), facts)
}

fn status_view(facts: &StatusFacts) -> StatusProjection {
    if let Some(projection) = account_status(facts) {
        return projection;
    }
    if let Some(projection) = linkedin_status(facts) {
        return projection;
    }
    runtime_status(facts)
}

fn account_status(facts: &StatusFacts) -> Option<StatusProjection> {
    if !facts.signed_in {
        return Some(view(
            "signed_out",
            TrayIcon::Outline,
            "Not signed in",
            Some("Sign in to Bondery…"),
            false,
            NotifyPlan::OnceIfPreviouslySignedIn,
        ));
    }
    if facts.update_required {
        return Some(view(
            "update_required",
            TrayIcon::Attention,
            "Update needed to keep syncing",
            Some("Update now"),
            false,
            NotifyPlan::Once,
        ));
    }
    if !facts.server_supports_sync {
        return Some(view(
            "unsupported_server",
            TrayIcon::Attention,
            "Your server can't sync yet",
            None,
            false,
            NotifyPlan::Once,
        ));
    }
    None
}

fn linkedin_status(facts: &StatusFacts) -> Option<StatusProjection> {
    if !facts.linkedin_connected {
        return Some(view(
            "linkedin_not_connected",
            TrayIcon::Attention,
            "LinkedIn isn't connected",
            Some("Connect LinkedIn…"),
            false,
            NotifyPlan::No,
        ));
    }
    if facts.auth_required || facts.challenge {
        return Some(view(
            "auth_required",
            TrayIcon::Attention,
            "LinkedIn: sign-in needed",
            Some("Sign in to LinkedIn again…"),
            false,
            NotifyPlan::OnceThenAfterThreeDaysMaxTwo,
        ));
    }
    if facts.check_in_due {
        return Some(view(
            "check_in",
            TrayIcon::Attention,
            "LinkedIn: open once to keep syncing",
            Some("Check in with LinkedIn…"),
            false,
            NotifyPlan::Once,
        ));
    }
    if facts.restricted {
        return Some(view(
            "restricted",
            TrayIcon::Attention,
            "LinkedIn: stopped after a warning",
            Some("Reconnect LinkedIn…"),
            false,
            NotifyPlan::Once,
        ));
    }
    None
}

fn runtime_status(facts: &StatusFacts) -> StatusProjection {
    if let Some(status) = paused_or_busy_status(facts) {
        return status;
    }
    if let Some(status) = blocked_runtime_status(facts) {
        return status;
    }
    watching_or_ok_status(facts)
}

fn paused_or_busy_status(facts: &StatusFacts) -> Option<StatusProjection> {
    if facts.paused {
        return Some(view(
            "paused",
            TrayIcon::IdleDim,
            "LinkedIn: paused",
            Some("Resume syncing"),
            false,
            NotifyPlan::No,
        ));
    }
    if facts.syncing {
        return Some(view(
            "syncing",
            TrayIcon::Syncing,
            "LinkedIn: syncing…",
            None,
            false,
            NotifyPlan::No,
        ));
    }
    if facts.throttled {
        return Some(view(
            "throttled",
            TrayIcon::Idle,
            &format!("LinkedIn: slowed down, next try {}", facts.throttle_day),
            None,
            false,
            NotifyPlan::AfterThreeInARow,
        ));
    }
    None
}

fn blocked_runtime_status(facts: &StatusFacts) -> Option<StatusProjection> {
    if facts.offline {
        return Some(view(
            "offline",
            TrayIcon::Idle,
            "Waiting for internet",
            None,
            false,
            NotifyPlan::WatchdogOnly,
        ));
    }
    if facts.server_unreachable {
        return Some(view(
            "server_unreachable",
            TrayIcon::Idle,
            &format!("Can't reach {}", facts.server_host),
            None,
            false,
            NotifyPlan::WatchdogOnly,
        ));
    }
    if facts.synced_elsewhere {
        return Some(view(
            "synced_elsewhere",
            TrayIcon::Idle,
            &format!(
                "LinkedIn: synced on {} {}",
                facts.elsewhere_computer, facts.elsewhere_time
            ),
            None,
            false,
            NotifyPlan::No,
        ));
    }
    None
}

fn watching_or_ok_status(facts: &StatusFacts) -> StatusProjection {
    if facts.watching {
        return view(
            "watching",
            TrayIcon::Idle,
            "LinkedIn: watching for new connections",
            None,
            false,
            NotifyPlan::No,
        );
    }
    let show_sync_now = facts.lease_allows_sync;
    view(
        "ok",
        TrayIcon::Idle,
        &format!(
            "LinkedIn: synced {} · {} added",
            facts.last_sync_time, facts.added_count
        ),
        show_sync_now.then_some("Sync now"),
        show_sync_now,
        NotifyPlan::OptInPeopleAdded,
    )
}

pub fn load_facts(db: &Database, live: &LiveFlags, now_unix: i64) -> Result<StatusFacts, Error> {
    let account = db.account()?;
    let connector = match (&account.api_origin, &account.user_id) {
        (Some(origin), Some(user_id)) if account.signed_in => {
            connector_row(db, origin, user_id, LINKEDIN)?
        }
        _ => None,
    };
    let connected = connector
        .as_ref()
        .is_some_and(|row| !row.account_ref.is_empty() && row.session != "not_connected");
    let session = connector.as_ref().map(|row| row.session.as_str());
    let days_since_success = connector
        .as_ref()
        .and_then(|row| row.last_success_at)
        .map(|last| whole_days_between(last, now_unix));
    Ok(StatusFacts {
        signed_in: account.signed_in,
        previously_signed_in: account.user_id.is_some(),
        update_required: account.update_required,
        server_supports_sync: account.supports_sync,
        linkedin_connected: connected,
        auth_required: session == Some("auth_required"),
        challenge: session == Some("challenge"),
        check_in_due: session == Some("check_in"),
        restricted: session == Some("restricted"),
        paused: account.paused,
        syncing: live.syncing,
        throttled: connector
            .as_ref()
            .is_some_and(|row| row.throttle_streak > 0),
        throttle_day: connector
            .as_ref()
            .and_then(|row| row.throttle_day.clone())
            .unwrap_or_default(),
        offline: live.offline,
        server_unreachable: live.server_unreachable,
        server_host: host_label(&account),
        synced_elsewhere: live.synced_elsewhere,
        elsewhere_computer: live.elsewhere_computer.clone(),
        elsewhere_time: live.elsewhere_time.clone(),
        watching: connector.as_ref().is_some_and(|row| row.watching),
        last_sync_time: account.last_time_label,
        added_count: account.added_count,
        lease_allows_sync: live.lease_allows_sync,
        days_since_success,
        last_success_unix: connector.as_ref().and_then(|row| row.last_success_at),
        throttle_streak: connector.as_ref().map_or(0, |row| row.throttle_streak),
    })
}

pub fn upsert_connector(db: &Database, row: &ConnectorRow) -> Result<(), Error> {
    db.with(|conn| {
        conn.execute(
            "INSERT INTO connector_state (
                api_origin, user_id, connector, account_ref, account_label, watermark_ms,
                recent_urns, session, last_success_at, throttle_day, throttle_streak, watching,
                updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
             ON CONFLICT(api_origin, user_id, connector, account_ref) DO UPDATE SET
                account_label = excluded.account_label,
                watermark_ms = excluded.watermark_ms,
                recent_urns = excluded.recent_urns,
                session = excluded.session,
                last_success_at = excluded.last_success_at,
                throttle_day = excluded.throttle_day,
                throttle_streak = excluded.throttle_streak,
                watching = excluded.watching,
                updated_at = excluded.updated_at",
            rusqlite::params![
                row.api_origin,
                row.user_id,
                row.connector,
                row.account_ref,
                row.account_label,
                row.watermark_ms,
                row.recent_urns,
                row.session,
                row.last_success_at,
                row.throttle_day,
                row.throttle_streak,
                i64::from(row.watching),
                now_stamp(),
            ],
        )?;
        Ok(())
    })
}

pub fn connector_row(
    db: &Database,
    api_origin: &str,
    user_id: &str,
    connector: &str,
) -> Result<Option<ConnectorRow>, Error> {
    db.with(|conn| {
        conn.query_row(
            "SELECT api_origin, user_id, connector, account_ref, account_label, watermark_ms,
                    recent_urns, session, last_success_at, throttle_day, throttle_streak, watching
             FROM connector_state
             WHERE api_origin = ?1 AND user_id = ?2 AND connector = ?3
             ORDER BY updated_at DESC, rowid DESC
             LIMIT 1",
            rusqlite::params![api_origin, user_id, connector],
            read_connector,
        )
        .optional()
        .map_err(Error::from)
    })
}

pub fn upsert_device(db: &Database, row: &DeviceRow) -> Result<(), Error> {
    db.with(|conn| {
        conn.execute(
            "INSERT INTO device (
                api_origin, user_id, install_id, server_id, name, platform, app_version
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(api_origin, user_id) DO UPDATE SET
                install_id = excluded.install_id,
                server_id = excluded.server_id,
                name = excluded.name,
                platform = excluded.platform,
                app_version = excluded.app_version",
            rusqlite::params![
                row.api_origin,
                row.user_id,
                row.install_id,
                row.server_id,
                row.name,
                row.platform,
                row.app_version,
            ],
        )?;
        Ok(())
    })
}

pub fn device_row(
    db: &Database,
    api_origin: &str,
    user_id: &str,
) -> Result<Option<DeviceRow>, Error> {
    db.with(|conn| {
        conn.query_row(
            "SELECT api_origin, user_id, install_id, server_id, name, platform, app_version
             FROM device WHERE api_origin = ?1 AND user_id = ?2",
            rusqlite::params![api_origin, user_id],
            |row| {
                Ok(DeviceRow {
                    api_origin: row.get(0)?,
                    user_id: row.get(1)?,
                    install_id: row.get(2)?,
                    server_id: row.get(3)?,
                    name: row.get(4)?,
                    platform: row.get(5)?,
                    app_version: row.get(6)?,
                })
            },
        )
        .optional()
        .map_err(Error::from)
    })
}

pub fn insert_sync_run(db: &Database, row: &SyncRunRow) -> Result<(), Error> {
    db.with(|conn| {
        conn.execute(
            "INSERT INTO sync_run (
                id, api_origin, user_id, connector, account_ref, trigger, status, started_at,
                finished_at, cursor_json, discovered, imported, enriched, failed, error_code
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
            rusqlite::params![
                row.id,
                row.api_origin,
                row.user_id,
                row.connector,
                row.account_ref,
                row.trigger,
                row.status,
                row.started_at,
                row.finished_at,
                row.cursor_json,
                row.discovered,
                row.imported,
                row.enriched,
                row.failed,
                row.error_code,
            ],
        )?;
        Ok(())
    })
}

pub fn update_sync_run(db: &Database, row: &SyncRunRow) -> Result<(), Error> {
    db.with(|conn| {
        conn.execute(
            "UPDATE sync_run SET status = ?2, finished_at = ?3, cursor_json = ?4,
                    discovered = ?5, imported = ?6, enriched = ?7, failed = ?8, error_code = ?9
             WHERE id = ?1",
            rusqlite::params![
                row.id,
                row.status,
                row.finished_at,
                row.cursor_json,
                row.discovered,
                row.imported,
                row.enriched,
                row.failed,
                row.error_code,
            ],
        )?;
        Ok(())
    })
}

pub fn open_sync_run(
    db: &Database,
    api_origin: &str,
    user_id: &str,
    connector: &str,
) -> Result<Option<SyncRunRow>, Error> {
    db.with(|conn| {
        conn.query_row(
            "SELECT id, api_origin, user_id, connector, account_ref, trigger, status, started_at,
                    finished_at, cursor_json, discovered, imported, enriched, failed, error_code
             FROM sync_run
             WHERE api_origin = ?1 AND user_id = ?2 AND connector = ?3 AND finished_at IS NULL
             ORDER BY started_at DESC
             LIMIT 1",
            rusqlite::params![api_origin, user_id, connector],
            read_sync_run,
        )
        .optional()
        .map_err(Error::from)
    })
}

fn read_sync_run(row: &rusqlite::Row<'_>) -> rusqlite::Result<SyncRunRow> {
    Ok(SyncRunRow {
        id: row.get(0)?,
        api_origin: row.get(1)?,
        user_id: row.get(2)?,
        connector: row.get(3)?,
        account_ref: row.get(4)?,
        trigger: row.get(5)?,
        status: row.get(6)?,
        started_at: row.get(7)?,
        finished_at: row.get(8)?,
        cursor_json: row.get(9)?,
        discovered: row.get(10)?,
        imported: row.get(11)?,
        enriched: row.get(12)?,
        failed: row.get(13)?,
        error_code: row.get(14)?,
    })
}

fn read_connector(row: &rusqlite::Row<'_>) -> rusqlite::Result<ConnectorRow> {
    let watching: i64 = row.get(11)?;
    Ok(ConnectorRow {
        api_origin: row.get(0)?,
        user_id: row.get(1)?,
        connector: row.get(2)?,
        account_ref: row.get(3)?,
        account_label: row.get(4)?,
        watermark_ms: row.get(5)?,
        recent_urns: row.get(6)?,
        session: row.get(7)?,
        last_success_at: row.get(8)?,
        throttle_day: row.get(9)?,
        throttle_streak: row.get(10)?,
        watching: watching != 0,
    })
}

fn host_label(account: &crate::settings::AccountRecord) -> String {
    let source = account.server_address.as_str();
    url::Url::parse(source)
        .ok()
        .and_then(|url| {
            let host = url.host_str()?;
            Some(
                url.port()
                    .map_or_else(|| host.to_owned(), |port| format!("{host}:{port}")),
            )
        })
        .unwrap_or_else(|| "server".to_owned())
}

fn now_stamp() -> String {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or_else(
            |_error| "0".to_owned(),
            |duration| duration.as_secs().to_string(),
        )
}

fn view(
    status: &str,
    tray_icon: TrayIcon,
    tray_line: &str,
    tray_action: Option<&str>,
    show_sync_now: bool,
    notify: NotifyPlan,
) -> StatusProjection {
    StatusProjection {
        status: status_from_wire(status),
        tray_icon,
        tray_line: tray_line.to_owned(),
        tray_action: tray_action.map(str::to_owned),
        show_sync_now,
        notify,
    }
}

fn apply_stale(mut projection: StatusProjection, facts: &StatusFacts) -> StatusProjection {
    let quiet = matches!(projection.status_code().as_str(), "ok" | "watching");
    let stale = facts
        .days_since_success
        .is_some_and(|days| days >= STALE_AFTER_DAYS);
    if quiet && stale {
        projection.status = status_from_wire("stale");
        projection.tray_icon = TrayIcon::Attention;
        projection.tray_action = None;
        projection.show_sync_now = false;
        projection.notify = NotifyPlan::Once;
    }
    projection
}

fn status_from_wire(value: &str) -> BridgeConnectorStatus {
    serde_json::from_value(serde_json::Value::String(value.to_owned())).unwrap_or_else(|error| {
        log::error!("connector status {value}: {error}");
        BridgeConnectorStatus::SignedOut
    })
}

fn status_wire(status: BridgeConnectorStatus) -> String {
    match serde_json::to_value(status) {
        Ok(serde_json::Value::String(value)) => value,
        _ => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::settings::Database;
    use uuid::Uuid;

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
            elsewhere_time: "today at 02:14".to_owned(),
            watching: false,
            last_sync_time: "2 h ago".to_owned(),
            added_count: 3,
            lease_allows_sync: true,
            days_since_success: Some(0),
            last_success_unix: Some(1_700_000_000),
            throttle_streak: 0,
        }
    }

    fn assert_row(
        facts: &StatusFacts,
        status: &str,
        icon: TrayIcon,
        line: &str,
        action: Option<&str>,
        notify: NotifyPlan,
    ) {
        let view = project_status(facts);
        assert_eq!(view.status_code(), status);
        assert_eq!(view.tray_icon, icon);
        assert_eq!(view.tray_line, line);
        assert_eq!(view.tray_action.as_deref(), action);
        assert_eq!(view.notify, notify);
    }

    #[test]
    fn signed_out_beats_every_later_row() {
        let mut facts = baseline();
        facts.signed_in = false;
        facts.update_required = true;
        assert_row(
            &facts,
            "signed_out",
            TrayIcon::Outline,
            "Not signed in",
            Some("Sign in to Bondery…"),
            NotifyPlan::OnceIfPreviouslySignedIn,
        );
    }

    #[test]
    fn account_rows_beat_linkedin_rows() {
        let mut facts = baseline();
        facts.update_required = true;
        facts.linkedin_connected = false;
        assert_row(
            &facts,
            "update_required",
            TrayIcon::Attention,
            "Update needed to keep syncing",
            Some("Update now"),
            NotifyPlan::Once,
        );

        let mut facts = baseline();
        facts.server_supports_sync = false;
        facts.linkedin_connected = false;
        assert_row(
            &facts,
            "unsupported_server",
            TrayIcon::Attention,
            "Your server can't sync yet",
            None,
            NotifyPlan::Once,
        );

        let mut facts = baseline();
        facts.linkedin_connected = false;
        facts.auth_required = true;
        assert_row(
            &facts,
            "linkedin_not_connected",
            TrayIcon::Attention,
            "LinkedIn isn't connected",
            Some("Connect LinkedIn…"),
            NotifyPlan::No,
        );
    }

    #[test]
    fn linkedin_attention_rows_follow_the_table() {
        let mut facts = baseline();
        facts.auth_required = true;
        facts.check_in_due = true;
        assert_row(
            &facts,
            "auth_required",
            TrayIcon::Attention,
            "LinkedIn: sign-in needed",
            Some("Sign in to LinkedIn again…"),
            NotifyPlan::OnceThenAfterThreeDaysMaxTwo,
        );

        let mut facts = baseline();
        facts.challenge = true;
        facts.restricted = true;
        assert_row(
            &facts,
            "auth_required",
            TrayIcon::Attention,
            "LinkedIn: sign-in needed",
            Some("Sign in to LinkedIn again…"),
            NotifyPlan::OnceThenAfterThreeDaysMaxTwo,
        );

        let mut facts = baseline();
        facts.check_in_due = true;
        facts.restricted = true;
        assert_row(
            &facts,
            "check_in",
            TrayIcon::Attention,
            "LinkedIn: open once to keep syncing",
            Some("Check in with LinkedIn…"),
            NotifyPlan::Once,
        );

        let mut facts = baseline();
        facts.restricted = true;
        facts.paused = true;
        assert_row(
            &facts,
            "restricted",
            TrayIcon::Attention,
            "LinkedIn: stopped after a warning",
            Some("Reconnect LinkedIn…"),
            NotifyPlan::Once,
        );
    }

    #[test]
    fn runtime_rows_follow_the_table() {
        let mut facts = baseline();
        facts.paused = true;
        facts.syncing = true;
        facts.days_since_success = Some(10);
        assert_row(
            &facts,
            "paused",
            TrayIcon::IdleDim,
            "LinkedIn: paused",
            Some("Resume syncing"),
            NotifyPlan::No,
        );

        let mut facts = baseline();
        facts.syncing = true;
        facts.lease_allows_sync = true;
        let syncing = project_status(&facts);
        assert_eq!(syncing.status_code(), "syncing");
        assert_eq!(syncing.tray_icon, TrayIcon::Syncing);
        assert_eq!(syncing.tray_line, "LinkedIn: syncing…");
        assert_eq!(syncing.tray_action, None);
        assert!(!syncing.show_sync_now);
        assert_eq!(syncing.notify, NotifyPlan::No);

        let mut facts = baseline();
        facts.throttled = true;
        facts.offline = true;
        assert_row(
            &facts,
            "throttled",
            TrayIcon::Idle,
            "LinkedIn: slowed down, next try Thursday",
            None,
            NotifyPlan::AfterThreeInARow,
        );

        let mut facts = baseline();
        facts.offline = true;
        facts.server_unreachable = true;
        assert_row(
            &facts,
            "offline",
            TrayIcon::Idle,
            "Waiting for internet",
            None,
            NotifyPlan::WatchdogOnly,
        );
    }

    #[test]
    fn quiet_rows_and_stale_follow_the_table() {
        let mut facts = baseline();
        facts.server_unreachable = true;
        facts.synced_elsewhere = true;
        assert_row(
            &facts,
            "server_unreachable",
            TrayIcon::Idle,
            "Can't reach bondery.example.com",
            None,
            NotifyPlan::WatchdogOnly,
        );

        let mut facts = baseline();
        facts.synced_elsewhere = true;
        facts.watching = true;
        assert_row(
            &facts,
            "synced_elsewhere",
            TrayIcon::Idle,
            "LinkedIn: synced on MacBook Pro today at 02:14",
            None,
            NotifyPlan::No,
        );

        let mut facts = baseline();
        facts.watching = true;
        facts.days_since_success = Some(1);
        assert_row(
            &facts,
            "watching",
            TrayIcon::Idle,
            "LinkedIn: watching for new connections",
            None,
            NotifyPlan::No,
        );

        let ok = project_status(&baseline());
        assert_eq!(ok.status_code(), "ok");
        assert_eq!(ok.tray_icon, TrayIcon::Idle);
        assert_eq!(ok.tray_line, "LinkedIn: synced 2 h ago · 3 added");
        assert_eq!(ok.tray_action.as_deref(), Some("Sync now"));
        assert!(ok.show_sync_now);
        assert_eq!(ok.notify, NotifyPlan::OptInPeopleAdded);

        let mut waiting = baseline();
        waiting.lease_allows_sync = false;
        let hidden = project_status(&waiting);
        assert_eq!(hidden.status_code(), "ok");
        assert_eq!(hidden.tray_action, None);
        assert!(!hidden.show_sync_now);

        let mut stale = baseline();
        stale.days_since_success = Some(3);
        let stale_view = project_status(&stale);
        assert_eq!(stale_view.status_code(), "stale");
        assert_eq!(stale_view.tray_icon, TrayIcon::Attention);
        assert_eq!(stale_view.tray_line, "LinkedIn: synced 2 h ago · 3 added");
        assert_eq!(stale_view.tray_action, None);
        assert!(!stale_view.show_sync_now);
        assert_eq!(stale_view.notify, NotifyPlan::Once);

        let mut stale_watch = baseline();
        stale_watch.watching = true;
        stale_watch.days_since_success = Some(4);
        let watch = project_status(&stale_watch);
        assert_eq!(watch.status_code(), "stale");
        assert_eq!(watch.tray_line, "LinkedIn: watching for new connections");
    }

    #[test]
    fn whole_days_count_complete_days_only() {
        assert_eq!(whole_days_between(1_000, 1_000 + DAY_SECONDS - 1), 0);
        assert_eq!(whole_days_between(1_000, 1_000 + DAY_SECONDS), 1);
        assert_eq!(whole_days_between(1_000, 1_000 + 3 * DAY_SECONDS), 3);
        assert_eq!(whole_days_between(5_000, 1_000), 0);
    }

    #[test]
    fn connector_state_is_keyed_by_api_origin() {
        let dir = std::env::temp_dir().join(format!("bridge-state-{}", Uuid::now_v7()));
        let db = Database::open(&dir.join("bridge.sqlite")).expect("open");
        let mut first = sample_connector("https://a.example", 11);
        let mut second = sample_connector("https://b.example", 22);
        first.recent_urns = "[\"urn:a\"]".to_owned();
        second.recent_urns = "[\"urn:b\"]".to_owned();
        upsert_connector(&db, &first).expect("a");
        upsert_connector(&db, &second).expect("b");
        let loaded = connector_row(&db, "https://a.example", "user-1", LINKEDIN)
            .expect("load")
            .expect("row");
        assert_eq!(loaded.watermark_ms, Some(11));
        assert_eq!(loaded.recent_urns, "[\"urn:a\"]");
        let other = connector_row(&db, "https://b.example", "user-1", LINKEDIN)
            .expect("load")
            .expect("row");
        assert_eq!(other.watermark_ms, Some(22));

        insert_sync_run(
            &db,
            &SyncRunRow {
                id: "run-1".to_owned(),
                api_origin: "https://a.example".to_owned(),
                user_id: "user-1".to_owned(),
                connector: LINKEDIN.to_owned(),
                account_ref: "ada".to_owned(),
                trigger: "schedule".to_owned(),
                status: "ok".to_owned(),
                started_at: "2026-12-14T02:00:00Z".to_owned(),
                finished_at: None,
                cursor_json: Some("{}".to_owned()),
                discovered: 1,
                imported: 0,
                enriched: 0,
                failed: 0,
                error_code: None,
            },
        )
        .expect("run");
        upsert_device(
            &db,
            &DeviceRow {
                api_origin: "https://a.example".to_owned(),
                user_id: "user-1".to_owned(),
                install_id: "22222222-2222-4222-8222-222222222222".to_owned(),
                server_id: Some("11111111-1111-4111-8111-111111111111".to_owned()),
                name: "Studio".to_owned(),
                platform: "macos".to_owned(),
                app_version: "0.1.0".to_owned(),
            },
        )
        .expect("device");
        assert!(device_row(&db, "https://b.example", "user-1")
            .expect("device")
            .is_none());
        if let Err(error) = std::fs::remove_dir_all(dir) {
            log::warn!("remove temp state dir: {error}");
        }
    }

    fn sample_connector(origin: &str, watermark: i64) -> ConnectorRow {
        ConnectorRow {
            api_origin: origin.to_owned(),
            user_id: "user-1".to_owned(),
            connector: LINKEDIN.to_owned(),
            account_ref: "ada".to_owned(),
            account_label: Some("Ada Lovelace".to_owned()),
            watermark_ms: Some(watermark),
            recent_urns: "[]".to_owned(),
            session: "signed_in".to_owned(),
            last_success_at: Some(1_700_000_000),
            throttle_day: None,
            throttle_streak: 0,
            watching: false,
        }
    }
}
