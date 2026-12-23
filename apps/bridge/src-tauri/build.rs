fn main() -> Result<(), Box<dyn std::error::Error>> {
    embed_linkedin_bundle()?;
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
            "open_import",
            "open_linkedin_password",
            "open_notification_settings",
            "open_applications_folder",
            "open_people",
            "open_sign_in_link",
            "continue_without_move",
            "offer_attention_test",
            "remove_all_data",
            "set_attention",
            "set_paused",
            "set_people_added",
            "set_start_at_login",
            "set_ui_locale",
            "set_updates_auto",
            "sign_out",
            "start_sign_in",
            "sync_now",
            "uninstall",
            "welcome_state",
            "window_snapshot",
        ]),
    ))?;
    Ok(())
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
