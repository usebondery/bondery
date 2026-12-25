//! What each window may call, and that the three command lists agree.

use std::collections::BTreeSet;

use serde_json::{json, Value};
use tauri::WebviewUrl;

use crate::test_ipc::{app, app_url, invoke, window};

fn listen() -> Value {
    json!({ "event": "bridge-changed", "target": { "kind": "Any" }, "handler": 1 })
}

async fn denied(label: &'static str, command: &str) {
    let app = app();
    let webview = window(app.handle(), label, WebviewUrl::default()).await;
    // The window itself can call what it was given, so the refusal is about the command.
    invoke(&webview, "plugin:event|listen", listen(), app_url()).expect("listen");

    let error = invoke(&webview, command, json!({}), app_url()).expect_err("denied");

    assert!(error.to_string().contains("not allowed"), "{error}");
}

#[tokio::test]
async fn the_tray_popup_may_not_remove_data() {
    denied("tray", "remove_all_data").await;
}

#[tokio::test]
async fn the_main_window_may_not_size_the_popup() {
    denied("main", "tray_popup_layout").await;
}

#[tokio::test]
async fn no_window_keeps_the_core_defaults() {
    denied("main", "plugin:window|close").await;
}

/// Names between `start` and the next `end`, one per line or quoted entry.
fn section<'a>(source: &'a str, start: &str, end: &str) -> &'a str {
    let after = source.split_once(start).expect("section start").1;
    after.split_once(end).expect("section end").0
}

#[test]
fn the_build_the_handler_and_the_capabilities_name_the_same_commands() {
    let built: BTreeSet<String> = section(include_str!("../build.rs"), ".commands(&[", "]")
        .split(',')
        .map(|entry| entry.trim().trim_matches('"').to_owned())
        .filter(|name| !name.is_empty())
        .collect();
    let handled: BTreeSet<String> = section(include_str!("lib.rs"), "collect_commands![", "]")
        .split(',')
        .map(str::trim)
        .filter(|entry| !entry.is_empty())
        .map(|entry| {
            let path = entry.split("::<").next().unwrap_or(entry);
            path.rsplit("::").next().unwrap_or(path).to_owned()
        })
        .collect();
    let granted: BTreeSet<String> = [
        include_str!("../capabilities/ui.json"),
        include_str!("../capabilities/ui-macos.json"),
        include_str!("../capabilities/tray.json"),
        include_str!("../capabilities/linkedin-bridge.json"),
    ]
    .iter()
    .flat_map(|file| {
        let capability: Value = serde_json::from_str(file).expect("capability");
        capability["permissions"]
            .as_array()
            .expect("permissions")
            .iter()
            .filter_map(Value::as_str)
            .filter_map(|permission| permission.strip_prefix("allow-"))
            .map(|command| command.replace('-', "_"))
            .collect::<Vec<_>>()
    })
    .collect();

    assert_eq!(built, handled);
    assert_eq!(built, granted);
}
