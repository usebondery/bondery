mod migrations;

use std::path::Path;
use std::sync::Mutex;

use rusqlite::{Connection, OptionalExtension};
use uuid::Uuid;

use crate::error::Error;

pub const KEY_SERVER_ADDRESS: &str = "server.address";
pub const KEY_API_ORIGIN: &str = "server.api_origin";
pub const KEY_SUPPORTS_SYNC: &str = "server.supports_sync";
pub const KEY_USER_ID: &str = "account.user_id";
pub const KEY_DISPLAY_NAME: &str = "account.display_name";
pub const KEY_EMAIL: &str = "account.email";
pub const KEY_PICTURE: &str = "account.picture";
pub const KEY_SIGNED_IN: &str = "account.signed_in";
const KEY_SESSION_EXPIRED: &str = "account.session_expired";
pub const KEY_TOKEN_ENDPOINT: &str = "oauth.token_endpoint";
pub const KEY_REVOCATION_ENDPOINT: &str = "oauth.revocation_endpoint";
pub const KEY_CLIENT_ID: &str = "oauth.client_id";
pub const KEY_RESOURCE: &str = "oauth.resource";
pub const KEY_ISSUER: &str = "oauth.issuer";
pub const KEY_INSTALL_ID: &str = "device.install_id";
pub const KEY_START_AT_LOGIN: &str = "general.start_at_login";
pub const KEY_NOTIFICATIONS: &str = "general.notifications";
pub const KEY_PEOPLE_ADDED: &str = "notifications.people_added";
pub const KEY_ATTENTION: &str = "notifications.attention";
pub const KEY_LINKEDIN_DEFERRED: &str = "linkedin.deferred";
pub const KEY_NOTICE_LEDGER: &str = "notifications.ledger";
pub const KEY_SETUP_DONE: &str = "setup.done";
pub const KEY_TRAY_HINT_SHOWN: &str = "ui.tray_hint_shown";
pub const KEY_SYNC_HOUR: &str = "sync.hour";
pub const KEY_PAUSED: &str = "sync.paused";
pub const KEY_LAST_TIME_LABEL: &str = "sync.last_time_label";
pub const KEY_ADDED_COUNT: &str = "sync.added_count";
pub const KEY_LOG_LEVEL: &str = "log.level";
pub const KEY_UPDATE_REQUIRED: &str = "runtime.update_required";

pub struct Database {
    conn: Mutex<Connection>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
#[expect(
    clippy::struct_excessive_bools,
    reason = "AccountRecord mirrors independent stored settings flags, not a state machine"
)]
pub struct AccountRecord {
    pub signed_in: bool,
    pub user_id: Option<String>,
    pub display_name: Option<String>,
    pub email: Option<String>,
    pub picture: Option<String>,
    pub server_address: String,
    pub api_origin: Option<String>,
    pub supports_sync: bool,
    pub token_endpoint: Option<String>,
    pub revocation_endpoint: Option<String>,
    pub client_id: Option<String>,
    pub resource: Option<String>,
    pub issuer: Option<String>,
    pub paused: bool,
    pub update_required: bool,
    pub last_time_label: String,
    pub added_count: u32,
    pub sync_hour: u8,
    pub start_at_login: bool,
}

#[derive(Clone, Debug)]
pub struct SessionWrite {
    pub signed_in: bool,
    pub user_id: String,
    pub display_name: String,
    pub email: String,
    pub picture: Option<String>,
    pub server_address: String,
    pub api_origin: String,
    pub supports_sync: bool,
    pub token_endpoint: String,
    pub revocation_endpoint: String,
    pub client_id: String,
    pub resource: String,
    pub issuer: String,
}

impl Database {
    pub fn open(path: &Path) -> Result<Self, Error> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(path)?;
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA busy_timeout = 5000;",
        )?;
        migrations::apply(&conn)?;
        ensure_defaults(&conn)?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    #[cfg(test)]
    pub fn applied_version(&self) -> Result<i64, Error> {
        self.with(migrations::applied_version)
    }

    #[cfg(test)]
    pub fn table_names(&self) -> Result<Vec<String>, Error> {
        self.with(|conn| {
            let mut statement =
                conn.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")?;
            let names = statement
                .query_map([], |row| row.get(0))?
                .collect::<Result<Vec<String>, _>>()?;
            Ok(names)
        })
    }

    pub fn install_id(&self) -> Result<Uuid, Error> {
        if let Some(existing) = self.get(KEY_INSTALL_ID)? {
            return Uuid::parse_str(&existing).map_err(|_error| {
                Error::Message("The stored install id is not a UUID.".to_owned())
            });
        }
        let id = Uuid::now_v7();
        self.set(KEY_INSTALL_ID, &id.to_string())?;
        Ok(id)
    }

    pub fn account(&self) -> Result<AccountRecord, Error> {
        Ok(AccountRecord {
            signed_in: self.flag(KEY_SIGNED_IN, false)?,
            user_id: self.get(KEY_USER_ID)?,
            display_name: self.get(KEY_DISPLAY_NAME)?,
            email: self.get(KEY_EMAIL)?,
            picture: self.get(KEY_PICTURE)?,
            server_address: self.get(KEY_SERVER_ADDRESS)?.unwrap_or_default(),
            api_origin: self.get(KEY_API_ORIGIN)?,
            supports_sync: self.flag(KEY_SUPPORTS_SYNC, true)?,
            token_endpoint: self.get(KEY_TOKEN_ENDPOINT)?,
            revocation_endpoint: self.get(KEY_REVOCATION_ENDPOINT)?,
            client_id: self.get(KEY_CLIENT_ID)?,
            resource: self.get(KEY_RESOURCE)?,
            issuer: self.get(KEY_ISSUER)?,
            paused: self.flag(KEY_PAUSED, false)?,
            update_required: self.flag(KEY_UPDATE_REQUIRED, false)?,
            last_time_label: self.get(KEY_LAST_TIME_LABEL)?.unwrap_or_default(),
            added_count: self
                .get(KEY_ADDED_COUNT)?
                .and_then(|value| value.parse().ok())
                .unwrap_or(0),
            sync_hour: self
                .get(KEY_SYNC_HOUR)?
                .and_then(|value| value.parse().ok())
                .filter(|hour: &u8| *hour <= 23)
                .unwrap_or(2),
            start_at_login: self.flag(KEY_START_AT_LOGIN, true)?,
        })
    }

    pub fn save_session(&self, session: &SessionWrite) -> Result<(), Error> {
        self.with(|conn| {
            let tx = conn.unchecked_transaction()?;
            put(&tx, KEY_SIGNED_IN, bool_text(session.signed_in))?;
            put(&tx, KEY_SESSION_EXPIRED, "false")?;
            put(&tx, KEY_USER_ID, &session.user_id)?;
            put(&tx, KEY_DISPLAY_NAME, &session.display_name)?;
            put(&tx, KEY_EMAIL, &session.email)?;
            put_optional(&tx, KEY_PICTURE, session.picture.as_deref())?;
            put(&tx, KEY_SERVER_ADDRESS, &session.server_address)?;
            put(&tx, KEY_API_ORIGIN, &session.api_origin)?;
            put(&tx, KEY_SUPPORTS_SYNC, bool_text(session.supports_sync))?;
            put(&tx, KEY_TOKEN_ENDPOINT, &session.token_endpoint)?;
            put(&tx, KEY_REVOCATION_ENDPOINT, &session.revocation_endpoint)?;
            put(&tx, KEY_CLIENT_ID, &session.client_id)?;
            put(&tx, KEY_RESOURCE, &session.resource)?;
            put(&tx, KEY_ISSUER, &session.issuer)?;
            tx.commit()?;
            Ok(())
        })
    }

    pub fn set_signed_in(&self, signed_in: bool) -> Result<(), Error> {
        self.set(KEY_SIGNED_IN, bool_text(signed_in))?;
        if !signed_in {
            // Photos are personal data. They leave with the session, whatever ended it.
            self.with(|conn| {
                conn.execute("DELETE FROM photo", [])?;
                Ok(())
            })?;
        }
        Ok(())
    }

    /// The session ended without the user asking for it. The account is still theirs.
    pub fn expire_session(&self) -> Result<(), Error> {
        self.set_signed_in(false)?;
        self.set(KEY_SESSION_EXPIRED, "true")
    }

    /// True while signed in, and while the account waits for a new sign-in.
    pub fn has_account(&self) -> Result<bool, Error> {
        Ok(self.flag(KEY_SIGNED_IN, false)? || self.flag(KEY_SESSION_EXPIRED, false)?)
    }

    pub fn set_update_required(&self, update_required: bool) -> Result<(), Error> {
        self.set(KEY_UPDATE_REQUIRED, bool_text(update_required))
    }

    pub fn set_paused(&self, paused: bool) -> Result<(), Error> {
        self.set(KEY_PAUSED, bool_text(paused))
    }

    pub fn set_start_at_login(&self, enabled: bool) -> Result<(), Error> {
        self.set(KEY_START_AT_LOGIN, bool_text(enabled))
    }

    pub fn set_people_added(&self, enabled: bool) -> Result<(), Error> {
        self.set(KEY_PEOPLE_ADDED, bool_text(enabled))
    }

    pub fn set_attention(&self, enabled: bool) -> Result<(), Error> {
        self.set(KEY_ATTENTION, bool_text(enabled))?;
        self.set(KEY_NOTIFICATIONS, bool_text(enabled))
    }

    pub fn set_linkedin_deferred(&self, deferred: bool) -> Result<(), Error> {
        self.set(KEY_LINKEDIN_DEFERRED, bool_text(deferred))
    }

    pub fn set_setup_done(&self) -> Result<(), Error> {
        self.set(KEY_SETUP_DONE, bool_text(true))
    }

    pub fn setup_done(&self) -> Result<bool, Error> {
        self.flag(KEY_SETUP_DONE, false)
    }

    pub fn set_tray_hint_shown(&self) -> Result<(), Error> {
        self.set(KEY_TRAY_HINT_SHOWN, bool_text(true))
    }

    pub fn tray_hint_shown(&self) -> Result<bool, Error> {
        self.flag(KEY_TRAY_HINT_SHOWN, false)
    }

    pub fn people_added(&self) -> Result<bool, Error> {
        self.flag(KEY_PEOPLE_ADDED, false)
    }

    pub fn attention(&self) -> Result<bool, Error> {
        Ok(self.flag(KEY_ATTENTION, true)? && self.flag(KEY_NOTIFICATIONS, true)?)
    }

    pub fn linkedin_deferred(&self) -> Result<bool, Error> {
        self.flag(KEY_LINKEDIN_DEFERRED, false)
    }

    pub fn get(&self, key: &str) -> Result<Option<String>, Error> {
        self.with(|conn| {
            conn.query_row("SELECT value FROM settings WHERE key = ?1", [key], |row| {
                row.get(0)
            })
            .optional()
            .map_err(Error::from)
        })
    }

    pub fn set(&self, key: &str, value: &str) -> Result<(), Error> {
        self.with(|conn| {
            put(conn, key, value)?;
            Ok(())
        })
    }

    fn flag(&self, key: &str, default: bool) -> Result<bool, Error> {
        Ok(match self.get(key)? {
            Some(value) if value == "true" => true,
            Some(value) if value == "false" => false,
            _ => default,
        })
    }

    /// Close the SQLite connection so the file can be deleted.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when a replacement in-memory database cannot open.
    pub fn close(&self) -> Result<(), Error> {
        let mut conn = self
            .conn
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let dummy = Connection::open_in_memory()?;
        let old = std::mem::replace(&mut *conn, dummy);
        drop(old);
        drop(conn);
        Ok(())
    }

    pub(crate) fn with<T>(
        &self,
        body: impl FnOnce(&Connection) -> Result<T, Error>,
    ) -> Result<T, Error> {
        let conn = self
            .conn
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        body(&conn)
    }
}

fn ensure_defaults(conn: &Connection) -> Result<(), Error> {
    for (key, value) in [
        (KEY_SUPPORTS_SYNC, "true"),
        (KEY_START_AT_LOGIN, "true"),
        (KEY_NOTIFICATIONS, "true"),
        (KEY_PEOPLE_ADDED, "false"),
        (KEY_ATTENTION, "true"),
        (KEY_LINKEDIN_DEFERRED, "false"),
        (KEY_SYNC_HOUR, "2"),
        (KEY_PAUSED, "false"),
        (KEY_LOG_LEVEL, "info"),
    ] {
        let present = conn
            .query_row("SELECT 1 FROM settings WHERE key = ?1", [key], |_| {
                Ok(1_i64)
            })
            .optional()?;
        if present.is_none() {
            put(conn, key, value)?;
        }
    }
    Ok(())
}

fn put(conn: &Connection, key: &str, value: &str) -> Result<(), Error> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        rusqlite::params![key, value],
    )?;
    Ok(())
}

fn put_optional(conn: &Connection, key: &str, value: Option<&str>) -> Result<(), Error> {
    if let Some(value) = value {
        put(conn, key, value)?;
    }
    Ok(())
}

const fn bool_text(value: bool) -> &'static str {
    if value {
        "true"
    } else {
        "false"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_db() -> (std::path::PathBuf, Database) {
        let dir = std::env::temp_dir().join(format!("bridge-settings-{}", Uuid::now_v7()));
        let path = dir.join("bridge.sqlite");
        let db = Database::open(&path).expect("open");
        (dir, db)
    }

    #[test]
    fn migrations_apply_once_from_an_empty_file() {
        let (dir, db) = temp_db();
        assert_eq!(db.applied_version().expect("version"), 2);
        let names = db.table_names().expect("tables");
        for table in ["settings", "connector_state", "sync_run", "device", "photo"] {
            assert!(names.iter().any(|name| name == table), "{table}");
        }
        let schema = concat!(
            include_str!("001_initial.sql"),
            include_str!("002_photo.sql")
        )
        .to_ascii_lowercase();
        for word in ["token", "secret", "password", "cookie", "refresh"] {
            assert!(!schema.contains(word), "{word}");
        }

        db.set(KEY_SERVER_ADDRESS, "https://bondery.example.com")
            .expect("set");
        let id = db.install_id().expect("install");
        drop(db);

        let again = Database::open(&dir.join("bridge.sqlite")).expect("reopen");
        assert_eq!(again.applied_version().expect("version"), 2);
        assert_eq!(
            again.get(KEY_SERVER_ADDRESS).expect("get").as_deref(),
            Some("https://bondery.example.com")
        );
        assert_eq!(again.install_id().expect("same install"), id);
        if let Err(error) = std::fs::remove_dir_all(dir) {
            log::warn!("remove temp settings dir: {error}");
        }
    }

    #[test]
    fn account_defaults_match_the_product_settings() {
        let (dir, db) = temp_db();
        let account = db.account().expect("account");
        assert!(!account.signed_in);
        assert!(account.start_at_login);
        assert!(!account.paused);
        assert_eq!(account.sync_hour, 2);
        assert_eq!(account.server_address, "");
        assert!(account.supports_sync);
        assert!(db.attention().expect("attention"));
        db.set_attention(false).expect("off");
        assert!(!db.attention().expect("attention off"));
        assert_eq!(
            db.get(KEY_NOTIFICATIONS).expect("notifications").as_deref(),
            Some("false")
        );
        db.set(KEY_NOTIFICATIONS, "false").expect("master off");
        db.set(KEY_ATTENTION, "true").expect("attention on");
        assert!(!db.attention().expect("both keys"));
        if let Err(error) = std::fs::remove_dir_all(dir) {
            log::warn!("remove temp settings dir: {error}");
        }
    }
}
