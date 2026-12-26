//! Discover, import, enrich, and finish one `LinkedIn` run.

use serde::{Deserialize, Serialize};

use crate::error::Error;
use crate::settings::Database;
use crate::sync::budget::{enrich_allowance, import_batches, MAX_ENRICH_FAILURES_IN_ROW};
use crate::sync::scheduler::should_resume;
use crate::sync::state::{
    connector_row, insert_sync_run, open_sync_run, update_sync_run, upsert_connector, SyncRunRow,
    LINKEDIN,
};

const KEY_ENRICH_DAY: &str = "sync.enrich_day";
const KEY_ENRICH_COUNT: &str = "sync.enrich_count";

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionItem {
    pub connected_at: String,
    pub first_name: String,
    pub handle: String,
    pub headline: Option<String>,
    pub last_name: String,
    pub photo_url: Option<String>,
}

impl ConnectionItem {
    #[must_use]
    pub fn to_json(&self) -> serde_json::Value {
        serde_json::json!({
            "connectedAt": self.connected_at,
            "firstName": self.first_name,
            "handle": self.handle,
            "headline": self.headline,
            "lastName": self.last_name,
            "photoUrl": self.photo_url,
        })
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SessionState {
    SignedIn,
    SignedOut,
    Challenge,
    Restricted,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DiscoverStop {
    Watermark,
    EndOfList,
    PageCap,
    Throttled,
    AuthRequired,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DiscoverResult {
    pub connections: Vec<ConnectionItem>,
    pub recent_urns: Vec<String>,
    pub stop_reason: DiscoverStop,
    pub watermark_ms: Option<i64>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum EnrichOutcome {
    Ok(serde_json::Value),
    Throttled,
    AuthRequired,
    Restricted,
    Failed,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Lease {
    Granted {
        run_id: String,
    },
    TooSoon {
        device_name: String,
        last_started_at: String,
        next_allowed_at: i64,
    },
}

pub trait SyncConnector: Send + Sync {
    fn session(&self) -> impl std::future::Future<Output = SessionState> + Send;
    fn discover(
        &self,
        watermark_ms: Option<i64>,
        recent_urns: &[String],
    ) -> impl std::future::Future<Output = Result<DiscoverResult, Error>> + Send;
    fn enrich(&self, handle: &str) -> impl std::future::Future<Output = EnrichOutcome> + Send;
}

/// Why the Bridge asks the server for a run.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RunTrigger {
    Schedule,
    CatchUp,
    Manual,
}

impl RunTrigger {
    /// The wire value of the lease request.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Schedule => "schedule",
            Self::CatchUp => "catch_up",
            Self::Manual => "manual",
        }
    }
}

pub trait RunApi: Send + Sync {
    fn lease(
        &self,
        trigger: RunTrigger,
    ) -> impl std::future::Future<Output = Result<Lease, Error>> + Send;
    fn import_batch(
        &self,
        run_id: &str,
        batch: &[ConnectionItem],
    ) -> impl std::future::Future<Output = Result<(), Error>> + Send;
    fn enrich_one(
        &self,
        run_id: &str,
        handle: &str,
        enrichment: &serde_json::Value,
    ) -> impl std::future::Future<Output = Result<(), Error>> + Send;
    /// Handles of earlier imports the server still wants details for.
    fn enrichment_candidates(
        &self,
        run_id: &str,
    ) -> impl std::future::Future<Output = Result<Vec<String>, Error>> + Send;
    fn enrichment_failed(
        &self,
        run_id: &str,
        handle: &str,
    ) -> impl std::future::Future<Output = Result<(), Error>> + Send;
    fn finish(
        &self,
        run_id: &str,
        status: &str,
        error_code: Option<&str>,
    ) -> impl std::future::Future<Output = Result<(), Error>> + Send;
}

pub trait Pacer: Send + Sync {
    fn wait_enrich(&self) -> impl std::future::Future<Output = ()> + Send;
}

pub struct InstantPacer;

impl Pacer for InstantPacer {
    fn wait_enrich(&self) -> impl std::future::Future<Output = ()> + Send {
        std::future::ready(())
    }
}

#[expect(
    clippy::struct_excessive_bools,
    reason = "RunRequest carries independent preflight flags from the account and the connector"
)]
pub struct RunRequest<'a> {
    pub db: &'a Database,
    pub api_origin: &'a str,
    pub user_id: &'a str,
    pub trigger: RunTrigger,
    pub now: i64,
    pub local_day: &'a str,
    pub signed_in: bool,
    pub paused: bool,
    pub version_ok: bool,
    pub supports_sync: bool,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Elsewhere {
    pub device_name: String,
    pub last_started_at: String,
    pub next_allowed_at: i64,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RunOutcome {
    pub status: String,
    pub imported: u32,
    pub enriched: u32,
    pub skipped: bool,
    pub elsewhere: Option<Elsewhere>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct Cursor {
    phase: String,
    candidates: Vec<ConnectionItem>,
    imported: usize,
    pending_enrich: Vec<String>,
    enriched: Vec<String>,
    watermark_ms: Option<i64>,
    recent_urns: Vec<String>,
    stop_reason: String,
    #[serde(default)]
    failed: Vec<String>,
    /// The server was asked for older people to fill in. A run asks once.
    #[serde(default)]
    backfill_loaded: bool,
    #[serde(default)]
    failed_in_row: u32,
}

/// Run one sync. Pause and a failed preflight make no API or connector calls after the check.
///
/// # Errors
///
/// Returns [`Error`] when local state cannot be read or written.
pub async fn execute_run<C, A, P>(
    request: &RunRequest<'_>,
    connector: &C,
    api: &A,
    pacer: &P,
) -> Result<RunOutcome, Error>
where
    C: SyncConnector,
    A: RunApi,
    P: Pacer,
{
    if let Some(outcome) = preflight_block(request)? {
        return Ok(outcome);
    }
    match connector.session().await {
        SessionState::SignedIn => {}
        SessionState::Restricted => {
            set_session(request, "restricted")?;
            return Ok(done("restricted"));
        }
        SessionState::SignedOut | SessionState::Challenge => {
            set_session(request, "auth_required")?;
            return Ok(done("auth_required"));
        }
    }
    if let Some(open) = resume_open(request)? {
        return continue_run(request, connector, api, pacer, open).await;
    }
    start_fresh(request, connector, api, pacer).await
}

fn preflight_block(request: &RunRequest<'_>) -> Result<Option<RunOutcome>, Error> {
    if !request.signed_in {
        return Ok(Some(skipped("signed_out")));
    }
    if request.paused {
        return Ok(Some(skipped("paused")));
    }
    if !request.version_ok {
        return Ok(Some(skipped("update_required")));
    }
    if !request.supports_sync {
        return Ok(Some(skipped("unsupported_server")));
    }
    let Some(row) = connector_row(request.db, request.api_origin, request.user_id, LINKEDIN)?
    else {
        return Ok(Some(skipped("linkedin_not_connected")));
    };
    if row.account_ref.is_empty() || row.session == "not_connected" {
        return Ok(Some(skipped("linkedin_not_connected")));
    }
    if row.session == "restricted" {
        return Ok(Some(skipped("restricted")));
    }
    Ok(None)
}

fn resume_open(request: &RunRequest<'_>) -> Result<Option<SyncRunRow>, Error> {
    let Some(row) = open_sync_run(request.db, request.api_origin, request.user_id, LINKEDIN)?
    else {
        return Ok(None);
    };
    let started = row.started_at.parse::<i64>().unwrap_or(0);
    if should_resume(started, request.now) {
        return Ok(Some(row));
    }
    let mut stale = row;
    "abandoned".clone_into(&mut stale.status);
    stale.finished_at = Some(request.now.to_string());
    update_sync_run(request.db, &stale)?;
    Ok(None)
}

async fn start_fresh<C, A, P>(
    request: &RunRequest<'_>,
    connector: &C,
    api: &A,
    pacer: &P,
) -> Result<RunOutcome, Error>
where
    C: SyncConnector,
    A: RunApi,
    P: Pacer,
{
    match api.lease(request.trigger).await? {
        Lease::TooSoon {
            device_name,
            last_started_at,
            next_allowed_at,
        } => Ok(RunOutcome {
            status: "synced_elsewhere".to_owned(),
            imported: 0,
            enriched: 0,
            skipped: true,
            elsewhere: Some(Elsewhere {
                device_name,
                last_started_at,
                next_allowed_at,
            }),
        }),
        Lease::Granted { run_id } => {
            let row = new_run_row(request, &run_id)?;
            insert_sync_run(request.db, &row)?;
            continue_run(request, connector, api, pacer, row).await
        }
    }
}

async fn continue_run<C, A, P>(
    request: &RunRequest<'_>,
    connector: &C,
    api: &A,
    pacer: &P,
    mut row: SyncRunRow,
) -> Result<RunOutcome, Error>
where
    C: SyncConnector,
    A: RunApi,
    P: Pacer,
{
    let mut cursor = load_cursor(&row)?;
    if cursor.phase == "discover" {
        if let Some(outcome) = discover_phase(request, connector, &mut row, &mut cursor).await? {
            return Ok(outcome);
        }
    }
    if cursor.phase == "import" {
        if let Some(outcome) = import_phase(request, api, &mut row, &mut cursor).await? {
            return Ok(outcome);
        }
    }
    enrich_phase(request, connector, api, pacer, &mut row, &mut cursor).await
}

async fn discover_phase<C>(
    request: &RunRequest<'_>,
    connector: &C,
    row: &mut SyncRunRow,
    cursor: &mut Cursor,
) -> Result<Option<RunOutcome>, Error>
where
    C: SyncConnector,
{
    let stored = connector_row(request.db, request.api_origin, request.user_id, LINKEDIN)?
        .ok_or_else(|| Error::Message("LinkedIn is not connected.".to_owned()))?;
    let urns: Vec<String> = serde_json::from_str(&stored.recent_urns).unwrap_or_default();
    let found = connector.discover(stored.watermark_ms, &urns).await?;
    cursor.candidates = found.connections;
    cursor.recent_urns = found.recent_urns;
    cursor.watermark_ms = found.watermark_ms;
    stop_wire(found.stop_reason).clone_into(&mut cursor.stop_reason);
    row.discovered = i64::try_from(cursor.candidates.len()).unwrap_or(0);
    "import".clone_into(&mut cursor.phase);
    persist_cursor(request.db, row, cursor)?;
    Ok(None)
}

async fn import_phase<A>(
    request: &RunRequest<'_>,
    api: &A,
    row: &mut SyncRunRow,
    cursor: &mut Cursor,
) -> Result<Option<RunOutcome>, Error>
where
    A: RunApi,
{
    let remaining = cursor.candidates.get(cursor.imported..).unwrap_or(&[]);
    for batch in import_batches(remaining) {
        api.import_batch(&row.id, batch).await?;
        cursor.imported = cursor.imported.saturating_add(batch.len());
        row.imported = i64::try_from(cursor.imported).unwrap_or(0);
        persist_cursor(request.db, row, cursor)?;
    }
    if cursor.stop_reason == "throttled" || cursor.stop_reason == "auth_required" {
        return stop_after_partial_import(request, api, row, cursor).await;
    }
    cursor.pending_enrich = cursor
        .candidates
        .iter()
        .take(cursor.imported)
        .map(|item| item.handle.clone())
        .filter(|handle| !cursor.enriched.iter().any(|done| done == handle))
        .collect();
    "enrich".clone_into(&mut cursor.phase);
    persist_cursor(request.db, row, cursor)?;
    Ok(None)
}

async fn stop_after_partial_import<A>(
    request: &RunRequest<'_>,
    api: &A,
    row: &mut SyncRunRow,
    cursor: &Cursor,
) -> Result<Option<RunOutcome>, Error>
where
    A: RunApi,
{
    let status = if cursor.stop_reason == "throttled" {
        mark_throttled(request)?;
        "throttled"
    } else {
        set_session(request, "auth_required")?;
        "auth_required"
    };
    finish_local(request, api, row, status, Some(status)).await?;
    Ok(Some(done_counts(status, row)))
}

async fn enrich_phase<C, A, P>(
    request: &RunRequest<'_>,
    connector: &C,
    api: &A,
    pacer: &P,
    row: &mut SyncRunRow,
    cursor: &mut Cursor,
) -> Result<RunOutcome, Error>
where
    C: SyncConnector,
    A: RunApi,
    P: Pacer,
{
    // Every attempt opens a profile page, so failures are paced and capped too.
    let mut sent = u32::try_from(cursor.enriched.len() + cursor.failed.len()).unwrap_or(u32::MAX);
    let mut today = enrich_today(request)?;
    // Many failures in a row point at the page or the server, not at these people.
    while enrich_allowance(today, sent) > 0 && cursor.failed_in_row < MAX_ENRICH_FAILURES_IN_ROW {
        let Some(handle) = cursor.pending_enrich.first().cloned() else {
            if cursor.backfill_loaded {
                break;
            }
            load_backfill(request, api, row, cursor).await?;
            continue;
        };
        if sent > 0 {
            pacer.wait_enrich().await;
        }
        let outcome = connector.enrich(&handle).await;
        sent = sent.saturating_add(1);
        today = today.saturating_add(1);
        store_enrich_count(request, today)?;
        match outcome {
            EnrichOutcome::Ok(payload) => {
                match send_enrichment(api, &row.id, &handle, &payload).await? {
                    Sent::Stored => {
                        cursor.pending_enrich.remove(0);
                        cursor.enriched.push(handle);
                        cursor.failed_in_row = 0;
                        row.enriched = i64::try_from(cursor.enriched.len()).unwrap_or(0);
                        persist_cursor(request.db, row, cursor)?;
                    }
                    Sent::Rejected => record_failure(request, row, cursor, handle)?,
                    Sent::Throttled => return stop_throttled(request, api, row).await,
                }
            }
            EnrichOutcome::Failed => {
                record_failure(request, row, cursor, handle.clone())?;
                if let Err(error) = api.enrichment_failed(&row.id, &handle).await {
                    if error.is_throttled() {
                        return stop_throttled(request, api, row).await;
                    }
                    log::warn!("report failed enrichment: {}", error.code());
                }
            }
            EnrichOutcome::Throttled => return stop_throttled(request, api, row).await,
            EnrichOutcome::AuthRequired => {
                set_session(request, "auth_required")?;
                finish_local(request, api, row, "auth_required", Some("auth_required")).await?;
                return Ok(done_counts("auth_required", row));
            }
            EnrichOutcome::Restricted => {
                set_session(request, "restricted")?;
                finish_local(request, api, row, "failed", Some("restricted")).await?;
                return Ok(done_counts("restricted", row));
            }
        }
    }
    write_success(request, cursor)?;
    let status = if row.failed > 0 { "partial" } else { "ok" };
    finish_local(request, api, row, status, None).await?;
    Ok(done_counts(status, row))
}

/// What the server did with one profile.
enum Sent {
    Stored,
    /// The server refused this profile and recorded the failure.
    Rejected,
    Throttled,
}

/// Send one profile. A server that refuses it but takes the failure report is up, so the
/// profile is the problem. Without the report the person stays pending for the next run.
async fn send_enrichment<A>(
    api: &A,
    run_id: &str,
    handle: &str,
    payload: &serde_json::Value,
) -> Result<Sent, Error>
where
    A: RunApi,
{
    let Err(error) = api.enrich_one(run_id, handle, payload).await else {
        return Ok(Sent::Stored);
    };
    if error.is_throttled() {
        return Ok(Sent::Throttled);
    }
    match api.enrichment_failed(run_id, handle).await {
        Ok(()) => Ok(Sent::Rejected),
        Err(report) if report.is_throttled() => Ok(Sent::Throttled),
        Err(_report) => Err(error),
    }
}

/// Take the first pending person off the queue as failed.
fn record_failure(
    request: &RunRequest<'_>,
    row: &mut SyncRunRow,
    cursor: &mut Cursor,
    handle: String,
) -> Result<(), Error> {
    cursor.pending_enrich.remove(0);
    cursor.failed.push(handle);
    cursor.failed_in_row = cursor.failed_in_row.saturating_add(1);
    row.failed = row.failed.saturating_add(1);
    persist_cursor(request.db, row, cursor)
}

/// Queue the older people the server names. A failed request leaves the run as it is.
async fn load_backfill<A>(
    request: &RunRequest<'_>,
    api: &A,
    row: &mut SyncRunRow,
    cursor: &mut Cursor,
) -> Result<(), Error>
where
    A: RunApi,
{
    match api.enrichment_candidates(&row.id).await {
        Ok(handles) => {
            for handle in handles {
                let known = [&cursor.enriched, &cursor.failed, &cursor.pending_enrich]
                    .iter()
                    .any(|list| list.contains(&handle));
                if !known {
                    cursor.pending_enrich.push(handle);
                }
            }
        }
        Err(error) => log::warn!("enrichment candidates: {}", error.code()),
    }
    cursor.backfill_loaded = true;
    persist_cursor(request.db, row, cursor)
}

async fn stop_throttled<A>(
    request: &RunRequest<'_>,
    api: &A,
    row: &mut SyncRunRow,
) -> Result<RunOutcome, Error>
where
    A: RunApi,
{
    mark_throttled(request)?;
    finish_local(request, api, row, "throttled", Some("throttled")).await?;
    Ok(done_counts("throttled", row))
}

async fn finish_local<A>(
    request: &RunRequest<'_>,
    api: &A,
    row: &mut SyncRunRow,
    status: &str,
    error_code: Option<&str>,
) -> Result<(), Error>
where
    A: RunApi,
{
    status.clone_into(&mut row.status);
    row.finished_at = Some(request.now.to_string());
    row.error_code = error_code.map(str::to_owned);
    update_sync_run(request.db, row)?;
    api.finish(&row.id, finish_status(status), error_code).await
}

fn finish_status(status: &str) -> &str {
    match status {
        "ok" | "partial" | "throttled" | "auth_required" | "failed" => status,
        _ => "failed",
    }
}

fn write_success(request: &RunRequest<'_>, cursor: &Cursor) -> Result<(), Error> {
    let Some(mut row) = connector_row(request.db, request.api_origin, request.user_id, LINKEDIN)?
    else {
        return Ok(());
    };
    row.watermark_ms = cursor.watermark_ms.or(row.watermark_ms);
    row.recent_urns = serde_json::to_string(&cursor.recent_urns)?;
    row.last_success_at = Some(request.now);
    row.watching = false;
    row.throttle_streak = 0;
    row.throttle_day = None;
    "signed_in".clone_into(&mut row.session);
    upsert_connector(request.db, &row)?;
    request
        .db
        .set("sync.added_count", &cursor.imported.to_string())?;
    request
        .db
        .set("sync.enriched_count", &cursor.enriched.len().to_string())?;
    Ok(())
}

fn persist_cursor(db: &Database, row: &mut SyncRunRow, cursor: &Cursor) -> Result<(), Error> {
    row.cursor_json = Some(serde_json::to_string(cursor)?);
    update_sync_run(db, row)
}

fn load_cursor(row: &SyncRunRow) -> Result<Cursor, Error> {
    match row.cursor_json.as_deref() {
        Some(raw) if !raw.is_empty() => Ok(serde_json::from_str(raw)?),
        _ => Ok(Cursor {
            phase: "discover".to_owned(),
            candidates: Vec::new(),
            imported: 0,
            pending_enrich: Vec::new(),
            enriched: Vec::new(),
            watermark_ms: None,
            recent_urns: Vec::new(),
            stop_reason: String::new(),
            failed: Vec::new(),
            backfill_loaded: false,
            failed_in_row: 0,
        }),
    }
}

fn new_run_row(request: &RunRequest<'_>, run_id: &str) -> Result<SyncRunRow, Error> {
    let account_ref = connector_row(request.db, request.api_origin, request.user_id, LINKEDIN)?
        .map_or_else(String::new, |row| row.account_ref);
    Ok(SyncRunRow {
        id: run_id.to_owned(),
        api_origin: request.api_origin.to_owned(),
        user_id: request.user_id.to_owned(),
        connector: LINKEDIN.to_owned(),
        account_ref,
        trigger: request.trigger.as_str().to_owned(),
        status: "running".to_owned(),
        started_at: request.now.to_string(),
        finished_at: None,
        cursor_json: None,
        discovered: 0,
        imported: 0,
        enriched: 0,
        failed: 0,
        error_code: None,
    })
}

fn set_session(request: &RunRequest<'_>, session: &str) -> Result<(), Error> {
    let Some(mut row) = connector_row(request.db, request.api_origin, request.user_id, LINKEDIN)?
    else {
        return Ok(());
    };
    session.clone_into(&mut row.session);
    upsert_connector(request.db, &row)
}

fn mark_throttled(request: &RunRequest<'_>) -> Result<(), Error> {
    let Some(mut row) = connector_row(request.db, request.api_origin, request.user_id, LINKEDIN)?
    else {
        return Ok(());
    };
    row.throttle_streak = row.throttle_streak.saturating_add(1);
    row.throttle_day = Some(request.local_day.to_owned());
    upsert_connector(request.db, &row)
}

fn enrich_today(request: &RunRequest<'_>) -> Result<u32, Error> {
    let day = request.db.get(KEY_ENRICH_DAY)?.unwrap_or_default();
    if day != request.local_day {
        return Ok(0);
    }
    Ok(request
        .db
        .get(KEY_ENRICH_COUNT)?
        .and_then(|value| value.parse().ok())
        .unwrap_or(0))
}

fn store_enrich_count(request: &RunRequest<'_>, count: u32) -> Result<(), Error> {
    request.db.set(KEY_ENRICH_DAY, request.local_day)?;
    request.db.set(KEY_ENRICH_COUNT, &count.to_string())
}

const fn stop_wire(reason: DiscoverStop) -> &'static str {
    match reason {
        DiscoverStop::Watermark => "watermark",
        DiscoverStop::EndOfList => "end_of_list",
        DiscoverStop::PageCap => "page_cap",
        DiscoverStop::Throttled => "throttled",
        DiscoverStop::AuthRequired => "auth_required",
    }
}

fn skipped(status: &str) -> RunOutcome {
    RunOutcome {
        status: status.to_owned(),
        imported: 0,
        enriched: 0,
        skipped: true,
        elsewhere: None,
    }
}

fn done(status: &str) -> RunOutcome {
    RunOutcome {
        status: status.to_owned(),
        imported: 0,
        enriched: 0,
        skipped: false,
        elsewhere: None,
    }
}

fn done_counts(status: &str, row: &SyncRunRow) -> RunOutcome {
    RunOutcome {
        status: status.to_owned(),
        imported: u32::try_from(row.imported).unwrap_or(0),
        enriched: u32::try_from(row.enriched).unwrap_or(0),
        skipped: false,
        elsewhere: None,
    }
}

/// True when there has been no successful run for 3 days.
#[must_use]
pub fn watchdog_due(last_success: Option<i64>, now: i64) -> bool {
    last_success.is_some_and(|at| crate::sync::state::whole_days_between(at, now) >= 3)
}

#[cfg(test)]
#[path = "run_tests.rs"]
mod tests;
