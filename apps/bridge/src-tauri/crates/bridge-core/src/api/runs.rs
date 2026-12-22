//! Device-side run lease, import, enrich, finish, and uninstall.

use jiff::Timestamp;

use crate::api::client::ApiClient;
use crate::api::devices::join_origin;
use crate::error::Error;
use crate::schemas::bridge_run_finish_request::BridgeRunFinishRequest;
use crate::schemas::bridge_run_lease_request::BridgeRunLeaseRequest;
use crate::schemas::bridge_run_lease_response::BridgeRunLeaseResponse;
use crate::schemas::bridge_run_too_soon_body::BridgeRunTooSoonBody;
use crate::schemas::linked_in_connections_batch_request::LinkedInConnectionsBatchRequest;
use crate::sync::run::{ConnectionItem, Lease, RunApi};

pub struct HttpRunApi<'a> {
    pub http: &'a ApiClient,
    pub api_base_url: &'a str,
    pub access_token: &'a str,
}

impl RunApi for HttpRunApi<'_> {
    async fn lease(&self, trigger: &str) -> Result<Lease, Error> {
        let payload = serde_json::json!({
            "connector": "linkedin",
            "trigger": trigger,
        });
        let request: BridgeRunLeaseRequest = serde_json::from_value(payload)?;
        let url = join_origin(self.api_base_url, "bridge/runs")?;
        let response = self
            .http
            .post_json_bearer(&url, &request, self.access_token)
            .await?;
        if response.status == 409 {
            return too_soon(&response.body);
        }
        if response.status != 200 && response.status != 201 {
            return Err(Error::ExchangeFailed);
        }
        let parsed: BridgeRunLeaseResponse =
            serde_json::from_str(&response.body).map_err(|_error| Error::ExchangeFailed)?;
        let value = serde_json::to_value(&parsed)?;
        let run_id = value
            .pointer("/run/id")
            .and_then(serde_json::Value::as_str)
            .ok_or(Error::ExchangeFailed)?
            .to_owned();
        Ok(Lease::Granted { run_id })
    }

    async fn import_batch(&self, run_id: &str, batch: &[ConnectionItem]) -> Result<(), Error> {
        let connections: Vec<serde_json::Value> =
            batch.iter().map(ConnectionItem::to_json).collect();
        let payload = serde_json::json!({ "connections": connections });
        let request: LinkedInConnectionsBatchRequest = serde_json::from_value(payload)?;
        let url = join_origin(
            self.api_base_url,
            &format!("bridge/runs/{run_id}/connections"),
        )?;
        let response = self
            .http
            .post_json_bearer(&url, &request, self.access_token)
            .await?;
        if !(200..300).contains(&response.status) {
            return Err(Error::ExchangeFailed);
        }
        Ok(())
    }

    async fn enrich_one(
        &self,
        run_id: &str,
        handle: &str,
        enrichment: &serde_json::Value,
    ) -> Result<(), Error> {
        let payload = serde_json::json!({
            "enrichment": enrichment,
            "handle": handle,
        });
        let url = join_origin(
            self.api_base_url,
            &format!("bridge/runs/{run_id}/enrichments"),
        )?;
        let response = self
            .http
            .post_json_bearer(&url, &payload, self.access_token)
            .await?;
        if response.status == 429 {
            return Err(Error::Message("throttled".to_owned()));
        }
        if !(200..300).contains(&response.status) {
            return Err(Error::ExchangeFailed);
        }
        Ok(())
    }

    async fn finish(
        &self,
        run_id: &str,
        status: &str,
        error_code: Option<&str>,
    ) -> Result<(), Error> {
        let payload = serde_json::json!({
            "errorCode": error_code,
            "status": status,
        });
        let request: BridgeRunFinishRequest = serde_json::from_value(payload)?;
        let url = join_origin(self.api_base_url, &format!("bridge/runs/{run_id}"))?;
        let response = self
            .http
            .patch_json_bearer(&url, &request, self.access_token)
            .await?;
        if !(200..300).contains(&response.status) {
            return Err(Error::ExchangeFailed);
        }
        Ok(())
    }
}

/// Best-effort uninstall of this computer. Offline does not fail the caller.
pub async fn delete_current_device(
    http: &ApiClient,
    api_base_url: &str,
    access_token: &str,
) -> Result<(), Error> {
    let url = join_origin(api_base_url, "bridge/devices/current")?;
    let response = http.delete_bearer(&url, access_token).await?;
    if response.status == 204 || response.status == 200 || response.status == 404 {
        return Ok(());
    }
    Err(Error::ExchangeFailed)
}

fn too_soon(body: &str) -> Result<Lease, Error> {
    let parsed: BridgeRunTooSoonBody =
        serde_json::from_str(body).map_err(|_error| Error::ExchangeFailed)?;
    let value = serde_json::to_value(&parsed)?;
    let name = value
        .pointer("/error/details/lastRunDeviceName")
        .and_then(serde_json::Value::as_str)
        .unwrap_or("another computer")
        .to_owned();
    let started = value
        .pointer("/error/details/lastRunStartedAt")
        .and_then(serde_json::Value::as_str)
        .unwrap_or("")
        .to_owned();
    let next = value
        .pointer("/error/details/nextAllowedAt")
        .and_then(serde_json::Value::as_str)
        .and_then(parse_iso)
        .unwrap_or(0);
    Ok(Lease::TooSoon {
        device_name: name,
        last_started_at: started,
        next_allowed_at: next,
    })
}

fn parse_iso(value: &str) -> Option<i64> {
    value.parse::<Timestamp>().ok().map(Timestamp::as_second)
}
