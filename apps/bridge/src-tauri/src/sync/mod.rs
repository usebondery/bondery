//! Wall-clock scheduler and the `LinkedIn` webview connector for one run.

use std::sync::Arc;
use std::time::Duration;

use bridge_core::{
    discover_from, enrich_from, now_ms, session_from, BridgeCore, DiscoverResult, EnrichOutcome,
    JitterPacer, OpKind, SessionState, SyncConnector, TickAction, TICK_SECONDS,
};
use tauri::{AppHandle, Manager};

use crate::connectors::host::{self, LABEL};
use crate::shell::{now_unix, refresh, time_zone};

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

pub async fn sync_now(app: &AppHandle) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    match core.sync_now_ready(now_unix()) {
        Ok(true) => start_run(app, core.inner(), "manual").await,
        Ok(false) => {}
        Err(error) => log::error!("sync now: {}", error.code()),
    }
}

async fn tick(app: &AppHandle) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    if let Err(error) = core.refresh_linkedin_elsewhere().await {
        log::warn!("heartbeat: {}", error.code());
    }
    let tz = time_zone();
    match core.tick_action(now_unix(), &tz) {
        Ok(TickAction::None) => {}
        Ok(TickAction::Resume) => start_run(app, core.inner(), "resume").await,
        Ok(TickAction::Scheduled) => start_run(app, core.inner(), "scheduled").await,
        Err(error) => log::error!("scheduler: {}", error.code()),
    }
    if let Err(error) = refresh(app) {
        log::error!("refresh after tick: {error}");
    }
}

async fn start_run(app: &AppHandle, core: &Arc<BridgeCore>, trigger: &str) {
    if core.run_active() {
        return;
    }
    if let Err(error) = host::open_hidden(app) {
        log::error!("open linkedin for run: {error}");
        return;
    }
    let connector = WebviewConnector {
        app: app.clone(),
        core: Arc::clone(core),
    };
    let tz = time_zone();
    match core
        .run_linkedin(trigger, &connector, &JitterPacer, now_unix(), &tz)
        .await
    {
        Ok(outcome) => log::info!("run {trigger}: {}", outcome.status),
        Err(error) => log::error!("run {trigger}: {}", error.code()),
    }
    host::close_if_idle(app);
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
    ) -> Result<DiscoverResult, bridge_core::Error> {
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
    ) -> Result<bridge_core::Accepted, bridge_core::Error> {
        if self.app.get_webview_window(LABEL).is_none() {
            host::open_hidden(&self.app).map_err(bridge_core::Error::Message)?;
        }
        let (body, waiter) = self.core.begin_run_op(op, &args, now_ms())?;
        host::eval_run(&self.app, &body).map_err(bridge_core::Error::Message)?;
        waiter
            .await
            .map_err(|_error| bridge_core::Error::Message("LinkedIn run reply lost.".to_owned()))
    }
}

#[cfg(target_os = "macos")]
pub use cleanup::move_app_to_trash;
pub use cleanup::{run_cleanup, uninstall_cleanup};

mod cleanup;
