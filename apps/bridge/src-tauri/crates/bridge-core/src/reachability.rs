//! Whether the Bondery server answered the last call. A call that failed must not look like
//! success, so every signed-in server call reports here and the status projection reads it.

use std::sync::PoisonError;

use crate::account::BridgeCore;
use crate::error::Error;

impl BridgeCore {
    /// The server accepted a request from this app version.
    pub(crate) fn note_server_answered(&self) {
        self.set_server_unreachable(false);
        self.store_update_required(false);
    }

    /// Keep what a failed server call says about the server. Other failures say nothing
    /// about it, and leave the last answer in place.
    pub(crate) fn note_server_failure(&self, error: &Error) {
        match error {
            Error::Unreachable { .. } | Error::Tls { .. } => self.set_server_unreachable(true),
            Error::AppTooOld { .. } => self.store_update_required(true),
            _ => {}
        }
    }

    pub(crate) fn set_server_unreachable(&self, unreachable: bool) {
        let mut live = self.live.lock().unwrap_or_else(PoisonError::into_inner);
        let changed = live.server_unreachable != unreachable;
        live.server_unreachable = unreachable;
        drop(live);
        if changed {
            self.touch();
        }
    }

    fn store_update_required(&self, required: bool) {
        if let Err(error) = self.mark_update_required(required) {
            log::warn!("store update state: {}", error.code());
        }
    }
}

#[cfg(test)]
#[path = "reachability_tests.rs"]
mod tests;
