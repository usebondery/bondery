//! One task repaints the tray and tells the app pages when the core or the clock moves.

use std::sync::Arc;
use std::time::Duration;

use bridge_core::BridgeCore;
use tauri::{AppHandle, Emitter, Manager};
use tokio::time::{interval_at, sleep, Instant};

use super::popup;
use super::tray::refresh;
use super::windows::{apply_theme, leave_app_views, release_idle_windows, MAIN};

const CHANGED_EVENT: &str = "bridge-changed";
/// Changes this close together cause one repaint.
const MERGE_WINDOW: Duration = Duration::from_millis(50);
/// Some text depends only on the clock.
const CLOCK_TICK: Duration = Duration::from_mins(1);

pub fn start(app: &AppHandle) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    let core = Arc::clone(&core);
    let mut changes = core.changes();
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let mut signed_in = core.is_signed_in();
        let mut clock = interval_at(Instant::now() + CLOCK_TICK, CLOCK_TICK);
        loop {
            tokio::select! {
                moved = changes.changed() => {
                    if moved.is_err() {
                        return;
                    }
                    sleep(MERGE_WINDOW).await;
                    // Before the repaint: a change that lands during it repaints again,
                    // so no page keeps a state from before the last write.
                    changes.mark_unchanged();
                }
                _ = clock.tick() => release_idle_windows(&app).await,
            }
            let was_signed_in = std::mem::replace(&mut signed_in, core.is_signed_in());
            if was_signed_in && !signed_in {
                leave_app_views(&app);
            }
            publish(&app);
        }
    });
}

fn publish(app: &AppHandle) {
    // Sign-in and sign-out change which theme is in effect.
    apply_theme(app);
    if let Err(error) = refresh(app) {
        log::error!("refresh tray: {error}");
    }
    for label in [MAIN, popup::LABEL] {
        if let Err(error) = app.emit_to(label, CHANGED_EVENT, ()) {
            log::error!("changed event: {error}");
        }
    }
}
