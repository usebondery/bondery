#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if std::env::args().any(|arg| arg == "--uninstall-cleanup") {
        if let Err(error) = bondery_bridge::uninstall_cleanup() {
            log::error!("uninstall cleanup: {}", error.code());
        }
        return;
    }
    bondery_bridge::run();
}
