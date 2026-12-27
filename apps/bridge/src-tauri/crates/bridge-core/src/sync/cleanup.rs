//! Delete every local Bridge artifact. Server delete is best effort.

use std::path::{Path, PathBuf};

use crate::account::BridgeCore;
use crate::connector::clear_connector_dir;
use crate::error::Error;

pub trait CleanupHost: Send + Sync {
    /// Delete the `LinkedIn` webview data store.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the store cannot be deleted.
    fn delete_webview_store(&self) -> Result<(), Error>;

    /// Remove the start-at-login entry.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the autostart entry cannot be removed.
    fn disable_autostart(&self) -> Result<(), Error>;
}

/// Paths the cleanup always removes on this computer.
#[derive(Clone, Debug)]
pub struct CleanupPaths {
    pub data_dir: PathBuf,
    pub sqlite: PathBuf,
}

impl CleanupPaths {
    #[must_use]
    pub fn from_data_dir(data_dir: &Path) -> Self {
        Self {
            sqlite: data_dir.join("bridge.sqlite"),
            data_dir: data_dir.to_path_buf(),
        }
    }
}

/// Remove the device, the keychain entry, SQLite, the webview store, and autostart.
///
/// Offline server delete does not stop the local deletes.
///
/// # Errors
///
/// Returns [`Error`] when a local delete fails after the best-effort server call.
pub async fn remove_all_data(
    core: &BridgeCore,
    host: &(dyn CleanupHost + Send + Sync),
) -> Result<(), Error> {
    if let Err(error) = core.delete_server_device().await {
        log::warn!("server device delete skipped: {}", error.code());
    }
    core.forget_local_secrets()?;
    core.close_database()?;
    delete_sqlite(&CleanupPaths::from_data_dir(core.data_dir()))?;
    host.delete_webview_store()?;
    host.disable_autostart()?;
    clear_connector_dir(&crate::connector::linkedin_data_dir(core.data_dir()))?;
    delete_tree(core.data_dir())?;
    Ok(())
}

fn delete_sqlite(paths: &CleanupPaths) -> Result<(), Error> {
    for suffix in ["", "-wal", "-shm"] {
        let path = if suffix.is_empty() {
            paths.sqlite.clone()
        } else {
            PathBuf::from(format!("{}{suffix}", paths.sqlite.display()))
        };
        if path.exists() {
            std::fs::remove_file(&path)?;
        }
    }
    Ok(())
}

fn delete_tree(path: &Path) -> Result<(), Error> {
    if path.exists() {
        std::fs::remove_dir_all(path)?;
    }
    Ok(())
}

#[cfg(test)]
pub struct MemoryCleanupHost {
    pub webview: std::sync::Mutex<bool>,
    pub autostart: std::sync::Mutex<bool>,
}

#[cfg(test)]
impl MemoryCleanupHost {
    #[must_use]
    pub fn new() -> Self {
        Self {
            webview: std::sync::Mutex::new(true),
            autostart: std::sync::Mutex::new(true),
        }
    }
}

#[cfg(test)]
impl Default for MemoryCleanupHost {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
impl CleanupHost for MemoryCleanupHost {
    fn delete_webview_store(&self) -> Result<(), Error> {
        *self
            .webview
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner) = false;
        Ok(())
    }

    fn disable_autostart(&self) -> Result<(), Error> {
        *self
            .autostart
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner) = false;
        Ok(())
    }
}
