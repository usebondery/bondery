use bridge_core::REPLY_LIMIT;
use tauri::webview::Webview;
use tauri::{Runtime, State};

use super::host::LABEL;
use super::inbox::{ConnectorEvent, Inbox};

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "Tauri command extractors pass Webview, State, and deserialized arguments by value"
)]
pub fn connector_reply<R: Runtime>(webview: Webview<R>, inbox: State<'_, Inbox>, reply: String) {
    if webview.label() != LABEL {
        log::warn!("connector reply rejected: window");
        return;
    }
    // Checked before the core parses the text.
    if reply.len() > REPLY_LIMIT {
        log::warn!("connector reply rejected: Oversize");
        return;
    }
    inbox.send(ConnectorEvent::Reply(reply));
}

#[cfg(test)]
mod tests {
    use serde_json::{json, Value};
    use tauri::test::MockRuntime;
    use tauri::{App, Manager, WebviewUrl, WebviewWindow};
    use tokio::sync::mpsc::error::TryRecvError;
    use tokio::sync::mpsc::UnboundedReceiver;

    use super::*;
    use crate::test_ipc::{app, invoke, url, window};

    /// The call the built bundle makes. `packages/connectors` asserts the same file.
    const FIXTURE: &str = include_str!(
        "../../../../../packages/connectors/src/linkedin/bundle/__fixtures__/connector-reply.invoke.json"
    );
    const LINKEDIN_PAGE: &str = "https://www.linkedin.com/feed/";

    struct Harness {
        _app: App<MockRuntime>,
        webview: WebviewWindow<MockRuntime>,
        events: UnboundedReceiver<ConnectorEvent>,
    }

    /// A `LinkedIn` window with the connector queue behind it.
    async fn harness() -> Harness {
        let app = app();
        let (inbox, events) = Inbox::channel();
        app.manage(inbox);
        let page = WebviewUrl::External(url(LINKEDIN_PAGE));
        let webview = window(app.handle(), LABEL, page).await;
        Harness {
            _app: app,
            webview,
            events,
        }
    }

    fn fixture() -> (String, Value) {
        let value: Value = serde_json::from_str(FIXTURE).expect("fixture");
        let command = value["command"].as_str().expect("command").to_owned();
        (command, value["args"].clone())
    }

    #[tokio::test]
    async fn the_bundle_call_reaches_the_queue_unchanged() {
        let mut harness = harness().await;
        let (command, args) = fixture();
        let reply = args["reply"].as_str().expect("reply").to_owned();

        invoke(&harness.webview, &command, args, url(LINKEDIN_PAGE)).expect("accepted");

        assert_eq!(harness.events.try_recv(), Ok(ConnectorEvent::Reply(reply)));
    }

    #[tokio::test]
    async fn a_reply_sent_as_an_object_is_rejected() {
        let mut harness = harness().await;
        let (command, args) = fixture();
        let object: Value =
            serde_json::from_str(args["reply"].as_str().expect("reply")).expect("reply json");
        let args = json!({ "reply": object });

        invoke(&harness.webview, &command, args, url(LINKEDIN_PAGE)).expect_err("rejected");

        assert_eq!(harness.events.try_recv(), Err(TryRecvError::Empty));
    }

    #[tokio::test]
    async fn an_oversize_reply_does_not_reach_the_queue() {
        let mut harness = harness().await;
        let (command, _) = fixture();
        let args = json!({ "reply": "x".repeat(REPLY_LIMIT + 1) });

        invoke(&harness.webview, &command, args, url(LINKEDIN_PAGE)).expect("answered");

        assert_eq!(harness.events.try_recv(), Err(TryRecvError::Empty));
    }

    #[tokio::test]
    async fn the_linkedin_webview_may_not_read_app_state() {
        let harness = harness().await;

        let error = invoke(
            &harness.webview,
            "window_snapshot",
            json!({}),
            url(LINKEDIN_PAGE),
        )
        .expect_err("denied");

        assert!(error.to_string().contains("not allowed"), "{error}");
    }

    #[tokio::test]
    async fn another_origin_may_not_reply() {
        let mut harness = harness().await;
        let (command, args) = fixture();
        let origin = url("https://example.com/");

        let error = invoke(&harness.webview, &command, args, origin).expect_err("denied");

        assert!(error.to_string().contains("not allowed"), "{error}");
        assert_eq!(harness.events.try_recv(), Err(TryRecvError::Empty));
    }
}
