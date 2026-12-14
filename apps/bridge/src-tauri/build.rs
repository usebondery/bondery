fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "app_info",
            "change_server",
            "get_status",
            "sign_out",
            "start_sign_in",
        ]),
    ))
    .expect("failed to run tauri-build");
}
