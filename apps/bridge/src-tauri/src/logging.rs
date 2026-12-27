//! One local log file of at most 2 MB, for diagnostics. No webview may write to it.

use std::fs::{self, File};
use std::path::Path;

use log::LevelFilter;
use tauri::plugin::TauriPlugin;
use tauri::Runtime;
use tauri_plugin_log::{Builder, RotationStrategy, Target, TargetKind};

const FILE_STEM: &str = "bridge";
/// The active file and one old file, so half of the 2 MB budget each.
const MAX_FILE_BYTES: u128 = 1_000_000;
const TAIL_LINES: usize = 200;
const OWN_CRATES: [&str; 2] = ["bondery_bridge", "bridge_core"];

pub fn plugin<R: Runtime>() -> TauriPlugin<R> {
    Builder::new()
        .clear_targets()
        .target(Target::new(TargetKind::LogDir {
            file_name: Some(FILE_STEM.to_owned()),
        }))
        .level(LevelFilter::Info)
        // Dependencies can log URLs and hosts.
        .filter(|metadata| is_own_target(metadata.target()))
        .max_file_size(MAX_FILE_BYTES)
        .rotation_strategy(RotationStrategy::KeepSome(1))
        .build()
}

fn is_own_target(target: &str) -> bool {
    let root = target.split("::").next().unwrap_or_default();
    OWN_CRATES.contains(&root)
}

/// The newest lines of the log, oldest first. An unreadable log gives no lines.
pub fn tail(dir: &Path) -> Vec<String> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let active = dir.join(format!("{FILE_STEM}.log"));
    let mut files: Vec<_> = entries
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|ext| ext == "log"))
        .collect();
    // Old files carry a date in the name. The active file is the newest.
    files.sort_by_key(|path| (*path == active, path.clone()));
    let mut lines: Vec<String> = Vec::new();
    for file in files {
        if let Ok(bytes) = fs::read(file) {
            lines.extend(String::from_utf8_lossy(&bytes).lines().map(str::to_owned));
        }
    }
    lines.split_off(lines.len().saturating_sub(TAIL_LINES))
}

/// Delete the log folder. The running app holds its file open, so each file is emptied
/// first: what cannot be deleted then holds nothing.
pub fn remove_dir(dir: &Path) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for path in entries.filter_map(Result::ok).map(|entry| entry.path()) {
        if let Err(error) = File::options().write(true).truncate(true).open(&path) {
            log::warn!("empty log file: {}", error.kind());
        }
        if let Err(error) = fs::remove_file(&path) {
            log::warn!("delete log file: {}", error.kind());
        }
    }
    if let Err(error) = fs::remove_dir(dir) {
        log::warn!("delete log folder: {}", error.kind());
    }
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("bridge-log-{name}-{stamp}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn only_the_two_bridge_crates_are_logged() {
        assert!(is_own_target("bondery_bridge"));
        assert!(is_own_target("bridge_core::sync::engine"));
        assert!(!is_own_target("reqwest::connect"));
        assert!(!is_own_target("bridge_core_other"));
    }

    #[test]
    fn the_tail_holds_the_newest_lines_across_rotation() {
        let dir = temp_dir("tail");
        let file = |prefix: &str| {
            let lines: Vec<String> = (0..150).map(|n| format!("{prefix} {n}")).collect();
            lines.join("\n")
        };
        fs::write(dir.join("bridge_2026-01-01_00-00-00.log"), file("old")).unwrap();
        fs::write(dir.join("bridge.log"), file("new")).unwrap();

        let lines = tail(&dir);

        assert_eq!(lines.len(), TAIL_LINES);
        assert_eq!(lines.first().map(String::as_str), Some("old 100"));
        assert_eq!(lines.last().map(String::as_str), Some("new 149"));
        remove_dir(&dir);
        assert!(!dir.exists());
    }
}
