//! Refresh token on Windows: an encrypted file in the data folder of the Bridge.
//!
//! Windows encrypts it for the signed-in Windows user. Uninstalling an MSIX package deletes the
//! data folder, but it keeps Credential Manager entries, so the token does not go there.

use std::io::Write;
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};
use windows::core::{Result as WinResult, HSTRING};
use windows::Security::Cryptography::DataProtection::DataProtectionProvider;
use windows::Storage::Streams::{DataReader, DataWriter, IBuffer};

use super::keychain::SecretStore;
use crate::error::Error;

/// Only the Windows user that wrote the file can read it, and only on this computer.
const SCOPE: &str = "LOCAL=user";

pub struct SealedFileStore {
    dir: PathBuf,
}

impl SealedFileStore {
    pub fn new(data_dir: &Path) -> Self {
        Self {
            dir: data_dir.join("secrets"),
        }
    }

    /// The key holds a server address and a user id, so the file name is a hash of it.
    fn path(&self, key: &str) -> PathBuf {
        self.dir
            .join(format!("{:x}.bin", Sha256::digest(key.as_bytes())))
    }
}

impl SecretStore for SealedFileStore {
    /// A file that Windows cannot decrypt counts as absent, so the user signs in again. This
    /// happens when the data folder was copied from another user or computer.
    fn get(&self, key: &str) -> Result<Option<String>, Error> {
        let sealed = match std::fs::read(self.path(key)) {
            Ok(sealed) => sealed,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
            Err(error) => return Err(unavailable(&error)),
        };
        match unseal(&sealed) {
            Ok(secret) => Ok(String::from_utf8(secret).ok()),
            Err(error) => {
                log::warn!("stored sign-in cannot be decrypted: {}", error.code());
                Ok(None)
            }
        }
    }

    /// Replaces the file in one step. A crash leaves the old token or the new one, never a part.
    fn set(&self, key: &str, secret: &str) -> Result<(), Error> {
        let sealed = seal(secret.as_bytes()).map_err(|error| {
            log::error!("encrypt sign-in: {}", error.code());
            Error::KeychainUnavailable
        })?;
        let path = self.path(key);
        let next = path.with_extension("new");
        let write = || -> std::io::Result<()> {
            std::fs::create_dir_all(&self.dir)?;
            let mut file = std::fs::File::create(&next)?;
            file.write_all(&sealed)?;
            file.sync_all()?;
            drop(file);
            std::fs::rename(&next, &path)
        };
        write().map_err(|error| unavailable(&error))
    }

    fn delete(&self, key: &str) -> Result<(), Error> {
        match std::fs::remove_file(self.path(key)) {
            Ok(()) => Ok(()),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(error) => Err(unavailable(&error)),
        }
    }
}

fn unavailable(error: &std::io::Error) -> Error {
    log::error!("stored sign-in: {}", error.kind());
    Error::KeychainUnavailable
}

fn seal(data: &[u8]) -> WinResult<Vec<u8>> {
    let provider = DataProtectionProvider::CreateOverloadExplicit(&HSTRING::from(SCOPE))?;
    from_buffer(&provider.ProtectAsync(&to_buffer(data)?)?.join()?)
}

fn unseal(data: &[u8]) -> WinResult<Vec<u8>> {
    let provider = DataProtectionProvider::new()?;
    from_buffer(&provider.UnprotectAsync(&to_buffer(data)?)?.join()?)
}

fn to_buffer(data: &[u8]) -> WinResult<IBuffer> {
    let writer = DataWriter::new()?;
    writer.WriteBytes(data)?;
    writer.DetachBuffer()
}

fn from_buffer(buffer: &IBuffer) -> WinResult<Vec<u8>> {
    let reader = DataReader::FromBuffer(buffer)?;
    let mut data = vec![0; usize::try_from(buffer.Length()?).unwrap_or_default()];
    reader.ReadBytes(&mut data)?;
    Ok(data)
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: &str = "bondery-bridge:https://api.example.test:user-1";

    fn data_dir() -> PathBuf {
        std::env::temp_dir().join(format!("bridge-sealed-{}", uuid::Uuid::now_v7()))
    }

    fn store() -> SealedFileStore {
        SealedFileStore::new(&data_dir())
    }

    #[test]
    fn a_secret_survives_a_restart_and_a_rotation() {
        let dir = data_dir();
        let first = SealedFileStore::new(&dir);
        assert_eq!(first.get(KEY).expect("empty"), None);
        first.set(KEY, "refresh-1").expect("set");
        first.set(KEY, "refresh-2").expect("rotate");
        let second = SealedFileStore::new(&dir);
        assert_eq!(second.get(KEY).expect("get").as_deref(), Some("refresh-2"));
        assert_eq!(second.get("another key").expect("other"), None);
        second.delete(KEY).expect("delete");
        second.delete(KEY).expect("delete twice");
        assert_eq!(second.get(KEY).expect("gone"), None);
        assert_eq!(std::fs::read_dir(&second.dir).expect("dir").count(), 0);
    }

    #[test]
    fn the_file_shows_neither_the_secret_nor_the_account() {
        let store = store();
        store.set(KEY, "refresh-secret").expect("set");
        let path = store.path(KEY);
        let raw = std::fs::read(&path).expect("file");
        assert!(!raw.windows(14).any(|part| part == b"refresh-secret"));
        assert!(!path.to_string_lossy().contains("user-1"));
    }

    #[test]
    fn a_file_that_cannot_be_decrypted_means_signed_out() {
        let store = store();
        store.set(KEY, "refresh-1").expect("set");
        std::fs::write(store.path(KEY), b"not encrypted").expect("damage");
        assert_eq!(store.get(KEY).expect("get"), None);
        store.set(KEY, "refresh-2").expect("sign in again");
        assert_eq!(store.get(KEY).expect("get").as_deref(), Some("refresh-2"));
    }
}
