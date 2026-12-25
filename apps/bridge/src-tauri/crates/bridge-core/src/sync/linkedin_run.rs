//! Dispatch `LinkedIn` run ops and wait for the matching reply.

use std::sync::Mutex;

use tokio::sync::oneshot;
use uuid::Uuid;

use crate::error::Error;
use crate::mailbox::{Accepted, Mailbox, OpKind, RUN_OP_DEADLINE_MS};
use crate::photo::SeenPhoto;
use crate::sync::run::{ConnectionItem, DiscoverResult, DiscoverStop, EnrichOutcome, SessionState};

pub struct RunBridge {
    active: bool,
    run_id: Option<String>,
    mailbox: Mailbox,
    waiter: Option<oneshot::Sender<Accepted>>,
    seen_photo: Option<SeenPhoto>,
}

impl RunBridge {
    #[must_use]
    pub fn new() -> Self {
        Self {
            active: false,
            run_id: None,
            mailbox: Mailbox::default(),
            waiter: None,
            seen_photo: None,
        }
    }

    #[must_use]
    pub const fn active(&self) -> bool {
        self.active
    }
}

impl Default for RunBridge {
    fn default() -> Self {
        Self::new()
    }
}

pub fn start(bridge: &Mutex<RunBridge>) {
    let mut run = lock(bridge);
    run.active = true;
    run.run_id = Some(Uuid::now_v7().to_string());
    run.mailbox.clear();
    run.waiter = None;
}

pub fn stop(bridge: &Mutex<RunBridge>) {
    let mut run = lock(bridge);
    run.active = false;
    run.run_id = None;
    run.mailbox.clear();
    run.waiter = None;
}

pub fn begin(
    bridge: &Mutex<RunBridge>,
    op: OpKind,
    args: &serde_json::Value,
    now_ms: i64,
) -> Result<(String, oneshot::Receiver<Accepted>), Error> {
    let mut run = lock(bridge);
    let run_id = run
        .run_id
        .clone()
        .ok_or_else(|| Error::Message("LinkedIn run is not active.".to_owned()))?;
    let request_id = Uuid::now_v7().to_string();
    let body = envelope(op_name(op), &run_id, &request_id, args)?;
    run.mailbox
        .begin_until(run_id, request_id, op, now_ms, RUN_OP_DEADLINE_MS);
    let (tx, rx) = oneshot::channel();
    run.waiter = Some(tx);
    drop(run);
    Ok((body, rx))
}

pub fn accept(bridge: &Mutex<RunBridge>, body: &str, now_ms: i64) -> bool {
    let mut run = lock(bridge);
    if !run.active {
        drop(run);
        return false;
    }
    let accepted = run.mailbox.accept(body, now_ms);
    let waiter = run.waiter.take();
    drop(run);
    match accepted {
        Ok(value) => {
            if let Accepted::Session {
                public_id,
                photo_url,
                ..
            } = &value
            {
                lock(bridge).seen_photo =
                    SeenPhoto::from_session(public_id.as_deref(), photo_url.clone());
            }
            if let Some(waiter) = waiter {
                let _sent = waiter.send(value);
            }
            true
        }
        Err(_reject) => true,
    }
}

pub fn expire(bridge: &Mutex<RunBridge>, request_id: &str, now_ms: i64) {
    let mut run = lock(bridge);
    if !run.active || !run.mailbox.expire(request_id, now_ms) {
        return;
    }
    if let Some(waiter) = run.waiter.take() {
        let _sent = waiter.send(Accepted::Failed {
            code: "timeout".to_owned(),
        });
    }
}

/// The picture of the last session reply of a run, once.
pub fn take_seen_photo(bridge: &Mutex<RunBridge>) -> Option<SeenPhoto> {
    lock(bridge).seen_photo.take()
}

#[must_use]
pub fn session_from(accepted: Accepted) -> SessionState {
    match accepted {
        Accepted::Session { status, .. } => match status.as_str() {
            "signed_in" => SessionState::SignedIn,
            "challenge" => SessionState::Challenge,
            "restricted" => SessionState::Restricted,
            _ => SessionState::SignedOut,
        },
        Accepted::Failed { code } if code == "restricted" => SessionState::Restricted,
        _ => SessionState::SignedOut,
    }
}

/// Map a discover reply onto the run-machine result.
///
/// # Errors
///
/// Returns [`Error`] when the discover payload cannot be read.
pub fn discover_from(accepted: Accepted) -> Result<DiscoverResult, Error> {
    match accepted {
        Accepted::Discover { result } => parse_discover(&result),
        Accepted::Failed { code } if code == "throttled" => Ok(DiscoverResult {
            connections: Vec::new(),
            recent_urns: Vec::new(),
            stop_reason: DiscoverStop::Throttled,
            watermark_ms: None,
        }),
        Accepted::Failed { code } if code == "auth-required" || code == "auth_required" => {
            Ok(DiscoverResult {
                connections: Vec::new(),
                recent_urns: Vec::new(),
                stop_reason: DiscoverStop::AuthRequired,
                watermark_ms: None,
            })
        }
        _ => Err(Error::Message("LinkedIn discover failed.".to_owned())),
    }
}

#[must_use]
pub fn enrich_from(accepted: Accepted) -> EnrichOutcome {
    match accepted {
        Accepted::Enrich { result } => EnrichOutcome::Ok(result),
        Accepted::Failed { code } => match code.as_str() {
            "throttled" => EnrichOutcome::Throttled,
            "auth-required" | "auth_required" => EnrichOutcome::AuthRequired,
            "restricted" => EnrichOutcome::Restricted,
            _ => EnrichOutcome::Failed,
        },
        _ => EnrichOutcome::Failed,
    }
}

fn parse_discover(result: &serde_json::Value) -> Result<DiscoverResult, Error> {
    let connections = result
        .get("connections")
        .and_then(serde_json::Value::as_array)
        .ok_or_else(|| Error::Message("LinkedIn discover failed.".to_owned()))?;
    let mut items = Vec::with_capacity(connections.len());
    for item in connections {
        items.push(connection_item(item)?);
    }
    let urns = result
        .get("recentUrns")
        .and_then(serde_json::Value::as_array)
        .ok_or_else(|| Error::Message("LinkedIn discover failed.".to_owned()))?;
    let mut recent_urns = Vec::with_capacity(urns.len());
    for urn in urns {
        recent_urns.push(
            urn.as_str()
                .ok_or_else(|| Error::Message("LinkedIn discover failed.".to_owned()))?
                .to_owned(),
        );
    }
    let stop = result
        .get("stopReason")
        .and_then(serde_json::Value::as_str)
        .ok_or_else(|| Error::Message("LinkedIn discover failed.".to_owned()))?;
    let watermark_ms = match result.get("watermarkMs") {
        Some(serde_json::Value::Null) | None => None,
        Some(value) => value.as_i64(),
    };
    Ok(DiscoverResult {
        connections: items,
        recent_urns,
        stop_reason: stop_from(stop),
        watermark_ms,
    })
}

fn connection_item(item: &serde_json::Value) -> Result<ConnectionItem, Error> {
    Ok(ConnectionItem {
        connected_at: text(item, "connectedAt")?,
        first_name: text(item, "firstName")?,
        handle: text(item, "handle")?,
        headline: item
            .get("headline")
            .and_then(serde_json::Value::as_str)
            .map(str::to_owned),
        last_name: text(item, "lastName")?,
        photo_url: item
            .get("photoUrl")
            .and_then(serde_json::Value::as_str)
            .map(str::to_owned),
    })
}

fn text(item: &serde_json::Value, key: &str) -> Result<String, Error> {
    item.get(key)
        .and_then(serde_json::Value::as_str)
        .map(str::to_owned)
        .ok_or_else(|| Error::Message("LinkedIn discover failed.".to_owned()))
}

fn stop_from(reason: &str) -> DiscoverStop {
    match reason {
        "end_of_list" => DiscoverStop::EndOfList,
        "page_cap" => DiscoverStop::PageCap,
        "throttled" => DiscoverStop::Throttled,
        "auth_required" => DiscoverStop::AuthRequired,
        _ => DiscoverStop::Watermark,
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

fn envelope(
    op: &str,
    run_id: &str,
    request_id: &str,
    args: &serde_json::Value,
) -> Result<String, Error> {
    let value = serde_json::json!({
        "args": args,
        "op": op,
        "requestId": request_id,
        "runId": run_id,
        "v": 1
    });
    let _: crate::schemas::bridge_dispatch::BridgeDispatch = serde_json::from_value(value.clone())?;
    Ok(value.to_string())
}

fn lock(bridge: &Mutex<RunBridge>) -> std::sync::MutexGuard<'_, RunBridge> {
    bridge
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}
