use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::Connection;
#[cfg(test)]
use rusqlite::OptionalExtension;

use crate::error::Error;

const MIGRATIONS: &[(i64, &str)] = &[
    (1, include_str!("001_initial.sql")),
    (2, include_str!("002_photo.sql")),
];

pub fn apply(conn: &Connection) -> Result<(), Error> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            applied_at TEXT NOT NULL
        );",
    )?;
    let current: i64 = conn.query_row(
        "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
        [],
        |row| row.get(0),
    )?;
    for (version, sql) in MIGRATIONS {
        if *version <= current {
            continue;
        }
        let tx = conn.unchecked_transaction()?;
        tx.execute_batch(sql)?;
        tx.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
            rusqlite::params![version, now_seconds()],
        )?;
        tx.commit()?;
    }
    Ok(())
}

#[cfg(test)]
pub fn applied_version(conn: &Connection) -> Result<i64, Error> {
    let version = conn
        .query_row("SELECT MAX(version) FROM schema_migrations", [], |row| {
            row.get::<_, Option<i64>>(0)
        })
        .optional()?
        .flatten();
    Ok(version.unwrap_or(0))
}

fn now_seconds() -> String {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or_else(
        |_error| "0".to_owned(),
        |duration| duration.as_secs().to_string(),
    )
}
