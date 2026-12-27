//! Everything that happens to the `LinkedIn` window goes through one queue with one
//! consumer. The order is fixed, and no webview handler does work on the main thread.

use std::sync::Arc;

use bridge_core::{now_ms, BridgeCore, ConnectUpdate};
use tauri::{AppHandle, Manager, Runtime};
use tokio::sync::mpsc::{unbounded_channel, UnboundedReceiver, UnboundedSender};

use super::host::perform;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ConnectorEvent {
    /// A page of this URL finished loading.
    Page(String),
    /// A reply from the injected bundle, not yet validated.
    Reply(String),
    /// The user closed the window.
    Closed,
    /// The wait for this request id is over.
    Deadline(String),
}

/// The sending side of the queue, kept in Tauri state.
pub struct Inbox(UnboundedSender<ConnectorEvent>);

impl Inbox {
    pub fn channel() -> (Self, UnboundedReceiver<ConnectorEvent>) {
        let (sender, receiver) = unbounded_channel();
        (Self(sender), receiver)
    }

    pub fn send(&self, event: ConnectorEvent) {
        if self.0.send(event).is_err() {
            log::error!("connector queue is closed");
        }
    }
}

pub fn start(app: &AppHandle) {
    let (inbox, mut events) = Inbox::channel();
    app.manage(inbox);
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        while let Some(event) = events.recv().await {
            handle(&app, event).await;
        }
    });
}

pub fn post<R: Runtime>(app: &AppHandle<R>, event: ConnectorEvent) {
    if let Some(inbox) = app.try_state::<Inbox>() {
        inbox.send(event);
    }
}

async fn handle(app: &AppHandle, event: ConnectorEvent) {
    let Some(core) = app.try_state::<Arc<BridgeCore>>() else {
        return;
    };
    let Some(update) = apply(&core, event) else {
        return;
    };
    // Window errors can name the profile folder, so they are not logged.
    if perform(app, &update).await.is_err() {
        log::error!("linkedin window action failed");
    }
    // Off the queue, so a slow image host does not hold back the next event.
    let core = Arc::clone(core.inner());
    tauri::async_runtime::spawn(async move { core.refresh_photos().await });
}

/// Give the event to the core. A reply during a run belongs to the run, not to connect.
fn apply(core: &BridgeCore, event: ConnectorEvent) -> Option<ConnectUpdate> {
    let result = match event {
        ConnectorEvent::Page(url) => core.linkedin_page(&url, now_ms()),
        ConnectorEvent::Reply(reply) if core.run_active() => {
            if !core.accept_run_reply(&reply, now_ms()) {
                log::warn!("connector reply rejected: run");
            }
            return None;
        }
        ConnectorEvent::Reply(reply) => core.linkedin_reply(&reply, now_ms()),
        ConnectorEvent::Closed => Ok(core.linkedin_closed()),
        ConnectorEvent::Deadline(request_id) => core.linkedin_deadline(&request_id, now_ms()),
    };
    match result {
        Ok(update) => Some(update),
        Err(error) => {
            log::warn!("linkedin event: {}", error.code());
            None
        }
    }
}
