fn main() -> Result<(), Box<dyn std::error::Error>> {
    embed_linkedin_bundle()?;
    embed_default_server()?;
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "app_info",
            "cancel_sign_in",
            "change_server",
            "connect_linkedin_cancel",
            "connect_linkedin_here",
            "connect_linkedin_show",
            "connect_linkedin_start",
            "connect_linkedin_stay",
            "connect_linkedin_switch",
            "connector_reply",
            "disconnect_linkedin",
            "export_diagnostics",
            "get_status",
            "open_bondery",
            "open_account_settings",
            "open_import",
            "open_linkedin_password",
            "open_notification_settings",
            "open_applications_folder",
            "open_people",
            "open_person",
            "synced_people",
            "synced_person_photo",
            "open_sign_in_link",
            "continue_without_move",
            "offer_attention_test",
            "remove_all_data",
            "set_attention",
            "set_paused",
            "set_people_added",
            "set_start_at_login",
            "set_ui_language",
            "set_ui_theme",
            "ui_preferences",
            "sign_out",
            "start_sign_in",
            "sync_now",
            "uninstall",
            "welcome_state",
            "window_snapshot",
            "main_view",
            "navigate_main",
            "skip_linkedin",
            "finish_setup",
            "run_tray_action",
            "window_control",
            "open_download",
            "tray_popup_view",
            "tray_popup_layout",
            "tray_popup_hide",
        ]),
    ))?;
    Ok(())
}

const WEBAPP_URL: &str = "BONDERY_PUBLIC_WEBAPP_URL";

/// Bake the server this build signs in to. The process environment wins over the env files.
fn embed_default_server() -> Result<(), Box<dyn std::error::Error>> {
    let app = std::path::PathBuf::from(std::env::var("CARGO_MANIFEST_DIR")?).join("..");
    let release = std::env::var("PROFILE")? == "release";
    // Node lets a later file override an earlier one.
    let files: &[&str] = if release {
        &[".env.production.local"]
    } else {
        &[".env.development.example", ".env.development.local"]
    };
    println!("cargo:rerun-if-env-changed={WEBAPP_URL}");
    let mut node = std::process::Command::new("node");
    for file in files {
        let path = app.join(file);
        let present = path.is_file();
        // A missing path reruns this script every time, which only a release can afford.
        if present || release {
            println!("cargo:rerun-if-changed={}", path.display());
        }
        if present {
            node.arg(format!("--env-file={}", path.display()));
        }
    }
    if std::env::var(WEBAPP_URL).is_ok_and(|value| value.is_empty()) {
        node.env_remove(WEBAPP_URL);
    }
    let output = node
        .arg("-e")
        .arg(
            "const value = (process.env.BONDERY_PUBLIC_WEBAPP_URL ?? '').replace(/\\/$/, ''); \
             if (value === '') process.exit(0); \
             const url = new URL(value); \
             if (url.origin !== value) process.exit(2); \
             const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'; \
             if (process.argv[1] === 'release' && url.protocol !== 'https:' && !local) process.exit(3); \
             process.stdout.write(value);",
        )
        .arg(if release { "release" } else { "debug" })
        .output()?;
    let problem = match output.status.code() {
        Some(0) if output.stdout.is_empty() => {
            "is not set. Run `pnpm run env:production` for a release, or set the variable."
        }
        Some(0) => {
            let server = String::from_utf8(output.stdout)?;
            println!("cargo:rustc-env=BONDERY_DEFAULT_SERVER={server}");
            return Ok(());
        }
        Some(3) => "must use https in a release build.",
        _ => "must be an origin, such as https://app.example.com.",
    };
    Err(format!("{WEBAPP_URL} {problem}").into())
}

fn embed_linkedin_bundle() -> Result<(), Box<dyn std::error::Error>> {
    let manifest_dir = std::path::PathBuf::from(std::env::var("CARGO_MANIFEST_DIR")?);
    let repo = manifest_dir.join("../../..");
    println!(
        "cargo:rerun-if-changed={}",
        repo.join("packages/connectors/package.json").display()
    );
    let output = std::process::Command::new("node")
        .current_dir(&repo)
        .arg("-e")
        .arg(
            "const path = require('node:path'); const pkg = require('./packages/connectors/package.json'); const spec = pkg.exports['./linkedin.iife.js'].default; process.stdout.write(path.resolve('packages/connectors', spec));",
        )
        .output()?;
    if !output.status.success() {
        return Err(format!(
            "resolve @bondery/connectors/linkedin.iife.js: {}",
            String::from_utf8_lossy(&output.stderr)
        )
        .into());
    }
    let path = String::from_utf8(output.stdout)?;
    let path = path.trim();
    if path.is_empty() {
        return Err("resolve @bondery/connectors/linkedin.iife.js: empty path".into());
    }
    println!("cargo:rustc-env=LINKEDIN_IIFE={path}");
    println!("cargo:rerun-if-changed={path}");
    Ok(())
}
