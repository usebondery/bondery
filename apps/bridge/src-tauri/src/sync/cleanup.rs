//! Remove all local Bridge data, then quit or finish uninstall.

#[cfg(target_os = "macos")]
use std::path::Path;
use std::path::PathBuf;
use std::sync::Arc;

use bridge_core::{
    computer_name, current_platform, linkedin_data_dir, remove_all_data, BridgeCore, CleanupHost,
    CoreConfig, Error, OpenBrowser,
};
use tauri::{AppHandle, Manager};

use crate::connectors::host;
use crate::logging;
use crate::shell::apply_autostart;

const IDENTIFIER: &str = "com.usebondery.bridge";

pub struct AppCleanupHost<'a> {
    app: &'a AppHandle,
}

impl CleanupHost for AppCleanupHost<'_> {
    fn delete_webview_store(&self) -> Result<(), Error> {
        host::clear_store(self.app).map_err(Error::Message)
    }

    fn disable_autostart(&self) -> Result<(), Error> {
        apply_autostart(self.app, false);
        Ok(())
    }
}

pub struct CliCleanupHost {
    data_dir: PathBuf,
}

impl CleanupHost for CliCleanupHost {
    fn delete_webview_store(&self) -> Result<(), Error> {
        bridge_core::clear_connector_dir(&linkedin_data_dir(&self.data_dir))?;
        Ok(())
    }

    fn disable_autostart(&self) -> Result<(), Error> {
        disable_autostart_files();
        Ok(())
    }
}

pub async fn run_cleanup(app: &AppHandle, core: &BridgeCore) -> Result<(), Error> {
    let host = AppCleanupHost { app };
    remove_all_data(core, &host).await?;
    match app.path().app_log_dir() {
        Ok(dir) => logging::remove_dir(&dir),
        Err(error) => log::warn!("log folder: {error}"),
    }
    Ok(())
}

/// Delete Bridge data without showing the UI. Used by `--uninstall-cleanup`.
///
/// # Errors
///
/// Returns [`Error`] when local cleanup fails after the best-effort server delete.
pub fn uninstall_cleanup() -> Result<(), Error> {
    let data_dir = default_data_dir()?;
    let opener: OpenBrowser = Arc::new(|_url: &str| Ok(()));
    let core = BridgeCore::open(
        &data_dir,
        CoreConfig {
            default_server: crate::DEFAULT_SERVER.to_owned(),
            version: env!("CARGO_PKG_VERSION").to_owned(),
            platform: current_platform(),
            computer_name: computer_name(),
        },
        opener,
    )?;
    let runtime = tokio::runtime::Runtime::new()?;
    let host = CliCleanupHost { data_dir };
    runtime.block_on(remove_all_data(&core, &host))?;
    logging::remove_dir(&default_log_dir()?);
    Ok(())
}

pub fn default_data_dir() -> Result<PathBuf, Error> {
    let home = home_dir()?;
    if cfg!(target_os = "macos") {
        return Ok(home
            .join("Library")
            .join("Application Support")
            .join(IDENTIFIER));
    }
    if cfg!(windows) {
        let appdata = std::env::var_os("APPDATA")
            .map_or_else(|| home.join("AppData").join("Roaming"), PathBuf::from);
        return Ok(appdata.join(IDENTIFIER));
    }
    let data = std::env::var_os("XDG_DATA_HOME")
        .map_or_else(|| home.join(".local").join("share"), PathBuf::from);
    Ok(data.join(IDENTIFIER))
}

/// The same folder as Tauri's `app_log_dir`, for the cleanup that runs without an app.
fn default_log_dir() -> Result<PathBuf, Error> {
    if cfg!(target_os = "macos") {
        return Ok(home_dir()?.join("Library").join("Logs").join(IDENTIFIER));
    }
    if cfg!(windows) {
        let local = match std::env::var_os("LOCALAPPDATA") {
            Some(local) => PathBuf::from(local),
            None => home_dir()?.join("AppData").join("Local"),
        };
        return Ok(local.join(IDENTIFIER).join("logs"));
    }
    Ok(default_data_dir()?.join("logs"))
}

fn home_dir() -> Result<PathBuf, Error> {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .ok_or_else(|| Error::Message("The home directory is missing.".to_owned()))
}

#[cfg(target_os = "macos")]
pub fn move_app_to_trash() -> Result<(), Error> {
    let exe = std::env::current_exe()?;
    let bundle = app_bundle(&exe).unwrap_or(exe);
    trash_path(&bundle)
}

#[cfg(target_os = "macos")]
fn app_bundle(exe: &Path) -> Option<PathBuf> {
    let macos = exe.parent()?;
    let contents = macos.parent()?;
    let bundle = contents.parent()?;
    bundle
        .extension()
        .is_some_and(|ext| ext == "app")
        .then(|| bundle.to_path_buf())
}

#[cfg(target_os = "macos")]
fn trash_path(path: &Path) -> Result<(), Error> {
    let home = std::env::var_os("HOME")
        .map(PathBuf::from)
        .ok_or_else(|| Error::Message("The home directory is missing.".to_owned()))?;
    let trash = home.join(".Trash");
    std::fs::create_dir_all(&trash)?;
    let name = path
        .file_name()
        .ok_or_else(|| Error::Message("The app path has no name.".to_owned()))?;
    let dest = trash.join(name);
    std::fs::rename(path, dest)?;
    Ok(())
}

fn disable_autostart_files() {
    if cfg!(target_os = "macos") {
        if let Some(home) = std::env::var_os("HOME") {
            let agents = PathBuf::from(home).join("Library").join("LaunchAgents");
            for name in [
                "com.usebondery.bridge.plist",
                "Bondery Bridge.plist",
                "bondery-bridge.plist",
            ] {
                let path = agents.join(name);
                if path.exists() {
                    let _removed = std::fs::remove_file(path);
                }
            }
        }
    }
    #[cfg(windows)]
    disable_windows_run_key();
}

#[cfg(windows)]
fn disable_windows_run_key() {
    for name in ["Bondery Bridge", "bondery-bridge"] {
        // `reg` exits with 1 when the value is absent, which is the state we want.
        // Only a failure to run `reg` at all is worth a log line.
        if let Err(error) = std::process::Command::new("reg")
            .args([
                "delete",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                "/v",
                name,
                "/f",
            ])
            .status()
        {
            log::warn!("remove Run value {name}: {error}");
        }
    }
}
