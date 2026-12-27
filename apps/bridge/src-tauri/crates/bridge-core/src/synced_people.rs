//! The people that runs added or read, as the People view shows them.
//!
//! The server keeps the list, so it covers every computer of the user. Nothing here is stored
//! on this computer.

use std::collections::HashMap;
use std::sync::{MutexGuard, PoisonError};

use jiff::tz::TimeZone;
use jiff::Timestamp;
use serde::Deserialize;
use uuid::Uuid;

use crate::account::BridgeCore;
use crate::api::devices::join_origin;
use crate::error::Error;
use crate::photo::photo_at;
use crate::shell::format_when;

const PAGE_SIZE: u32 = 50;

/// How the newest attempt to read the `LinkedIn` profile of a person ended.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProfileResult {
    Saved,
    Failed,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SyncedPerson {
    pub id: String,
    pub name: String,
    pub headline: Option<String>,
    pub has_photo: bool,
    /// False for a person who was in Bondery before the run.
    pub added: bool,
    pub profile: Option<ProfileResult>,
    /// The server's time. Two reads of the same record give the same text.
    pub synced_at: String,
    /// The same time in words, in the language and zone of the app.
    pub when: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SyncedPeople {
    pub people: Vec<SyncedPerson>,
    pub total: u32,
    pub has_more: bool,
}

/// How to write a time for the user.
pub struct WhenFormat<'a> {
    pub locale: &'a str,
    pub now_unix: i64,
    pub time_zone: TimeZone,
}

/// The photo addresses of the people one user has seen in the list. The webview asks for a
/// photo by person and never names an address.
#[derive(Default)]
pub struct PersonPhotos {
    owner: String,
    urls: HashMap<String, String>,
}

#[derive(Deserialize)]
struct Page {
    pagination: Pagination,
    people: Vec<Row>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Pagination {
    has_more: bool,
    total_count: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Row {
    added: bool,
    avatar: Option<String>,
    first_name: String,
    headline: Option<String>,
    id: String,
    last_name: Option<String>,
    profile: Option<ProfileResult>,
    synced_at: String,
}

impl Row {
    fn into_person(self, format: &WhenFormat<'_>) -> SyncedPerson {
        let unix = self
            .synced_at
            .parse::<Timestamp>()
            .map_or(0, Timestamp::as_second);
        let last = self.last_name.unwrap_or_default();
        SyncedPerson {
            id: self.id,
            name: format!("{} {last}", self.first_name).trim().to_owned(),
            headline: self.headline.filter(|text| !text.trim().is_empty()),
            has_photo: self.avatar.is_some(),
            added: self.added,
            profile: self.profile,
            when: format_when(unix, format.now_unix, &format.time_zone, format.locale),
            synced_at: self.synced_at,
        }
    }
}

impl BridgeCore {
    /// One page of the people that runs added or read, newest first.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the account is signed out, the server cannot be reached, or its
    /// answer cannot be read.
    pub async fn synced_people(
        &self,
        search: &str,
        offset: u32,
        format: &WhenFormat<'_>,
    ) -> Result<SyncedPeople, Error> {
        let account = self.db.account()?;
        let (Some(origin), Some(user_id), Some(base)) =
            (account.api_origin, account.user_id, account.resource)
        else {
            return Err(Error::InvalidGrant);
        };
        let token = self.refresh_access_token().await?;
        self.bind_device(&origin, &user_id)?;
        let mut url = url::Url::parse(&join_origin(&base, "bridge/people")?)
            .map_err(|_error| Error::ExchangeFailed)?;
        url.query_pairs_mut()
            .append_pair("limit", &PAGE_SIZE.to_string())
            .append_pair("offset", &offset.to_string());
        if !search.trim().is_empty() {
            url.query_pairs_mut().append_pair("search", search.trim());
        }
        let response = self.http.get_bearer(url.as_str(), &token).await?;
        if response.status != 200 {
            return Err(response.rejection(url.as_str()));
        }
        let page: Page = serde_json::from_str(&response.body)
            .map_err(|_error| response.rejection(url.as_str()))?;
        self.keep_photo_urls(&user_id, &page.people);
        Ok(SyncedPeople {
            people: page
                .people
                .into_iter()
                .map(|row| row.into_person(format))
                .collect(),
            total: page.pagination.total_count,
            has_more: page.pagination.has_more,
        })
    }

    /// The photo of a person from the list, as a `data:` URL. A failure means no photo.
    pub async fn synced_person_photo(&self, person_id: &str) -> Option<String> {
        let user_id = self
            .db
            .account()
            .ok()
            .filter(|row| row.signed_in)?
            .user_id?;
        let url = {
            let photos = self.person_photos();
            if photos.owner != user_id {
                return None;
            }
            photos.urls.get(person_id)?.clone()
        };
        photo_at(&self.photo_fetch, &url).await
    }

    /// Open one person in the web app.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the identifier is not a UUID or the browser cannot open.
    pub fn open_person(&self, person_id: &str) -> Result<(), Error> {
        let id = Uuid::parse_str(person_id)
            .map_err(|_error| Error::Message("Unknown person.".to_owned()))?;
        self.open_stored_url(&format!("/app/person/{id}"))
    }

    fn keep_photo_urls(&self, user_id: &str, rows: &[Row]) {
        let mut photos = self.person_photos();
        if photos.owner != user_id {
            user_id.clone_into(&mut photos.owner);
            photos.urls.clear();
        }
        for row in rows {
            match &row.avatar {
                Some(url) => photos.urls.insert(row.id.clone(), url.clone()),
                None => photos.urls.remove(&row.id),
            };
        }
    }

    fn person_photos(&self) -> MutexGuard<'_, PersonPhotos> {
        self.person_photos
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}

#[cfg(test)]
#[path = "synced_people_tests.rs"]
mod tests;
