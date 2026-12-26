#[cfg(test)]
use std::collections::HashMap;
#[cfg(test)]
use std::sync::Mutex;

use crate::error::Error;

#[cfg(not(windows))]
const SERVICE: &str = "com.usebondery.bridge";

pub trait SecretStore: Send + Sync {
    fn get(&self, key: &str) -> Result<Option<String>, Error>;
    fn set(&self, key: &str, secret: &str) -> Result<(), Error>;
    fn delete(&self, key: &str) -> Result<(), Error>;
}

pub fn refresh_key(api_origin: &str, user_id: &str) -> String {
    format!("bondery-bridge:{api_origin}:{user_id}")
}

/// The macOS Keychain. Windows uses `SealedFileStore`.
#[cfg(not(windows))]
pub struct KeyringStore;

#[cfg(not(windows))]
impl KeyringStore {
    #[must_use]
    pub const fn new() -> Self {
        Self
    }
}

#[cfg(not(windows))]
impl SecretStore for KeyringStore {
    fn get(&self, key: &str) -> Result<Option<String>, Error> {
        let entry =
            keyring::Entry::new(SERVICE, key).map_err(|_error| Error::KeychainUnavailable)?;
        match entry.get_password() {
            Ok(secret) => Ok(Some(secret)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err(Error::KeychainUnavailable),
        }
    }

    fn set(&self, key: &str, secret: &str) -> Result<(), Error> {
        let entry =
            keyring::Entry::new(SERVICE, key).map_err(|_error| Error::KeychainUnavailable)?;
        entry
            .set_password(secret)
            .map_err(|_error| Error::KeychainUnavailable)
    }

    fn delete(&self, key: &str) -> Result<(), Error> {
        let entry =
            keyring::Entry::new(SERVICE, key).map_err(|_error| Error::KeychainUnavailable)?;
        match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(_) => Err(Error::KeychainUnavailable),
        }
    }
}

#[cfg(test)]
pub struct MemorySecretStore {
    values: Mutex<HashMap<String, String>>,
}

#[cfg(test)]
impl MemorySecretStore {
    pub fn new() -> Self {
        Self {
            values: Mutex::new(HashMap::new()),
        }
    }
}

#[cfg(test)]
impl SecretStore for MemorySecretStore {
    fn get(&self, key: &str) -> Result<Option<String>, Error> {
        Ok(self.lock().get(key).cloned())
    }

    fn set(&self, key: &str, secret: &str) -> Result<(), Error> {
        self.lock().insert(key.to_owned(), secret.to_owned());
        Ok(())
    }

    fn delete(&self, key: &str) -> Result<(), Error> {
        self.lock().remove(key);
        Ok(())
    }
}

#[cfg(test)]
impl MemorySecretStore {
    fn lock(&self) -> std::sync::MutexGuard<'_, HashMap<String, String>> {
        self.values
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    pub fn put(&self, key: &str, secret: &str) {
        self.lock().insert(key.to_owned(), secret.to_owned());
    }

    #[must_use]
    pub fn read(&self, key: &str) -> Option<String> {
        self.lock().get(key).cloned()
    }
}

/// Write a rotated refresh token, then publish the access token.
///
/// `publish_access` runs only after the refresh token write returns.
pub fn apply_token_result(
    secrets: &dyn SecretStore,
    key: &str,
    refresh_token: Option<&str>,
    publish_access: impl FnOnce(),
) -> Result<(), Error> {
    if let Some(refresh_token) = refresh_token {
        secrets.set(key, refresh_token)?;
    }
    publish_access();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refresh_token_is_stored_before_the_access_token() {
        let secrets = MemorySecretStore::new();
        let key = refresh_key("https://api.example.test", "user-1");
        let log = Mutex::new(Vec::new());
        let store = LogStore {
            inner: &secrets,
            log: &log,
        };
        apply_token_result(&store, &key, Some("refresh-2"), || {
            log.lock().expect("log").push("access");
        })
        .expect("apply");
        assert_eq!(log.lock().expect("log").as_slice(), ["refresh", "access"]);
        assert_eq!(
            secrets.get(&key).expect("get").as_deref(),
            Some("refresh-2")
        );
    }

    struct LogStore<'a> {
        inner: &'a MemorySecretStore,
        log: &'a Mutex<Vec<&'static str>>,
    }

    impl SecretStore for LogStore<'_> {
        fn get(&self, key: &str) -> Result<Option<String>, Error> {
            self.inner.get(key)
        }

        fn set(&self, key: &str, secret: &str) -> Result<(), Error> {
            self.log
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner)
                .push("refresh");
            self.inner.set(key, secret)
        }

        fn delete(&self, key: &str) -> Result<(), Error> {
            self.inner.delete(key)
        }
    }

    #[test]
    fn a_failed_refresh_write_does_not_publish_the_access_token() {
        let published = std::sync::atomic::AtomicBool::new(false);
        let error = apply_token_result(&FailStore, "key", Some("new-refresh"), || {
            published.store(true, std::sync::atomic::Ordering::SeqCst);
        });
        assert!(matches!(error, Err(Error::KeychainUnavailable)));
        assert!(!published.load(std::sync::atomic::Ordering::SeqCst));
    }

    struct FailStore;

    impl SecretStore for FailStore {
        fn get(&self, _key: &str) -> Result<Option<String>, Error> {
            Ok(None)
        }

        fn set(&self, _key: &str, _secret: &str) -> Result<(), Error> {
            Err(Error::KeychainUnavailable)
        }

        fn delete(&self, _key: &str) -> Result<(), Error> {
            Ok(())
        }
    }
}
