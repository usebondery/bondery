//! Wall-clock scheduler and the `LinkedIn` webview connector for one run.

use std::sync::Arc;
use std::time::Duration;

use bridge_core::{
    discover_from, enrich_from, now_ms, session_from, BridgeCore, DiscoverResult, EnrichOutcome,
    Error, JitterPacer, OpKind, RunTrigger, SessionState, SyncConnector, TickAction, TICK_SECONDS,
};
use tauri::{AppHandle, Manager};

use crate::connectors::host::{self, LABEL};
use crate::shell::{now_unix, time_zone};

pub fn start(app: &AppHandle) {
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        tick(&handle).await;
        loop {
            tokio::time::sleep(Duration::from_secs(
                u64::try_from(TICK_SECONDS).unwrap_or(300),
            ))
            .await;
            tick(&handle).await;
        }
    });
}

/// Run now when the core allows it. A failure is logged here and returned, so that the
/// caller can show it: the user asked for this run.
pub async fn sync_now(app: &AppHandle) -> Result<(), Error> {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return Ok(());
    };
    let ready = core
        .sync_now_ready(now_unix())
        .inspect_err(|error| log::error!("sync now: {}", error.code()))?;
    if ready {
        start_run(app, core.inner(), RunTrigger::Manual).await?;
    }
    Ok(())
}

async fn tick(app: &AppHandle) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    heartbeat(&core).await;
    let tz = time_zone();
    let trigger = match core.tick_action(now_unix(), &tz) {
        Ok(TickAction::None) => return,
        Ok(TickAction::Resume) => RunTrigger::CatchUp,
        Ok(TickAction::Scheduled) => RunTrigger::Schedule,
        Err(error) => {
            log::error!("scheduler: {}", error.code());
            return;
        }
    };
    if let Err(error) = start_run(app, core.inner(), trigger).await {
        log::debug!("next tick tries again: {}", error.code());
    }
}

async fn heartbeat(core: &BridgeCore) {
    if let Err(error) = core.refresh_linkedin_elsewhere().await {
        log::warn!("heartbeat: {}", error.code());
    }
}

async fn start_run(
    app: &AppHandle,
    core: &Arc<BridgeCore>,
    trigger: RunTrigger,
) -> Result<(), Error> {
    if core.run_active() {
        return Ok(());
    }
    host::open_hidden(app).await.map_err(|message| {
        // The message can name the profile folder, so it is not logged.
        log::error!("open linkedin for run failed");
        Error::Message(message)
    })?;
    let connector = WebviewConnector {
        app: app.clone(),
        core: Arc::clone(core),
    };
    let tz = time_zone();
    let result = core
        .run_linkedin(trigger, &connector, &JitterPacer, now_unix(), &tz)
        .await;
    match &result {
        Ok(outcome) => log::info!("run {}: {}", trigger.as_str(), outcome.status),
        Err(error) => log::error!("run {}: {}", trigger.as_str(), error.code()),
    }
    host::close_if_idle(app);
    // The server opens the next window from this run, so `Sync now` must wait for it.
    heartbeat(core).await;
    result.map(|_outcome| ())
}

struct WebviewConnector {
    app: AppHandle,
    core: Arc<BridgeCore>,
}

impl SyncConnector for WebviewConnector {
    async fn session(&self) -> SessionState {
        match self.dispatch(OpKind::Session, serde_json::json!({})).await {
            Ok(accepted) => session_from(accepted),
            Err(error) => {
                log::warn!("session op: {}", error.code());
                SessionState::SignedOut
            }
        }
    }

    async fn discover(
        &self,
        watermark_ms: Option<i64>,
        recent_urns: &[String],
    ) -> Result<DiscoverResult, Error> {
        let args = serde_json::json!({
            "recentUrns": recent_urns,
            "watermarkMs": watermark_ms,
        });
        let accepted = self.dispatch(OpKind::Discover, args).await?;
        discover_from(accepted)
    }

    async fn enrich(&self, handle: &str) -> EnrichOutcome {
        let args = serde_json::json!({ "handle": handle });
        match self.dispatch(OpKind::Enrich, args).await {
            Ok(accepted) => enrich_from(accepted),
            Err(error) => {
                log::warn!("enrich op: {}", error.code());
                EnrichOutcome::Failed
            }
        }
    }
}

impl WebviewConnector {
    async fn dispatch(
        &self,
        op: OpKind,
        args: serde_json::Value,
    ) -> Result<bridge_core::Accepted, Error> {
        if self.app.get_webview_window(LABEL).is_none() {
            host::open_hidden(&self.app).await.map_err(Error::Message)?;
        }
        let (body, waiter) = self.core.begin_run_op(op, &args, now_ms())?;
        host::eval_run(&self.app, &body).map_err(Error::Message)?;
        waiter
            .await
            .map_err(|_error| Error::Message("LinkedIn run reply lost.".to_owned()))
    }
}

#[cfg(target_os = "macos")]
pub use cleanup::move_app_to_trash;
pub use cleanup::{run_cleanup, uninstall_cleanup};

mod cleanup;
