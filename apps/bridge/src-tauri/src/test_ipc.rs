//! IPC calls against the real capability files, on the mock runtime.

use serde_json::Value;
use tauri::http::HeaderMap;
use tauri::ipc::{CallbackFn, InvokeBody, InvokeResponseBody};
use tauri::test::{get_ipc_response, mock_builder, MockRuntime, INVOKE_KEY};
use tauri::webview::InvokeRequest;
use tauri::{App, AppHandle, Url, WebviewUrl, WebviewWindow};

use crate::shell::{build_window, WindowSpec};

pub fn url(text: &str) -> Url {
    Url::parse(text).expect("url")
}

/// The origin of the bundled app pages.
pub fn app_url() -> Url {
    url(if cfg!(windows) {
        "http://tauri.localhost"
    } else {
        "tauri://localhost"
    })
}

pub fn app() -> App<MockRuntime> {
    mock_builder()
        .invoke_handler(tauri::generate_handler![
            crate::connectors::bridge::connector_reply,
            crate::commands::window_snapshot
        ])
        .build(tauri::generate_context!(test = true))
        .expect("mock app")
}

pub async fn window(
    app: &AppHandle<MockRuntime>,
    label: &'static str,
    page: WebviewUrl,
) -> WebviewWindow<MockRuntime> {
    build_window(app, WindowSpec::new(label, page, |builder| builder))
        .await
        .expect("window")
}

pub fn invoke(
    webview: &WebviewWindow<MockRuntime>,
    command: &str,
    args: Value,
    origin: Url,
) -> Result<InvokeResponseBody, Value> {
    get_ipc_response(
        webview,
        InvokeRequest {
            cmd: command.to_owned(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: origin,
            body: InvokeBody::Json(args),
            headers: HeaderMap::default(),
            invoke_key: INVOKE_KEY.to_owned(),
        },
    )
}
