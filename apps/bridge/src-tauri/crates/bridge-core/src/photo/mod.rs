//! The two photos the app shows. The core fetches them and stores them as `data:` URLs,
//! so the webviews load no remote image. A failure means no photo, never an error for the user.

mod core;
mod fetch;
#[cfg(test)]
mod tests;

use base64::Engine;
use rusqlite::{params, OptionalExtension};

use crate::error::{host_of, Error};
use crate::settings::{Database, KEY_API_ORIGIN, KEY_SIGNED_IN, KEY_USER_ID};
use crate::sync::state::{connector_row, LINKEDIN};

pub use fetch::{HttpPhotoFetch, PhotoFetch};

/// Whose photo a row holds.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PhotoOwner {
    /// The signed-in Bondery user.
    User,
    /// The connected `LinkedIn` member.
    LinkedIn,
}

impl PhotoOwner {
    const fn as_str(self) -> &'static str {
        match self {
            Self::User => "user",
            Self::LinkedIn => "linkedin",
        }
    }

    /// The URL, when the rules for this owner allow a request to it.
    fn allowed(self, url: &str) -> Option<url::Url> {
        let url = url::Url::parse(url).ok()?;
        if !url.username().is_empty() || url.password().is_some() {
            return None;
        }
        let allowed = match self {
            Self::LinkedIn => {
                url.scheme() == "https"
                    && matches!(url.host(), Some(url::Host::Domain(host))
                        if host == "licdn.com" || host.ends_with(".licdn.com"))
            }
            Self::User => url.scheme() == "https" || (url.scheme() == "http" && is_loopback(&url)),
        };
        allowed.then_some(url)
    }
}

fn is_loopback(url: &url::Url) -> bool {
    match url.host() {
        Some(url::Host::Domain(host)) => host == "localhost",
        Some(url::Host::Ipv4(address)) => address.is_loopback(),
        Some(url::Host::Ipv6(address)) => address.is_loopback(),
        None => false,
    }
}

/// The row a photo belongs to. `account_ref` is the `LinkedIn` handle, or empty for the user.
#[derive(Clone, Debug)]
pub struct PhotoSlot {
    pub api_origin: String,
    pub user_id: String,
    pub owner: PhotoOwner,
    pub account_ref: String,
}

/// The picture URL of the last signed-in `LinkedIn` session reply.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SeenPhoto {
    pub public_id: String,
    pub url: Option<String>,
}

impl SeenPhoto {
    /// None for a reply that names no member.
    #[must_use]
    pub fn from_session(public_id: Option<&str>, url: Option<String>) -> Option<Self> {
        Some(Self {
            public_id: public_id?.to_owned(),
            url,
        })
    }
}

/// Bring the stored photo in line with `url`. A new query string alone does not fetch again,
/// because `LinkedIn` signs the same image anew. Returns true when the stored photo changed.
///
/// # Errors
///
/// Returns [`Error`] when the photo row cannot be read or written.
pub async fn refresh_photo<F: PhotoFetch>(
    db: &Database,
    fetch: &F,
    slot: &PhotoSlot,
    url: Option<&str>,
) -> Result<bool, Error> {
    let Some(url) = url.and_then(|url| slot.owner.allowed(url)) else {
        return delete_photo(db, slot);
    };
    let mut bare = url.clone();
    bare.set_query(None);
    bare.set_fragment(None);
    if stored(db, slot)?.is_some_and(|(source, _data)| source == bare.as_str()) {
        return Ok(false);
    }
    let Some(data) = fetch.fetch(&url).await.and_then(|bytes| data_url(&bytes)) else {
        log::warn!("photo skipped: host {}", host_of(url.as_str()));
        return delete_photo(db, slot);
    };
    save(db, slot, bare.as_str(), &data)
}

/// The stored photo of this slot as a `data:` URL.
///
/// # Errors
///
/// Returns [`Error`] when the photo row cannot be read.
pub fn photo_data(db: &Database, slot: &PhotoSlot) -> Result<Option<String>, Error> {
    Ok(stored(db, slot)?.map(|(_source, data)| data))
}

/// Delete the photo of one owner.
///
/// # Errors
///
/// Returns [`Error`] when the row cannot be deleted.
pub fn delete_photo(db: &Database, slot: &PhotoSlot) -> Result<bool, Error> {
    db.with(|conn| {
        let count = conn.execute(
            "DELETE FROM photo WHERE api_origin = ?1 AND user_id = ?2 AND owner = ?3",
            params![slot.api_origin, slot.user_id, slot.owner.as_str()],
        )?;
        Ok(count > 0)
    })
}

fn stored(db: &Database, slot: &PhotoSlot) -> Result<Option<(String, String)>, Error> {
    db.with(|conn| {
        conn.query_row(
            "SELECT source, data FROM photo
             WHERE api_origin = ?1 AND user_id = ?2 AND owner = ?3 AND account_ref = ?4",
            params![
                slot.api_origin,
                slot.user_id,
                slot.owner.as_str(),
                slot.account_ref
            ],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()
        .map_err(Error::from)
    })
}

/// Write the photo, unless the account signed out or disconnected during the fetch.
fn save(db: &Database, slot: &PhotoSlot, source: &str, data: &str) -> Result<bool, Error> {
    if slot.owner == PhotoOwner::LinkedIn && !linkedin_connected(db, slot)? {
        return Ok(false);
    }
    db.with(|conn| {
        let count = conn.execute(
            "INSERT OR REPLACE INTO photo (api_origin, user_id, owner, account_ref, source, data)
             SELECT ?1, ?2, ?3, ?4, ?5, ?6
             WHERE EXISTS (SELECT 1 FROM settings WHERE key = ?7 AND value = 'true')
               AND EXISTS (SELECT 1 FROM settings WHERE key = ?8 AND value = ?1)
               AND EXISTS (SELECT 1 FROM settings WHERE key = ?9 AND value = ?2)",
            params![
                slot.api_origin,
                slot.user_id,
                slot.owner.as_str(),
                slot.account_ref,
                source,
                data,
                KEY_SIGNED_IN,
                KEY_API_ORIGIN,
                KEY_USER_ID
            ],
        )?;
        Ok(count > 0)
    })
}

/// True when `slot` names the `LinkedIn` account that is connected now.
///
/// # Errors
///
/// Returns [`Error`] when the connector row cannot be read.
pub fn linkedin_connected(db: &Database, slot: &PhotoSlot) -> Result<bool, Error> {
    Ok(
        connector_row(db, &slot.api_origin, &slot.user_id, LINKEDIN)?.is_some_and(|row| {
            row.account_ref == slot.account_ref && row.session != "not_connected"
        }),
    )
}

/// JPEG, PNG or WebP by their first bytes. Any other content is not a photo.
fn data_url(bytes: &[u8]) -> Option<String> {
    let mime = if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        "image/jpeg"
    } else if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        "image/png"
    } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        "image/webp"
    } else {
        return None;
    };
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
    Some(format!("data:{mime};base64,{encoded}"))
}
