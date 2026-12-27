//! Which view the main window opens: at launch, after a `LinkedIn` connect attempt, and which
//! views it may show at all.

use std::sync::PoisonError;

use crate::account::BridgeCore;
use crate::error::Error;
use crate::sync::state::load_facts;

/// A view of the main window. `Welcome` includes the macOS Move step.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MainView {
    Welcome,
    Connect,
    Done,
    Sync,
    People,
    General,
}

/// The view to show, and whether Sync shows the "`LinkedIn` connected" notice.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ViewTarget {
    pub view: MainView,
    pub linkedin_connected_notice: bool,
}

/// What decides the view when the user starts the app.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[expect(
    clippy::struct_excessive_bools,
    reason = "LaunchFacts is the UX launch table input; each bool is one independent condition"
)]
pub struct LaunchFacts {
    pub signed_in: bool,
    pub linkedin_connected: bool,
    pub linkedin_deferred: bool,
    pub show_move: bool,
}

/// The view for a launch that the user started.
#[must_use]
pub const fn launch_view(facts: &LaunchFacts) -> MainView {
    if facts.show_move || !facts.signed_in {
        return MainView::Welcome;
    }
    if !facts.linkedin_connected && !facts.linkedin_deferred {
        return MainView::Connect;
    }
    MainView::Sync
}

/// The view the window shows when `asked` for one. Signed out that is Welcome, the sign-in.
/// Signed in, Welcome stays possible: the Move step and a change of server use it.
#[must_use]
pub const fn allowed_view(asked: MainView, signed_in: bool) -> MainView {
    if signed_in {
        asked
    } else {
        MainView::Welcome
    }
}

/// Where the main window goes when the connect flow enters `phase`.
pub fn landing(phase: &str, setup_done: bool) -> Option<ViewTarget> {
    let (view, linkedin_connected_notice) = match phase {
        "connected" if setup_done => (MainView::Sync, true),
        "connected" => (MainView::Done, false),
        "closed" | "wrong_account" => (MainView::Connect, false),
        _ => return None,
    };
    Some(ViewTarget {
        view,
        linkedin_connected_notice,
    })
}

impl BridgeCore {
    /// The view for a launch that the user started. `show_move` is the macOS Move step.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the account, connector, or settings rows cannot be read.
    pub fn launch_view(&self, show_move: bool) -> Result<MainView, Error> {
        let live = self
            .live
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone();
        let facts = load_facts(&self.db, &live, crate::linkedin::now_ms() / 1000)?;
        Ok(launch_view(&LaunchFacts {
            signed_in: facts.signed_in,
            linkedin_connected: facts.linkedin_connected,
            linkedin_deferred: self.db.linkedin_deferred()?,
            show_move,
        }))
    }

    /// The gate for the app views and the tray rows. A session that the server ended counts as
    /// signed out, as in the web app. An unreadable store does too.
    #[must_use]
    pub fn is_signed_in(&self) -> bool {
        self.db.account().map_or_else(
            |error| {
                log::warn!("read account: {}", error.code());
                false
            },
            |account| account.signed_in,
        )
    }

    /// Store that setup is complete. The Done view already said that the app stays in the
    /// tray, so the hint counts as shown.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when a settings row cannot be written.
    pub fn finish_setup(&self) -> Result<(), Error> {
        self.db.set_setup_done()?;
        self.db.set_tray_hint_shown()
    }

    /// True the first time only: the caller shows the "still running" hint.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be read or written.
    pub fn take_tray_hint(&self) -> Result<bool, Error> {
        if self.db.tray_hint_shown()? {
            return Ok(false);
        }
        self.db.set_tray_hint_shown()?;
        Ok(true)
    }
}

#[cfg(test)]
#[path = "launch_tests.rs"]
mod tests;
