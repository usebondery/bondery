//! The main window view as the UI reads it. `bridge-core` has no `specta`, so the shell
//! mirrors its types at this boundary.

use bridge_core::UiTheme;
use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum MainView {
    Welcome,
    Connect,
    Done,
    Sync,
    People,
    General,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ViewTarget {
    pub view: MainView,
    pub linkedin_connected_notice: bool,
}

impl From<bridge_core::MainView> for MainView {
    fn from(view: bridge_core::MainView) -> Self {
        match view {
            bridge_core::MainView::Welcome => Self::Welcome,
            bridge_core::MainView::Connect => Self::Connect,
            bridge_core::MainView::Done => Self::Done,
            bridge_core::MainView::Sync => Self::Sync,
            bridge_core::MainView::People => Self::People,
            bridge_core::MainView::General => Self::General,
        }
    }
}

impl From<bridge_core::ViewTarget> for ViewTarget {
    fn from(target: bridge_core::ViewTarget) -> Self {
        Self {
            view: target.view.into(),
            linkedin_connected_notice: target.linkedin_connected_notice,
        }
    }
}

/// Mirror of the core badge. The UI picks its status image and dot colour from it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum TrayBadge {
    None,
    Syncing,
    Paused,
    Waiting,
    Attention,
    Stopped,
}

impl From<bridge_core::TrayBadge> for TrayBadge {
    fn from(badge: bridge_core::TrayBadge) -> Self {
        match badge {
            bridge_core::TrayBadge::None => Self::None,
            bridge_core::TrayBadge::Syncing => Self::Syncing,
            bridge_core::TrayBadge::Paused => Self::Paused,
            bridge_core::TrayBadge::Waiting => Self::Waiting,
            bridge_core::TrayBadge::Attention => Self::Attention,
            bridge_core::TrayBadge::Stopped => Self::Stopped,
        }
    }
}

/// Mirror of the core result.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum ProfileResult {
    Saved,
    Failed,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SyncedPerson {
    pub id: String,
    pub name: String,
    pub headline: Option<String>,
    pub has_photo: bool,
    pub added: bool,
    pub profile: Option<ProfileResult>,
    pub synced_at: String,
    pub when: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SyncedPeople {
    pub people: Vec<SyncedPerson>,
    pub total: u32,
    pub has_more: bool,
}

impl From<bridge_core::SyncedPerson> for SyncedPerson {
    fn from(person: bridge_core::SyncedPerson) -> Self {
        Self {
            id: person.id,
            name: person.name,
            headline: person.headline,
            has_photo: person.has_photo,
            added: person.added,
            profile: person.profile.map(|result| match result {
                bridge_core::ProfileResult::Saved => ProfileResult::Saved,
                bridge_core::ProfileResult::Failed => ProfileResult::Failed,
            }),
            synced_at: person.synced_at,
            when: person.when,
        }
    }
}

impl From<bridge_core::SyncedPeople> for SyncedPeople {
    fn from(page: bridge_core::SyncedPeople) -> Self {
        Self {
            people: page.people.into_iter().map(SyncedPerson::from).collect(),
            total: page.total,
            has_more: page.has_more,
        }
    }
}

#[derive(Clone, Debug, Serialize, Type)]
pub struct PrimaryAction {
    pub id: String,
    pub label: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Type)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum TrayRow {
    Separator,
    /// An empty `id` is a row that only informs.
    Action {
        id: String,
        label: String,
        enabled: bool,
        primary: bool,
    },
}

#[derive(Clone, Debug, Serialize, Type)]
pub struct TrayPopupView {
    pub badge: TrayBadge,
    /// The accessible name of the menu, the same text as the tray hover.
    pub label: String,
    pub title: String,
    pub line: Option<String>,
    pub rows: Vec<TrayRow>,
}

/// A button of the custom title bar.
#[derive(Clone, Copy, Debug, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum WindowAction {
    Minimize,
    ToggleMaximize,
    Close,
}

/// The theme the user chose. `auto` follows the system.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum ThemeChoice {
    Auto,
    Light,
    Dark,
}

impl From<UiTheme> for ThemeChoice {
    fn from(theme: UiTheme) -> Self {
        match theme {
            UiTheme::Auto => Self::Auto,
            UiTheme::Light => Self::Light,
            UiTheme::Dark => Self::Dark,
        }
    }
}

impl From<ThemeChoice> for UiTheme {
    fn from(theme: ThemeChoice) -> Self {
        match theme {
            ThemeChoice::Auto => Self::Auto,
            ThemeChoice::Light => Self::Light,
            ThemeChoice::Dark => Self::Dark,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Type)]
pub struct UiPreferences {
    /// The language the app shows, already resolved.
    pub language: String,
    pub theme: ThemeChoice,
}

impl From<MainView> for bridge_core::MainView {
    fn from(view: MainView) -> Self {
        match view {
            MainView::Welcome => Self::Welcome,
            MainView::Connect => Self::Connect,
            MainView::Done => Self::Done,
            MainView::Sync => Self::Sync,
            MainView::People => Self::People,
            MainView::General => Self::General,
        }
    }
}
