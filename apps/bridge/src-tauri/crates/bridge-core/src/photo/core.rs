//! When the core fetches the photos and what the app reads of them.

use super::{linkedin_connected, photo_data, refresh_photo, PhotoOwner, PhotoSlot, SeenPhoto};
use crate::account::BridgeCore;
use crate::error::Error;
use crate::sync::state::{connector_row, LINKEDIN};

impl BridgeCore {
    pub(crate) fn note_seen_photo(&self, seen: Option<SeenPhoto>) {
        if let Some(seen) = seen {
            *self.seen_photo() = Some(seen);
        }
    }

    /// Fetch what changed since the last call. A failure is logged and leaves no photo.
    pub async fn refresh_photos(&self) {
        match self.try_refresh_photos().await {
            Ok(true) => self.touch(),
            Ok(false) => {}
            Err(error) => log::warn!("photo store: {}", error.code()),
        }
    }

    async fn try_refresh_photos(&self) -> Result<bool, Error> {
        let account = self.db.account()?;
        if !account.signed_in {
            return Ok(false);
        }
        let Some(user) = self.photo_slot(PhotoOwner::User)? else {
            return Ok(false);
        };
        let mut changed = refresh_photo(
            &self.db,
            &self.photo_fetch,
            &user,
            account.picture.as_deref(),
        )
        .await?;
        // A connect reads the session before it stores the account, so the picture waits.
        let seen = self.seen_photo().clone();
        let Some(seen) = seen else {
            return Ok(changed);
        };
        let slot = PhotoSlot {
            owner: PhotoOwner::LinkedIn,
            account_ref: seen.public_id.clone(),
            ..user
        };
        if linkedin_connected(&self.db, &slot)? {
            changed |=
                refresh_photo(&self.db, &self.photo_fetch, &slot, seen.url.as_deref()).await?;
            self.seen_photo().take_if(|waiting| *waiting == seen);
        }
        Ok(changed)
    }

    /// The stored photo of the signed-in user or of the connected `LinkedIn` account.
    pub(crate) fn stored_photo(&self, owner: PhotoOwner) -> Result<Option<String>, Error> {
        self.photo_slot(owner)?
            .map_or_else(|| Ok(None), |slot| photo_data(&self.db, &slot))
    }

    fn photo_slot(&self, owner: PhotoOwner) -> Result<Option<PhotoSlot>, Error> {
        let account = self.db.account()?;
        let (true, Some(api_origin), Some(user_id)) =
            (account.signed_in, account.api_origin, account.user_id)
        else {
            return Ok(None);
        };
        let account_ref = match owner {
            PhotoOwner::User => String::new(),
            PhotoOwner::LinkedIn => {
                let row = connector_row(&self.db, &api_origin, &user_id, LINKEDIN)?;
                match row.filter(|row| row.session != "not_connected") {
                    Some(row) => row.account_ref,
                    None => return Ok(None),
                }
            }
        };
        Ok(Some(PhotoSlot {
            api_origin,
            user_id,
            owner,
            account_ref,
        }))
    }
}
