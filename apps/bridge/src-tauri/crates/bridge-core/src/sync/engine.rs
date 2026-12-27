//! Production run entry: heartbeat window, jitter, throttle backoff, and the HTTP API.

use jiff::tz::TimeZone;

use crate::account::BridgeCore;
use crate::api::runs::HttpRunApi;
use crate::error::Error;
use crate::shell::local_day;
use crate::sync::budget::enrich_gap_seconds;
use crate::sync::run::{execute_run, Pacer, RunOutcome, RunRequest, RunTrigger, SyncConnector};
use crate::sync::scheduler::{
    jitter_minutes, next_daily_run_at, should_resume, should_start_scheduled, sync_now_allowed,
};
use crate::sync::state::{connector_row, open_sync_run, LINKEDIN};

const KEY_JITTER: &str = "sync.jitter_seed";
const KEY_BACKOFF: &str = "sync.backoff_until";
const CHECK_IN_DAYS: i64 = 30;
const KEY_SEEN: &str = "linkedin.seen_at";

pub struct JitterPacer;

impl Pacer for JitterPacer {
    async fn wait_enrich(&self) {
        let seed = u64::try_from(crate::linkedin::now_ms()).unwrap_or(0);
        let gap = enrich_gap_seconds(seed);
        tokio::time::sleep(std::time::Duration::from_secs(gap)).await;
    }
}

/// Why a tick should start a run.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TickAction {
    None,
    Resume,
    Scheduled,
}

impl BridgeCore {
    /// Decide whether this wall-clock tick should start or resume a run.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when settings or connector state cannot be read.
    pub fn tick_action(&self, now: i64, tz: &TimeZone) -> Result<TickAction, Error> {
        if self.linkedin_connect_busy() {
            return Ok(TickAction::None);
        }
        let account = self.db.account()?;
        if !account.signed_in || account.paused {
            return Ok(TickAction::None);
        }
        if backoff_holds(&self.db, now)? {
            return Ok(TickAction::None);
        }
        if self.has_fresh_open_run(now)? {
            return Ok(TickAction::Resume);
        }
        if self.check_in_due(now)? {
            self.mark_check_in()?;
            return Ok(TickAction::None);
        }
        let last = self.last_success()?;
        let hour = account.sync_hour;
        let jitter = jitter_minutes(self.jitter_seed()?);
        if should_start_scheduled(last, hour, jitter, now, tz) {
            return Ok(TickAction::Scheduled);
        }
        Ok(TickAction::None)
    }

    /// True when `Sync now` may start a run.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when settings cannot be read.
    pub fn sync_now_ready(&self, now: i64) -> Result<bool, Error> {
        let account = self.db.account()?;
        let live = self
            .live
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        Ok(sync_now_allowed(live.next_allowed_at, now, account.paused) && account.signed_in)
    }

    /// Run `LinkedIn` discover, import, and enrich through the account API client.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when local state or the server call fails.
    pub async fn run_linkedin<C, P>(
        &self,
        trigger: RunTrigger,
        connector: &C,
        pacer: &P,
        now: i64,
        tz: &TimeZone,
    ) -> Result<RunOutcome, Error>
    where
        C: SyncConnector,
        P: Pacer,
    {
        crate::sync::linkedin_run::start(&self.run);
        self.set_syncing(true);
        let outcome = self
            .run_linkedin_inner(trigger, connector, pacer, now, tz)
            .await;
        // Before the syncing flag drops, so no repaint shows the old result in between.
        match &outcome {
            Ok(done)
                if done.status == "ok" || done.status == "partial" || done.elsewhere.is_some() =>
            {
                self.note_server_answered();
            }
            Ok(_) => {}
            Err(error) => self.note_server_failure(error),
        }
        self.set_syncing(false);
        crate::sync::linkedin_run::stop(&self.run);
        let outcome = outcome?;
        let stored = self.apply_run_outcome(&outcome, now, tz);
        self.touch();
        stored?;
        self.refresh_photos().await;
        Ok(outcome)
    }

    /// Record that the user opened `LinkedIn` in this app.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be written.
    pub fn note_linkedin_seen(&self, now: i64) -> Result<(), Error> {
        self.db.set(KEY_SEEN, &now.to_string())
    }

    fn has_fresh_open_run(&self, now: i64) -> Result<bool, Error> {
        let account = self.db.account()?;
        let (Some(origin), Some(user_id)) = (account.api_origin, account.user_id) else {
            return Ok(false);
        };
        let Some(row) = open_sync_run(&self.db, &origin, &user_id, LINKEDIN)? else {
            return Ok(false);
        };
        let started = row.started_at.parse::<i64>().unwrap_or(0);
        Ok(should_resume(started, now))
    }

    async fn run_linkedin_inner<C, P>(
        &self,
        trigger: RunTrigger,
        connector: &C,
        pacer: &P,
        now: i64,
        tz: &TimeZone,
    ) -> Result<RunOutcome, Error>
    where
        C: SyncConnector,
        P: Pacer,
    {
        let account = self.db.account()?;
        let origin = account.api_origin.clone().unwrap_or_default();
        let user_id = account.user_id.clone().unwrap_or_default();
        let base = account.resource.clone().unwrap_or_default();
        let token = self.refresh_access_token().await?;
        self.bind_device(&origin, &user_id)?;
        let day = local_day(now, tz);
        let request = RunRequest {
            db: &self.db,
            api_origin: &origin,
            user_id: &user_id,
            trigger,
            now,
            local_day: &day,
            signed_in: account.signed_in,
            paused: account.paused,
            version_ok: !account.update_required,
            supports_sync: account.supports_sync,
        };
        let api = HttpRunApi {
            http: &self.http,
            api_base_url: &base,
            access_token: &token,
            wrote: &|| self.touch(),
        };
        execute_run(&request, connector, &api, pacer).await
    }

    fn apply_run_outcome(
        &self,
        outcome: &RunOutcome,
        now: i64,
        tz: &TimeZone,
    ) -> Result<(), Error> {
        if let Some(elsewhere) = &outcome.elsewhere {
            let mut live = self
                .live
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner);
            live.synced_elsewhere = true;
            live.elsewhere_computer.clone_from(&elsewhere.device_name);
            live.elsewhere_time.clone_from(&elsewhere.last_started_at);
            live.next_allowed_at = Some(elsewhere.next_allowed_at);
            live.lease_allows_sync = now >= elsewhere.next_allowed_at;
        }
        if outcome.status == "throttled" {
            let account = self.db.account()?;
            let next = next_daily_run_at(
                account.sync_hour,
                jitter_minutes(self.jitter_seed()?),
                now,
                tz,
            );
            self.db.set(KEY_BACKOFF, &next.to_string())?;
        }
        if outcome.status == "ok" || outcome.status == "partial" {
            self.db.set(KEY_BACKOFF, "0")?;
        }
        Ok(())
    }

    fn set_syncing(&self, syncing: bool) {
        self.live
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .syncing = syncing;
        self.touch();
    }

    pub(crate) fn bind_device(&self, origin: &str, user_id: &str) -> Result<(), Error> {
        if let Some(server_id) =
            crate::sync::state::device_row(&self.db, origin, user_id)?.and_then(|row| row.server_id)
        {
            self.http.set_device_id(Some(server_id));
        }
        Ok(())
    }

    fn last_success(&self) -> Result<Option<i64>, Error> {
        let account = self.db.account()?;
        match (account.api_origin, account.user_id) {
            (Some(origin), Some(user_id)) => {
                Ok(connector_row(&self.db, &origin, &user_id, LINKEDIN)?
                    .and_then(|row| row.last_success_at))
            }
            _ => Ok(None),
        }
    }

    fn jitter_seed(&self) -> Result<u64, Error> {
        if let Some(stored) = self.db.get(KEY_JITTER)? {
            return Ok(stored.parse().unwrap_or(0));
        }
        let seed = u64::try_from(crate::linkedin::now_ms()).unwrap_or(1);
        self.db.set(KEY_JITTER, &seed.to_string())?;
        Ok(seed)
    }

    fn check_in_due(&self, now: i64) -> Result<bool, Error> {
        let Some(seen) = self.db.get(KEY_SEEN)?.and_then(|value| value.parse().ok()) else {
            return Ok(false);
        };
        Ok(crate::sync::state::whole_days_between(seen, now)
            >= u32::try_from(CHECK_IN_DAYS).unwrap_or(30))
    }

    fn mark_check_in(&self) -> Result<(), Error> {
        let account = self.db.account()?;
        let (Some(origin), Some(user_id)) = (account.api_origin, account.user_id) else {
            return Ok(());
        };
        let Some(mut row) = connector_row(&self.db, &origin, &user_id, LINKEDIN)? else {
            return Ok(());
        };
        if row.session == "signed_in" {
            "check_in".clone_into(&mut row.session);
            crate::sync::state::upsert_connector(&self.db, &row)?;
            self.touch();
        }
        Ok(())
    }

    fn linkedin_connect_busy(&self) -> bool {
        let phase = self.linkedin_phase();
        phase == "waiting" || phase == "wrong_account" || phase == "elsewhere"
    }

    #[must_use]
    pub fn run_active(&self) -> bool {
        self.run
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .active()
    }

    /// Start one `LinkedIn` run op and return the dispatch body plus a reply waiter.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the run is not active or the envelope is invalid.
    pub fn begin_run_op(
        &self,
        op: crate::mailbox::OpKind,
        args: &serde_json::Value,
        now_ms: i64,
    ) -> Result<
        (
            String,
            tokio::sync::oneshot::Receiver<crate::mailbox::Accepted>,
        ),
        Error,
    > {
        crate::sync::linkedin_run::begin(&self.run, op, args, now_ms)
    }

    /// Route a connector reply to the active run. Returns true when a run owns the reply.
    pub fn accept_run_reply(&self, body: &str, now_ms: i64) -> bool {
        let accepted = crate::sync::linkedin_run::accept(&self.run, body, now_ms);
        self.note_seen_photo(crate::sync::linkedin_run::take_seen_photo(&self.run));
        accepted
    }

    pub fn expire_run_op(&self, request_id: &str, now_ms: i64) {
        crate::sync::linkedin_run::expire(&self.run, request_id, now_ms);
    }
}

fn backoff_holds(db: &crate::settings::Database, now: i64) -> Result<bool, Error> {
    let until = db
        .get(KEY_BACKOFF)?
        .and_then(|value| value.parse::<i64>().ok())
        .unwrap_or(0);
    Ok(until > now)
}
