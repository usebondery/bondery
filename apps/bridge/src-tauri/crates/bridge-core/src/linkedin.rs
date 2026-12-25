//! `LinkedIn` connect, session, baseline, and reconnect. No Bondery writes and no run lease.

use std::time::{SystemTime, UNIX_EPOCH};

use uuid::Uuid;

use crate::account::BridgeCore;
use crate::connector::Connector;
use crate::error::Error;
use crate::launch::{landing, ViewTarget};
use crate::mailbox::{reply_status, Accepted, Mailbox, OpKind};
use crate::navigation::{linkedin_navigation, Navigation};
use crate::photo::{delete_photo, PhotoOwner, PhotoSlot, SeenPhoto};
use crate::settings::Database;
use crate::sync::state::{connector_row, upsert_connector, ConnectorRow, LINKEDIN};

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ConnectAction {
    OpenWindow,
    OpenHidden,
    ShowWindow,
    CloseWindow,
    ClearStore,
    Eval(String),
    Navigate(String),
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ConnectUpdate {
    pub phase: String,
    pub actions: Vec<ConnectAction>,
    pub new_name: String,
    pub old_name: String,
    pub computer: String,
    /// Where the main window goes. Set only on the update that ends an attempt.
    pub landing: Option<ViewTarget>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ConnectPrompt {
    pub new_name: String,
    pub old_name: String,
    pub computer: String,
}

#[derive(Clone, Debug)]
struct Member {
    public_id: String,
    display_name: String,
}

struct Owner {
    origin: String,
    user_id: String,
}

#[derive(Debug)]
pub struct LinkedInFlow {
    phase: String,
    new_name: String,
    old_name: String,
    computer: String,
    pending_member: Option<Member>,
    run_id: Option<String>,
    mailbox: Mailbox,
    seen_photo: Option<SeenPhoto>,
}

impl LinkedInFlow {
    #[must_use]
    pub fn new() -> Self {
        Self {
            phase: "disclosure".to_owned(),
            new_name: String::new(),
            old_name: String::new(),
            computer: String::new(),
            pending_member: None,
            run_id: None,
            mailbox: Mailbox::default(),
            seen_photo: None,
        }
    }

    pub fn start(
        &mut self,
        db: &Database,
        elsewhere: Option<&str>,
        now_ms: i64,
    ) -> Result<ConnectUpdate, Error> {
        if !signed_in(db)? {
            self.set_phase("disclosure");
            return Ok(self.view(vec![]));
        }
        if self.phase == "waiting" {
            return Ok(self.view(vec![ConnectAction::OpenWindow, ConnectAction::ShowWindow]));
        }
        if self.phase == "wrong_account" {
            return Ok(self.view(vec![]));
        }
        if let Some(computer) = elsewhere.filter(|name| !name.is_empty()) {
            self.set_phase("elsewhere");
            computer.clone_into(&mut self.computer);
            return Ok(self.view(vec![]));
        }
        let connector = crate::connector::LinkedInConnector;
        if !crate::connector::policy_holds(&connector.policy())
            || connector.display_name().is_empty()
            || connector.profile_id().len() != 16
        {
            return Err(Error::Message(
                "LinkedIn connector policy is not usable.".to_owned(),
            ));
        }
        self.begin_attempt(now_ms);
        Ok(self.view(vec![ConnectAction::OpenWindow]))
    }

    pub fn confirm_here(&mut self, now_ms: i64) -> ConnectUpdate {
        self.computer.clear();
        self.begin_attempt(now_ms);
        self.view(vec![ConnectAction::OpenWindow])
    }

    pub fn page(&mut self, url: &str, now_ms: i64) -> Result<ConnectUpdate, Error> {
        if self.phase != "waiting" || self.mailbox.has_pending() {
            return Ok(self.view(vec![]));
        }
        match linkedin_navigation(url) {
            Navigation::Block => Ok(self.view(vec![])),
            Navigation::Show => Ok(self.view(vec![ConnectAction::ShowWindow])),
            Navigation::Allow => self.begin_op(OpKind::Session, now_ms),
        }
    }

    pub fn reply(
        &mut self,
        db: &Database,
        body: &str,
        now_ms: i64,
    ) -> Result<ConnectUpdate, Error> {
        let Ok(accepted) = self.mailbox.accept(body, now_ms) else {
            return Ok(self.view(vec![]));
        };
        match accepted {
            Accepted::Session {
                status,
                display_name,
                public_id,
                photo_url,
            } => {
                self.seen_photo = SeenPhoto::from_session(public_id.as_deref(), photo_url);
                self.on_session(db, &status, display_name, public_id, now_ms)
            }
            Accepted::Baseline {
                watermark_ms,
                recent_urns,
            } => self.on_baseline(db, watermark_ms, &recent_urns),
            Accepted::Failed { code } => self.on_failed(db, &code),
            Accepted::Discover { .. } | Accepted::Enrich { .. } => Ok(self.view(vec![])),
        }
    }

    pub fn deadline(
        &mut self,
        db: &Database,
        request_id: &str,
        now_ms: i64,
    ) -> Result<ConnectUpdate, Error> {
        if !self.mailbox.expire(request_id, now_ms) {
            return Ok(self.view(vec![]));
        }
        self.on_failed(db, "timeout")
    }

    pub fn switch(&mut self, db: &Database, now_ms: i64) -> Result<ConnectUpdate, Error> {
        let Some(member) = self.pending_member.clone() else {
            return Ok(self.view(vec![]));
        };
        if let Some(owner) = owner(db)? {
            if let Some(mut row) = connector_row(db, &owner.origin, &owner.user_id, LINKEDIN)? {
                if row.account_ref != member.public_id {
                    "not_connected".clone_into(&mut row.session);
                    row.watching = false;
                    upsert_connector(db, &row)?;
                    delete_photo(db, &linkedin_slot(&owner, row.account_ref))?;
                }
            }
        }
        self.set_phase("waiting");
        self.begin_op(OpKind::Baseline, now_ms)
    }

    pub fn stay(&mut self) -> ConnectUpdate {
        self.pending_member = None;
        self.new_name.clear();
        self.mailbox.clear();
        self.set_phase("waiting");
        self.view(vec![
            ConnectAction::ShowWindow,
            ConnectAction::Navigate(crate::connector::LinkedInConnector.session_url().to_owned()),
        ])
    }

    #[must_use]
    pub fn show(&self) -> ConnectUpdate {
        if self.phase == "waiting" || self.phase == "wrong_account" {
            self.view(vec![ConnectAction::ShowWindow])
        } else {
            self.view(vec![])
        }
    }

    pub fn cancel(&mut self) -> ConnectUpdate {
        if self.phase != "waiting" && self.phase != "elsewhere" {
            return self.view(vec![]);
        }
        self.set_phase("closed");
        self.mailbox.clear();
        self.pending_member = None;
        self.view(vec![ConnectAction::CloseWindow])
    }

    pub fn closed(&mut self) -> ConnectUpdate {
        if self.phase != "waiting" {
            return self.view(vec![]);
        }
        self.set_phase("closed");
        self.mailbox.clear();
        self.pending_member = None;
        self.view(vec![])
    }

    pub fn disconnect(&mut self, db: &Database) -> Result<ConnectUpdate, Error> {
        db.set_linkedin_deferred(false)?;
        if let Some(owner) = owner(db)? {
            if let Some(mut row) = connector_row(db, &owner.origin, &owner.user_id, LINKEDIN)? {
                "not_connected".clone_into(&mut row.session);
                row.watching = false;
                upsert_connector(db, &row)?;
                delete_photo(db, &linkedin_slot(&owner, row.account_ref))?;
            }
        }
        self.seen_photo = None;
        self.set_phase("disclosure");
        self.mailbox.clear();
        self.pending_member = None;
        self.new_name.clear();
        self.old_name.clear();
        Ok(self.view(vec![ConnectAction::CloseWindow, ConnectAction::ClearStore]))
    }

    fn on_session(
        &mut self,
        db: &Database,
        status: &str,
        display_name: Option<String>,
        public_id: Option<String>,
        now_ms: i64,
    ) -> Result<ConnectUpdate, Error> {
        if status != "signed_in" {
            return Ok(self.on_unsigned(status));
        }
        let Some(public_id) = public_id.filter(|value| !value.is_empty()) else {
            return Ok(self.view(vec![]));
        };
        let display_name = display_name.unwrap_or_default();
        let current = match owner(db)? {
            Some(owner) => connector_row(db, &owner.origin, &owner.user_id, LINKEDIN)?,
            None => None,
        };
        if let Some(existing) = current.as_ref() {
            if existing.account_ref != public_id && !existing.account_ref.is_empty() {
                return Ok(self.ask_switch(existing, public_id, display_name));
            }
            if existing.account_ref == public_id && existing.watermark_ms.is_some() {
                return self.keep_watermark(db, existing, &public_id, &display_name);
            }
        }
        self.pending_member = Some(Member {
            public_id,
            display_name,
        });
        self.begin_op(OpKind::Baseline, now_ms)
    }

    fn on_unsigned(&mut self, status: &str) -> ConnectUpdate {
        if status == "restricted" {
            self.set_phase("closed");
            self.view(vec![ConnectAction::CloseWindow])
        } else {
            self.set_phase("waiting");
            self.view(vec![ConnectAction::ShowWindow])
        }
    }

    fn ask_switch(
        &mut self,
        existing: &ConnectorRow,
        public_id: String,
        display_name: String,
    ) -> ConnectUpdate {
        self.pending_member = Some(Member {
            public_id,
            display_name: display_name.clone(),
        });
        self.old_name = existing
            .account_label
            .clone()
            .filter(|label| !label.is_empty())
            .unwrap_or_else(|| existing.account_ref.clone());
        self.new_name = display_name;
        self.set_phase("wrong_account");
        self.view(vec![])
    }

    fn keep_watermark(
        &mut self,
        db: &Database,
        existing: &ConnectorRow,
        public_id: &str,
        display_name: &str,
    ) -> Result<ConnectUpdate, Error> {
        store(
            db,
            public_id,
            display_name,
            existing.watermark_ms,
            &existing.recent_urns,
            "signed_in",
            true,
        )?;
        self.set_phase("connected");
        self.pending_member = None;
        Ok(self.view(vec![ConnectAction::CloseWindow]))
    }

    fn on_baseline(
        &mut self,
        db: &Database,
        watermark_ms: Option<i64>,
        recent_urns: &[String],
    ) -> Result<ConnectUpdate, Error> {
        let Some(member) = self.pending_member.clone() else {
            return Ok(self.view(vec![]));
        };
        let urns = serde_json::to_string(recent_urns)?;
        store(
            db,
            &member.public_id,
            &member.display_name,
            watermark_ms,
            &urns,
            "signed_in",
            true,
        )?;
        self.pending_member = None;
        self.set_phase("connected");
        Ok(self.view(vec![ConnectAction::CloseWindow]))
    }

    fn on_failed(&mut self, db: &Database, code: &str) -> Result<ConnectUpdate, Error> {
        let status = reply_status(code);
        if let Some(member) = self.pending_member.clone() {
            let previous = match owner(db)? {
                Some(owner) => connector_row(db, &owner.origin, &owner.user_id, LINKEDIN)?
                    .filter(|row| row.account_ref == member.public_id),
                None => None,
            };
            store(
                db,
                &member.public_id,
                &member.display_name,
                previous.as_ref().and_then(|row| row.watermark_ms),
                previous
                    .as_ref()
                    .map_or("[]", |row| row.recent_urns.as_str()),
                status,
                false,
            )?;
        }
        self.pending_member = None;
        self.set_phase("closed");
        Ok(self.view(vec![ConnectAction::CloseWindow]))
    }

    fn begin_attempt(&mut self, _now_ms: i64) {
        self.set_phase("waiting");
        self.run_id = Some(Uuid::now_v7().to_string());
        self.mailbox.clear();
        self.pending_member = None;
        self.new_name.clear();
        self.old_name.clear();
    }

    fn begin_op(&mut self, op: OpKind, now_ms: i64) -> Result<ConnectUpdate, Error> {
        let run_id = self
            .run_id
            .clone()
            .unwrap_or_else(|| Uuid::now_v7().to_string());
        self.run_id = Some(run_id.clone());
        let request_id = Uuid::now_v7().to_string();
        let body = envelope(op_name(op), &run_id, &request_id)?;
        self.mailbox.begin(run_id, request_id, op, now_ms);
        Ok(self.view(vec![ConnectAction::Eval(body)]))
    }

    fn set_phase(&mut self, phase: &str) {
        phase.clone_into(&mut self.phase);
    }

    fn view(&self, actions: Vec<ConnectAction>) -> ConnectUpdate {
        ConnectUpdate {
            phase: self.phase.clone(),
            actions,
            new_name: self.new_name.clone(),
            old_name: self.old_name.clone(),
            computer: self.computer.clone(),
            landing: None,
        }
    }
}

impl Default for LinkedInFlow {
    fn default() -> Self {
        Self::new()
    }
}

const fn op_name(op: OpKind) -> &'static str {
    match op {
        OpKind::Session => "session",
        OpKind::Baseline => "baseline",
        OpKind::Discover => "discover",
        OpKind::Enrich => "enrich",
    }
}

fn envelope(op: &str, run_id: &str, request_id: &str) -> Result<String, Error> {
    let value = serde_json::json!({
        "args": {},
        "op": op,
        "requestId": request_id,
        "runId": run_id,
        "v": 1
    });
    let _: crate::schemas::bridge_dispatch::BridgeDispatch = serde_json::from_value(value.clone())?;
    Ok(value.to_string())
}

fn linkedin_slot(owner: &Owner, account_ref: String) -> PhotoSlot {
    PhotoSlot {
        api_origin: owner.origin.clone(),
        user_id: owner.user_id.clone(),
        owner: PhotoOwner::LinkedIn,
        account_ref,
    }
}

fn signed_in(db: &Database) -> Result<bool, Error> {
    Ok(db.account()?.signed_in)
}

fn owner(db: &Database) -> Result<Option<Owner>, Error> {
    let account = db.account()?;
    match (account.signed_in, account.api_origin, account.user_id) {
        (true, Some(origin), Some(user_id)) if !origin.is_empty() && !user_id.is_empty() => {
            Ok(Some(Owner { origin, user_id }))
        }
        _ => Ok(None),
    }
}

fn store(
    db: &Database,
    public_id: &str,
    label: &str,
    watermark_ms: Option<i64>,
    recent_urns: &str,
    session: &str,
    watching: bool,
) -> Result<(), Error> {
    let Some(owner) = owner(db)? else {
        return Err(Error::Message(
            "Sign in to Bondery before connecting LinkedIn.".to_owned(),
        ));
    };
    let previous = connector_row(db, &owner.origin, &owner.user_id, LINKEDIN)?
        .filter(|row| row.account_ref == public_id);
    upsert_connector(
        db,
        &ConnectorRow {
            api_origin: owner.origin,
            user_id: owner.user_id,
            connector: LINKEDIN.to_owned(),
            account_ref: public_id.to_owned(),
            account_label: Some(label.to_owned()).filter(|value| !value.is_empty()),
            watermark_ms,
            recent_urns: if recent_urns.is_empty() {
                "[]".to_owned()
            } else {
                recent_urns.to_owned()
            },
            session: session.to_owned(),
            last_success_at: previous.as_ref().and_then(|row| row.last_success_at),
            throttle_day: previous.as_ref().and_then(|row| row.throttle_day.clone()),
            throttle_streak: previous.as_ref().map_or(0, |row| row.throttle_streak),
            watching,
        },
    )
}

#[must_use]
pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| {
            i64::try_from(duration.as_millis()).unwrap_or(i64::MAX)
        })
}

#[must_use]
pub fn other_linkedin_computer(body: &str, this_computer: &str) -> Option<String> {
    let parsed: crate::schemas::bridge_heartbeat_response::BridgeHeartbeatResponse =
        serde_json::from_str(body).ok()?;
    let value = serde_json::to_value(parsed).ok()?;
    let name = value
        .pointer("/connectors/linkedin/lastRunDeviceName")?
        .as_str()?;
    if name.is_empty() || name == this_computer {
        None
    } else {
        Some(name.to_owned())
    }
}

fn heartbeat_next_allowed(body: &str) -> Option<i64> {
    let parsed: crate::schemas::bridge_heartbeat_response::BridgeHeartbeatResponse =
        serde_json::from_str(body).ok()?;
    let value = serde_json::to_value(parsed).ok()?;
    let raw = value
        .pointer("/connectors/linkedin/nextAllowedAt")?
        .as_str()?;
    raw.parse::<jiff::Timestamp>()
        .ok()
        .map(jiff::Timestamp::as_second)
}

fn lock<T>(mutex: &std::sync::Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

impl BridgeCore {
    pub fn apply_heartbeat(&self, body: &str) {
        let name = other_linkedin_computer(body, self.computer_name());
        let next = heartbeat_next_allowed(body);
        let mut live = lock(&self.live);
        let before = live.clone();
        if let Some(computer) = name {
            live.synced_elsewhere = true;
            live.elsewhere_computer = computer;
        } else {
            live.synced_elsewhere = false;
            live.elsewhere_computer.clear();
        }
        live.next_allowed_at = next;
        live.lease_allows_sync = next.is_none_or(|at| now_ms() / 1000 >= at);
        let changed = *live != before;
        drop(live);
        if changed {
            self.touch();
        }
    }

    pub(crate) fn linkedin_phase(&self) -> String {
        lock(&self.linkedin).phase.clone()
    }

    pub(crate) fn linkedin_prompt(&self) -> ConnectPrompt {
        let flow = lock(&self.linkedin);
        ConnectPrompt {
            new_name: flow.new_name.clone(),
            old_name: flow.old_name.clone(),
            computer: flow.computer.clone(),
        }
    }

    /// Start the `LinkedIn` connect flow.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the account row cannot be read or the connector policy is unusable.
    pub fn linkedin_start(&self, now_ms: i64) -> Result<ConnectUpdate, Error> {
        let elsewhere = {
            let live = lock(&self.live);
            live.synced_elsewhere
                .then(|| live.elsewhere_computer.clone())
                .filter(|name| !name.is_empty())
        };
        self.flow_try(|flow| flow.start(&self.db, elsewhere.as_deref(), now_ms))
    }

    #[must_use]
    pub fn linkedin_confirm_here(&self, now_ms: i64) -> ConnectUpdate {
        self.flow(|flow| flow.confirm_here(now_ms))
    }

    /// Handle a `LinkedIn` page load during connect.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when a dispatch envelope cannot be built.
    pub fn linkedin_page(&self, url: &str, now_ms: i64) -> Result<ConnectUpdate, Error> {
        self.flow_try(|flow| flow.page(url, now_ms))
    }

    /// Accept one connector reply.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when connector state cannot be stored.
    pub fn linkedin_reply(&self, body: &str, now_ms: i64) -> Result<ConnectUpdate, Error> {
        let update = self.flow_try(|flow| flow.reply(&self.db, body, now_ms));
        let seen = lock(&self.linkedin).seen_photo.take();
        self.note_seen_photo(seen);
        update
    }

    /// Fail the outstanding request when its deadline has passed.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when connector state cannot be stored.
    pub fn linkedin_deadline(&self, request_id: &str, now_ms: i64) -> Result<ConnectUpdate, Error> {
        self.flow_try(|flow| flow.deadline(&self.db, request_id, now_ms))
    }

    /// Switch to the `LinkedIn` account that just signed in.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when connector state cannot be stored or a dispatch envelope cannot be built.
    pub fn linkedin_switch(&self, now_ms: i64) -> Result<ConnectUpdate, Error> {
        self.flow_try(|flow| flow.switch(&self.db, now_ms))
    }

    #[must_use]
    pub fn linkedin_stay(&self) -> ConnectUpdate {
        self.flow(LinkedInFlow::stay)
    }

    #[must_use]
    pub fn linkedin_show(&self) -> ConnectUpdate {
        self.flow(|flow| flow.show())
    }

    #[must_use]
    pub fn linkedin_cancel(&self) -> ConnectUpdate {
        self.flow(LinkedInFlow::cancel)
    }

    #[must_use]
    pub fn linkedin_closed(&self) -> ConnectUpdate {
        self.flow(LinkedInFlow::closed)
    }

    /// Disconnect `LinkedIn` on this computer and keep the watermark for the same account.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when connector state cannot be stored.
    pub fn disconnect_linkedin(&self) -> Result<ConnectUpdate, Error> {
        let update = self.flow_try(|flow| flow.disconnect(&self.db))?;
        // The connector row changed even when the flow was already at the disclosure.
        self.touch();
        Ok(update)
    }

    /// Run one flow step and report a phase change to the rest of the app.
    fn flow_try(
        &self,
        step: impl FnOnce(&mut LinkedInFlow) -> Result<ConnectUpdate, Error>,
    ) -> Result<ConnectUpdate, Error> {
        let mut flow = lock(&self.linkedin);
        let before = flow.phase.clone();
        let result = step(&mut flow);
        let moved = flow.phase != before;
        drop(flow);
        match result {
            Ok(mut update) => {
                if moved {
                    self.settle(&mut update);
                }
                Ok(update)
            }
            Err(error) => {
                if moved {
                    self.touch();
                }
                Err(error)
            }
        }
    }

    /// [`Self::flow_try`] for a step that cannot fail.
    fn flow(&self, step: impl FnOnce(&mut LinkedInFlow) -> ConnectUpdate) -> ConnectUpdate {
        let mut flow = lock(&self.linkedin);
        let before = flow.phase.clone();
        let mut update = step(&mut flow);
        let moved = flow.phase != before;
        drop(flow);
        if moved {
            self.settle(&mut update);
        }
        update
    }

    /// The flow entered a new phase: store what follows from it, then announce it.
    fn settle(&self, update: &mut ConnectUpdate) {
        if update.phase == "connected" {
            let mut live = lock(&self.live);
            live.synced_elsewhere = false;
            live.elsewhere_computer.clear();
            drop(live);
            if let Err(error) = self.note_linkedin_seen(now_ms() / 1000) {
                log::warn!("linkedin seen: {}", error.code());
            }
        }
        let setup_done = self.db.setup_done().unwrap_or_else(|error| {
            log::warn!("read setup state: {}", error.code());
            false
        });
        update.landing = landing(&update.phase, setup_done);
        self.touch();
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::account::{CoreConfig, MemorySecretStore};
    use crate::connector::clear_connector_dir;
    use crate::error::Error;
    use crate::mailbox::OP_DEADLINE_MS;
    use crate::settings::{Database, SessionWrite};
    use crate::sync::state::{upsert_connector, ConnectorRow, LINKEDIN};

    fn drive(host: &mut FakeHost, update: ConnectUpdate) {
        for action in update.actions {
            match action {
                ConnectAction::OpenWindow | ConnectAction::OpenHidden => {
                    host.events.push("open".to_owned());
                }
                ConnectAction::ShowWindow => host.events.push("show".to_owned()),
                ConnectAction::CloseWindow => host.events.push("close".to_owned()),
                ConnectAction::ClearStore => host.events.push("clear".to_owned()),
                ConnectAction::Eval(body) => host.events.push(format!("eval:{body}")),
                ConnectAction::Navigate(url) => host.events.push(format!("navigate:{url}")),
            }
        }
        host.phase = update.phase;
        host.new_name = update.new_name;
        host.old_name = update.old_name;
        host.computer = update.computer;
    }

    struct FakeHost {
        events: Vec<String>,
        phase: String,
        new_name: String,
        old_name: String,
        computer: String,
    }

    impl FakeHost {
        fn new() -> Self {
            Self {
                events: Vec::new(),
                phase: String::new(),
                new_name: String::new(),
                old_name: String::new(),
                computer: String::new(),
            }
        }

        fn ops(&self) -> Vec<String> {
            self.events
                .iter()
                .filter_map(|event| event.strip_prefix("eval:"))
                .filter_map(|json| {
                    serde_json::from_str::<serde_json::Value>(json)
                        .ok()?
                        .get("op")?
                        .as_str()
                        .map(str::to_owned)
                })
                .collect()
        }

        fn last_eval(&self) -> serde_json::Value {
            let json = self
                .events
                .iter()
                .rev()
                .find_map(|event| event.strip_prefix("eval:"))
                .expect("eval");
            serde_json::from_str(json).expect("eval json")
        }
    }

    fn session_reply(eval: &serde_json::Value, name: &str, public_id: &str) -> String {
        let request_id = eval["requestId"].as_str().unwrap();
        let run_id = eval["runId"].as_str().unwrap();
        format!(
            r#"{{"ok":true,"requestId":"{request_id}","result":{{"displayName":"{name}","photoUrl":null,"publicIdentifier":"{public_id}","status":"signed_in"}},"runId":"{run_id}","v":1}}"#
        )
    }

    fn baseline_reply(eval: &serde_json::Value, watermark: i64) -> String {
        let request_id = eval["requestId"].as_str().unwrap();
        let run_id = eval["runId"].as_str().unwrap();
        format!(
            r#"{{"ok":true,"requestId":"{request_id}","result":{{"recentUrns":["urn:li:fsd_connection:1"],"watermarkMs":{watermark}}},"runId":"{run_id}","v":1}}"#
        )
    }

    fn error_reply(eval: &serde_json::Value, code: &str) -> String {
        let request_id = eval["requestId"].as_str().unwrap();
        let run_id = eval["runId"].as_str().unwrap();
        format!(
            r#"{{"ok":false,"error":{{"code":"{code}","message":"Sign in"}},"requestId":"{request_id}","runId":"{run_id}","v":1}}"#
        )
    }

    fn open_db() -> Database {
        let dir = std::env::temp_dir().join(format!("bridge-li-{}", Uuid::now_v7()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = Database::open(&dir.join("bridge.sqlite")).unwrap();
        db.save_session(&SessionWrite {
            signed_in: true,
            user_id: "user-1".to_owned(),
            display_name: "Ada Lovelace".to_owned(),
            email: "ada@example.com".to_owned(),
            picture: None,
            server_address: "https://usebondery.com".to_owned(),
            api_origin: "https://api.usebondery.com".to_owned(),
            supports_sync: true,
            token_endpoint: "https://api.usebondery.com/token".to_owned(),
            revocation_endpoint: "https://api.usebondery.com/revoke".to_owned(),
            client_id: "bondery-bridge".to_owned(),
            resource: "https://api.usebondery.com".to_owned(),
            issuer: "https://api.usebondery.com".to_owned(),
        })
        .unwrap();
        db
    }

    fn seed(db: &Database, public_id: &str, label: &str, watermark: Option<i64>, session: &str) {
        upsert_connector(
            db,
            &ConnectorRow {
                api_origin: "https://api.usebondery.com".to_owned(),
                user_id: "user-1".to_owned(),
                connector: LINKEDIN.to_owned(),
                account_ref: public_id.to_owned(),
                account_label: Some(label.to_owned()),
                watermark_ms: watermark,
                recent_urns: "[]".to_owned(),
                session: session.to_owned(),
                last_success_at: None,
                throttle_day: None,
                throttle_streak: 0,
                watching: session != "not_connected",
            },
        )
        .unwrap();
    }

    fn row(db: &Database) -> Option<ConnectorRow> {
        connector_row(db, "https://api.usebondery.com", "user-1", LINKEDIN).unwrap()
    }

    fn runs(db: &Database) -> i64 {
        db.with(|conn| {
            conn.query_row("SELECT COUNT(*) FROM sync_run", [], |row| row.get(0))
                .map_err(Error::from)
        })
        .unwrap()
    }

    #[test]
    fn baseline_is_one_request_and_writes_nothing_to_bondery() {
        let db = open_db();
        let mut flow = LinkedInFlow::new();
        let mut host = FakeHost::new();
        drive(&mut host, flow.start(&db, None, 0).unwrap());
        drive(
            &mut host,
            flow.page("https://www.linkedin.com/login", 0).unwrap(),
        );
        drive(
            &mut host,
            flow.page("https://www.linkedin.com/feed/", 0).unwrap(),
        );
        let session = session_reply(&host.last_eval(), "Sam Example", "sam-example");
        drive(&mut host, flow.reply(&db, &session, 1).unwrap());
        let baseline = baseline_reply(&host.last_eval(), 1_700_000_000_000);
        drive(&mut host, flow.reply(&db, &baseline, 2).unwrap());
        assert_eq!(host.ops(), ["session", "baseline"]);
        assert_eq!(host.phase, "connected");
        assert!(host.events.iter().any(|event| event == "close"));
        assert_eq!(runs(&db), 0);
        let stored = row(&db).unwrap();
        assert_eq!(stored.watermark_ms, Some(1_700_000_000_000));
        assert!(stored.watching);
        assert_eq!(stored.session, "signed_in");
        assert_eq!(stored.account_ref, "sam-example");
    }

    #[test]
    fn the_same_account_keeps_its_watermark() {
        let db = open_db();
        seed(&db, "sam-example", "Sam Example", Some(42), "not_connected");
        let mut flow = LinkedInFlow::new();
        let mut host = FakeHost::new();
        drive(&mut host, flow.start(&db, None, 0).unwrap());
        drive(
            &mut host,
            flow.page("https://www.linkedin.com/feed/", 0).unwrap(),
        );
        let session = session_reply(&host.last_eval(), "Sam Example", "sam-example");
        drive(&mut host, flow.reply(&db, &session, 1).unwrap());
        assert_eq!(host.ops(), ["session"]);
        assert_eq!(host.phase, "connected");
        let stored = row(&db).unwrap();
        assert_eq!(stored.watermark_ms, Some(42));
        assert!(stored.watching);
        assert_eq!(stored.session, "signed_in");
    }

    #[test]
    fn a_different_account_asks_before_a_new_baseline() {
        let db = open_db();
        seed(&db, "ada", "Ada Lovelace", Some(42), "not_connected");
        let mut flow = LinkedInFlow::new();
        let mut host = FakeHost::new();
        drive(&mut host, flow.start(&db, None, 0).unwrap());
        drive(
            &mut host,
            flow.page("https://www.linkedin.com/feed/", 0).unwrap(),
        );
        let session = session_reply(&host.last_eval(), "Grace Hopper", "grace");
        drive(&mut host, flow.reply(&db, &session, 1).unwrap());
        assert_eq!(host.phase, "wrong_account");
        assert_eq!(host.new_name, "Grace Hopper");
        assert_eq!(host.old_name, "Ada Lovelace");
        assert_eq!(host.ops(), ["session"]);
        assert_eq!(row(&db).unwrap().watermark_ms, Some(42));

        drive(&mut host, flow.stay());
        assert!(host
            .events
            .iter()
            .any(|event| event.starts_with("navigate:")));
        assert_eq!(row(&db).unwrap().account_ref, "ada");

        let mut flow = LinkedInFlow::new();
        let mut host = FakeHost::new();
        drive(&mut host, flow.start(&db, None, 0).unwrap());
        drive(
            &mut host,
            flow.page("https://www.linkedin.com/feed/", 0).unwrap(),
        );
        let session = session_reply(&host.last_eval(), "Grace Hopper", "grace");
        drive(&mut host, flow.reply(&db, &session, 1).unwrap());
        drive(&mut host, flow.switch(&db, 2).unwrap());
        let baseline = baseline_reply(&host.last_eval(), 99);
        drive(&mut host, flow.reply(&db, &baseline, 3).unwrap());
        assert_eq!(host.phase, "connected");
        let current = row(&db).unwrap();
        assert_eq!(current.account_ref, "grace");
        assert_eq!(current.watermark_ms, Some(99));
        assert!(current.watching);
        let old: Option<i64> = db
            .with(|conn| {
                conn.query_row(
                    "SELECT watermark_ms FROM connector_state WHERE account_ref = 'ada'",
                    [],
                    |row| row.get(0),
                )
                .map_err(Error::from)
            })
            .unwrap();
        assert_eq!(old, Some(42));
    }

    #[test]
    fn a_second_computer_asks_before_the_window_opens() {
        let db = open_db();
        let mut flow = LinkedInFlow::new();
        let mut host = FakeHost::new();
        drive(&mut host, flow.start(&db, Some("Studio"), 0).unwrap());
        assert_eq!(host.phase, "elsewhere");
        assert_eq!(host.computer, "Studio");
        assert_eq!(host.events, [] as [String; 0]);
        drive(&mut host, flow.confirm_here(1));
        assert_eq!(host.phase, "waiting");
        assert_eq!(host.events, ["open"]);
    }

    #[test]
    fn disconnect_clears_the_session_and_keeps_the_watermark() {
        let db = open_db();
        seed(&db, "sam-example", "Sam Example", Some(42), "signed_in");
        let mut flow = LinkedInFlow::new();
        let mut host = FakeHost::new();
        drive(&mut host, flow.disconnect(&db).unwrap());
        assert!(host.events.contains(&"clear".to_owned()));
        let stored = row(&db).unwrap();
        assert_eq!(stored.session, "not_connected");
        assert!(!stored.watching);
        assert_eq!(stored.watermark_ms, Some(42));
        assert_eq!(stored.account_ref, "sam-example");
    }

    #[test]
    fn closing_the_window_cancels_without_a_write() {
        let db = open_db();
        let mut flow = LinkedInFlow::new();
        let mut host = FakeHost::new();
        drive(&mut host, flow.start(&db, None, 0).unwrap());
        drive(&mut host, flow.closed());
        assert_eq!(host.phase, "closed");
        assert!(row(&db).is_none());
    }

    #[test]
    fn auth_required_maps_onto_the_connector_status() {
        let db = open_db();
        let mut flow = LinkedInFlow::new();
        let mut host = FakeHost::new();
        drive(&mut host, flow.start(&db, None, 0).unwrap());
        drive(
            &mut host,
            flow.page("https://www.linkedin.com/feed/", 0).unwrap(),
        );
        let session = session_reply(&host.last_eval(), "Sam Example", "sam-example");
        drive(&mut host, flow.reply(&db, &session, 1).unwrap());
        let failed = error_reply(&host.last_eval(), "auth-required");
        drive(&mut host, flow.reply(&db, &failed, 2).unwrap());
        let stored = row(&db).unwrap();
        assert_eq!(stored.session, "auth_required");
        assert!(!stored.watching);
        assert!(stored.watermark_ms.is_none());
    }

    #[test]
    fn a_missed_deadline_closes_without_a_write() {
        let db = open_db();
        let mut flow = LinkedInFlow::new();
        let mut host = FakeHost::new();
        drive(&mut host, flow.start(&db, None, 0).unwrap());
        drive(
            &mut host,
            flow.page("https://www.linkedin.com/feed/", 0).unwrap(),
        );
        let request_id = host.last_eval()["requestId"].as_str().unwrap().to_owned();
        drive(
            &mut host,
            flow.deadline(&db, &request_id, OP_DEADLINE_MS).unwrap(),
        );
        assert_eq!(host.phase, "closed");
        assert!(row(&db).is_none());
    }

    #[test]
    fn heartbeat_names_the_other_computer() {
        let path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("fixtures/bridge-heartbeat-response.json");
        let body = std::fs::read_to_string(path).unwrap();
        assert_eq!(
            other_linkedin_computer(&body, "Laptop").as_deref(),
            Some("Studio")
        );
        assert_eq!(other_linkedin_computer(&body, "Studio"), None);

        let dir = std::env::temp_dir().join(format!("bridge-li-core-{}", Uuid::now_v7()));
        std::fs::create_dir_all(&dir).unwrap();
        let core = BridgeCore::open_with(
            &dir,
            CoreConfig {
                default_server: "https://app.example.test".to_owned(),
                version: "0.1.0".to_owned(),
                platform: None,
                computer_name: "Laptop".to_owned(),
            },
            Arc::new(MemorySecretStore::new()),
            Arc::new(|_| Ok(())),
        )
        .unwrap();
        core.db
            .save_session(&SessionWrite {
                signed_in: true,
                user_id: "user-1".to_owned(),
                display_name: "Ada".to_owned(),
                email: "ada@example.com".to_owned(),
                picture: None,
                server_address: "https://usebondery.com".to_owned(),
                api_origin: "https://api.usebondery.com".to_owned(),
                supports_sync: true,
                token_endpoint: "https://api.usebondery.com/token".to_owned(),
                revocation_endpoint: "https://api.usebondery.com/revoke".to_owned(),
                client_id: "bondery-bridge".to_owned(),
                resource: "https://api.usebondery.com".to_owned(),
                issuer: "https://api.usebondery.com".to_owned(),
            })
            .unwrap();
        core.apply_heartbeat(&body);
        let update = core.linkedin_start(0).unwrap();
        assert_eq!(update.phase, "elsewhere");
        assert_eq!(update.computer, "Studio");
        assert_eq!(update.actions, [] as [ConnectAction; 0]);
        clear_connector_dir(&dir).ok();
    }
}
