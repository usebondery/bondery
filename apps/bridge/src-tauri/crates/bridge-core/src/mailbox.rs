//! Match one connector reply to the dispatch that asked for it.

use crate::schemas::bridge_reply::BridgeReply;

pub const REPLY_LIMIT: usize = 2 * 1024 * 1024;
pub const OP_DEADLINE_MS: i64 = 30_000;
pub const RUN_OP_DEADLINE_MS: i64 = 90_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OpKind {
    Session,
    Baseline,
    Discover,
    Enrich,
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct Pending {
    request_id: String,
    run_id: String,
    op: OpKind,
    deadline_ms: i64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reject {
    Oversize,
    UnknownRequest,
    StaleRun,
    Schema,
    Deadline,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Accepted {
    Session {
        status: String,
        display_name: Option<String>,
        public_id: Option<String>,
        photo_url: Option<String>,
    },
    Baseline {
        watermark_ms: Option<i64>,
        recent_urns: Vec<String>,
    },
    Discover {
        result: serde_json::Value,
    },
    Enrich {
        result: serde_json::Value,
    },
    Failed {
        code: String,
    },
}

#[derive(Debug, Default)]
pub struct Mailbox {
    active_run: Option<String>,
    pending: Option<Pending>,
}

impl Mailbox {
    #[must_use]
    pub const fn has_pending(&self) -> bool {
        self.pending.is_some()
    }

    pub fn begin(&mut self, run_id: String, request_id: String, op: OpKind, now_ms: i64) {
        self.begin_until(run_id, request_id, op, now_ms, OP_DEADLINE_MS);
    }

    pub fn begin_until(
        &mut self,
        run_id: String,
        request_id: String,
        op: OpKind,
        now_ms: i64,
        deadline_ms: i64,
    ) {
        self.active_run = Some(run_id.clone());
        self.pending = Some(Pending {
            request_id,
            run_id,
            op,
            deadline_ms: now_ms.saturating_add(deadline_ms),
        });
    }

    pub fn clear(&mut self) {
        self.pending = None;
        self.active_run = None;
    }

    pub fn expire(&mut self, request_id: &str, now_ms: i64) -> bool {
        let Some(pending) = self.pending.as_ref() else {
            return false;
        };
        if pending.request_id != request_id || now_ms < pending.deadline_ms {
            return false;
        }
        self.pending = None;
        log_reject(Reject::Deadline);
        true
    }

    pub fn accept(&mut self, body: &str, now_ms: i64) -> Result<Accepted, Reject> {
        if body.len() > REPLY_LIMIT {
            log_reject(Reject::Oversize);
            return Err(Reject::Oversize);
        }
        let Ok(parsed) = serde_json::from_str::<BridgeReply>(body) else {
            log_reject(Reject::Schema);
            return Err(Reject::Schema);
        };
        let Ok(wire) = serde_json::to_value(&parsed) else {
            log_reject(Reject::Schema);
            return Err(Reject::Schema);
        };
        let request_id = wire
            .get("requestId")
            .and_then(serde_json::Value::as_str)
            .unwrap_or("");
        let run_id = wire
            .get("runId")
            .and_then(serde_json::Value::as_str)
            .unwrap_or("");
        let Some(pending) = self.pending.clone() else {
            log_reject(Reject::UnknownRequest);
            return Err(Reject::UnknownRequest);
        };
        if pending.request_id != request_id {
            log_reject(Reject::UnknownRequest);
            return Err(Reject::UnknownRequest);
        }
        if self.active_run.as_deref() != Some(run_id) || pending.run_id != run_id {
            log_reject(Reject::StaleRun);
            return Err(Reject::StaleRun);
        }
        if now_ms > pending.deadline_ms {
            self.pending = None;
            log_reject(Reject::Deadline);
            return Err(Reject::Deadline);
        }
        let Some(accepted) = classify(&wire, pending.op) else {
            log_reject(Reject::Schema);
            return Err(Reject::Schema);
        };
        self.pending = None;
        Ok(accepted)
    }
}

#[must_use]
pub fn reply_status(code: &str) -> &'static str {
    match code {
        "auth-required" => "auth_required",
        "throttled" => "throttled",
        _ => "not_connected",
    }
}

fn classify(wire: &serde_json::Value, op: OpKind) -> Option<Accepted> {
    let ok = wire.get("ok")?.as_bool()?;
    if !ok {
        let code = wire.pointer("/error/code")?.as_str()?.to_owned();
        return Some(Accepted::Failed { code });
    }
    let result = wire.get("result")?;
    match op {
        OpKind::Session => session_result(result),
        OpKind::Baseline => baseline_result(result),
        OpKind::Discover => discover_result(result),
        OpKind::Enrich => enrich_result(result),
    }
}

fn discover_result(result: &serde_json::Value) -> Option<Accepted> {
    let _: crate::schemas::bridge_discover_result::BridgeDiscoverResult =
        serde_json::from_value(result.clone()).ok()?;
    Some(Accepted::Discover {
        result: result.clone(),
    })
}

fn enrich_result(result: &serde_json::Value) -> Option<Accepted> {
    let _: crate::schemas::bridge_enrich_result::BridgeEnrichResult =
        serde_json::from_value(result.clone()).ok()?;
    Some(Accepted::Enrich {
        result: result.clone(),
    })
}

fn session_result(result: &serde_json::Value) -> Option<Accepted> {
    let status = result.get("status")?.as_str()?;
    match status {
        "signed_in" => Some(Accepted::Session {
            status: status.to_owned(),
            display_name: Some(result.get("displayName")?.as_str()?.to_owned()),
            public_id: Some(result.get("publicIdentifier")?.as_str()?.to_owned()),
            // Lenient on purpose: a bad picture must not reject the session.
            photo_url: result
                .get("photoUrl")
                .and_then(serde_json::Value::as_str)
                .map(str::to_owned),
        }),
        "signed_out" | "challenge" | "restricted" => Some(Accepted::Session {
            status: status.to_owned(),
            display_name: None,
            public_id: None,
            photo_url: None,
        }),
        _ => None,
    }
}

fn baseline_result(result: &serde_json::Value) -> Option<Accepted> {
    if result.get("connections").is_some()
        || result.get("status").is_some()
        || result.get("sections").is_some()
    {
        return None;
    }
    let watermark_ms = match result.get("watermarkMs")? {
        serde_json::Value::Null => None,
        value => Some(value.as_i64()?),
    };
    let urns = result.get("recentUrns")?.as_array()?;
    let mut recent_urns = Vec::with_capacity(urns.len());
    for urn in urns {
        recent_urns.push(urn.as_str()?.to_owned());
    }
    Some(Accepted::Baseline {
        watermark_ms,
        recent_urns,
    })
}

fn log_reject(reason: Reject) {
    log::warn!("connector reply rejected: {reason:?}");
}

#[cfg(test)]
mod tests {
    use super::*;

    const RUN: &str = "33333333-3333-4333-8333-333333333333";
    const OTHER_RUN: &str = "44444444-4444-4444-8444-444444444444";

    fn session_body(request_id: &str, run_id: &str) -> String {
        format!(
            r#"{{"ok":true,"requestId":"{request_id}","result":{{"displayName":"Sam Example","photoUrl":null,"publicIdentifier":"sam-example","status":"signed_in"}},"runId":"{run_id}","v":1}}"#
        )
    }

    fn begin(mailbox: &mut Mailbox) -> String {
        let request_id = "req-session".to_owned();
        mailbox.begin(RUN.to_owned(), request_id.clone(), OpKind::Session, 0);
        request_id
    }

    #[test]
    fn rejects_oversize_unknown_stale_schema_and_deadline() {
        let mut mailbox = Mailbox::default();
        let request_id = begin(&mut mailbox);
        let oversize = "x".repeat(REPLY_LIMIT + 1);
        assert_eq!(mailbox.accept(&oversize, 0), Err(Reject::Oversize));
        assert!(mailbox.has_pending());

        let unknown = session_body("req-other", RUN);
        assert_eq!(mailbox.accept(&unknown, 0), Err(Reject::UnknownRequest));
        assert!(mailbox.has_pending());

        let stale = session_body(&request_id, OTHER_RUN);
        assert_eq!(mailbox.accept(&stale, 0), Err(Reject::StaleRun));
        assert!(mailbox.has_pending());

        assert_eq!(mailbox.accept(r#"{"ok":true}"#, 0), Err(Reject::Schema));
        assert!(mailbox.has_pending());

        assert_eq!(
            mailbox.accept(&session_body(&request_id, RUN), OP_DEADLINE_MS + 1),
            Err(Reject::Deadline)
        );
        assert!(!mailbox.has_pending());
    }

    #[test]
    fn accepts_a_matching_reply_and_maps_auth_required() {
        let mut mailbox = Mailbox::default();
        let request_id = begin(&mut mailbox);
        let accepted = mailbox
            .accept(&session_body(&request_id, RUN), OP_DEADLINE_MS)
            .expect("reply");
        assert!(matches!(
            accepted,
            Accepted::Session {
                public_id: Some(ref id),
                ..
            } if id == "sam-example"
        ));
        assert_eq!(reply_status("auth-required"), "auth_required");
        assert_eq!(reply_status("timeout"), "not_connected");
    }

    #[test]
    fn a_picture_the_bridge_will_not_fetch_does_not_reject_the_session() {
        let mut mailbox = Mailbox::default();
        let request_id = begin(&mut mailbox);
        let body = session_body(&request_id, RUN).replace(
            r#""photoUrl":null"#,
            r#""photoUrl":"http://evil.test/a.jpg""#,
        );
        assert!(matches!(
            mailbox.accept(&body, 0),
            Ok(Accepted::Session { .. })
        ));
    }

    #[test]
    fn a_baseline_body_does_not_satisfy_a_session_request() {
        let mut mailbox = Mailbox::default();
        let request_id = begin(&mut mailbox);
        let body = format!(
            r#"{{"ok":true,"requestId":"{request_id}","result":{{"recentUrns":[],"watermarkMs":null}},"runId":"{RUN}","v":1}}"#
        );
        assert_eq!(mailbox.accept(&body, 0), Err(Reject::Schema));
    }

    #[test]
    fn expire_clears_only_the_matching_request_after_the_deadline() {
        let mut mailbox = Mailbox::default();
        let request_id = begin(&mut mailbox);
        assert!(!mailbox.expire(&request_id, OP_DEADLINE_MS - 1));
        assert!(mailbox.has_pending());
        assert!(!mailbox.expire("req-other", OP_DEADLINE_MS));
        assert!(mailbox.expire(&request_id, OP_DEADLINE_MS));
        assert!(!mailbox.has_pending());
    }
}
