//! Tray badge and hover text. Status comes from the projection. This module does not choose it again.

use crate::i18n::translate;
use crate::sync::state::StatusProjection;

/// Corner badge on the Bondery logo. `None` is the plain mark.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TrayBadge {
    None,
    Syncing,
    Paused,
    Waiting,
    Attention,
    Stopped,
    SignedOut,
}

impl TrayBadge {
    /// Map a projected connector status onto a badge. Unknown codes use [`Self::Attention`].
    #[must_use]
    pub fn from_status(status: &str) -> Self {
        match status {
            "watching" | "synced_elsewhere" | "ok" => Self::None,
            "syncing" => Self::Syncing,
            "paused" => Self::Paused,
            "throttled" | "offline" | "server_unreachable" => Self::Waiting,
            "restricted" => Self::Stopped,
            "signed_out" => Self::SignedOut,
            _ => Self::Attention,
        }
    }

    /// Read the badge from V9's projected status.
    #[must_use]
    pub fn from_projection(projection: &StatusProjection) -> Self {
        Self::from_status(&projection.status_code())
    }

    /// Catalog key for the short hover label.
    #[must_use]
    pub const fn hover_key(self) -> &'static str {
        match self {
            Self::None => "Tray.HoverLabel.none",
            Self::Syncing => "Tray.HoverLabel.syncing",
            Self::Paused => "Tray.HoverLabel.paused",
            Self::Waiting => "Tray.HoverLabel.waiting",
            Self::Attention => "Tray.HoverLabel.attention",
            Self::Stopped => "Tray.HoverLabel.stopped",
            Self::SignedOut => "Tray.HoverLabel.signed_out",
        }
    }

    /// The short status label: popup title, sidebar dot text, and hover text.
    #[must_use]
    pub fn label(self, locale: &str) -> String {
        translate(locale, self.hover_key(), &[])
    }

    /// File stem for the generated tray PNG.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::None => "none",
            Self::Syncing => "syncing",
            Self::Paused => "paused",
            Self::Waiting => "waiting",
            Self::Attention => "attention",
            Self::Stopped => "stopped",
            Self::SignedOut => "signed_out",
        }
    }
}

/// Hover and accessibility text: `Bondery Bridge: {label}`.
#[must_use]
pub fn hover_text(locale: &str, badge: TrayBadge) -> String {
    let label = badge.label(locale);
    translate(locale, "Tray.Hover", &[("label", &label)])
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sync::state::{project_status, StatusFacts};

    fn baseline() -> StatusFacts {
        StatusFacts {
            signed_in: true,
            previously_signed_in: true,
            update_required: false,
            server_supports_sync: true,
            linkedin_connected: true,
            auth_required: false,
            challenge: false,
            check_in_due: false,
            restricted: false,
            paused: false,
            syncing: false,
            throttled: false,
            throttle_day: "Thursday".to_owned(),
            offline: false,
            server_unreachable: false,
            server_host: "bondery.example.com".to_owned(),
            synced_elsewhere: false,
            elsewhere_computer: "MacBook Pro".to_owned(),
            elsewhere_time: "14:30".to_owned(),
            watching: false,
            last_sync_time: "2 h ago".to_owned(),
            added_count: 3,
            lease_allows_sync: true,
            days_since_success: Some(0),
            last_success_unix: Some(1_700_000_000),
            throttle_streak: 0,
        }
    }

    fn facts_for(status: &str) -> StatusFacts {
        let mut facts = baseline();
        match status {
            "signed_out" => facts.signed_in = false,
            "update_required" => facts.update_required = true,
            "unsupported_server" => facts.server_supports_sync = false,
            "linkedin_not_connected" => facts.linkedin_connected = false,
            "auth_required" => facts.auth_required = true,
            "check_in" => facts.check_in_due = true,
            "restricted" => facts.restricted = true,
            "paused" => facts.paused = true,
            "syncing" => facts.syncing = true,
            "throttled" => facts.throttled = true,
            "offline" => facts.offline = true,
            "server_unreachable" => facts.server_unreachable = true,
            "synced_elsewhere" => facts.synced_elsewhere = true,
            "watching" => facts.watching = true,
            "ok" => {}
            "stale" => facts.days_since_success = Some(3),
            other => panic!("unknown status {other}"),
        }
        facts
    }

    #[test]
    fn every_projected_status_maps_to_a_badge_and_hover_text() {
        let cases = [
            ("watching", TrayBadge::None, "Bondery Bridge: Up to date"),
            (
                "synced_elsewhere",
                TrayBadge::None,
                "Bondery Bridge: Up to date",
            ),
            ("ok", TrayBadge::None, "Bondery Bridge: Up to date"),
            (
                "syncing",
                TrayBadge::Syncing,
                "Bondery Bridge: Synchronizing",
            ),
            ("paused", TrayBadge::Paused, "Bondery Bridge: Paused"),
            ("throttled", TrayBadge::Waiting, "Bondery Bridge: Waiting"),
            ("offline", TrayBadge::Waiting, "Bondery Bridge: Waiting"),
            (
                "server_unreachable",
                TrayBadge::Waiting,
                "Bondery Bridge: Waiting",
            ),
            (
                "linkedin_not_connected",
                TrayBadge::Attention,
                "Bondery Bridge: Action needed",
            ),
            (
                "auth_required",
                TrayBadge::Attention,
                "Bondery Bridge: Action needed",
            ),
            (
                "check_in",
                TrayBadge::Attention,
                "Bondery Bridge: Action needed",
            ),
            (
                "update_required",
                TrayBadge::Attention,
                "Bondery Bridge: Action needed",
            ),
            (
                "unsupported_server",
                TrayBadge::Attention,
                "Bondery Bridge: Action needed",
            ),
            (
                "stale",
                TrayBadge::Attention,
                "Bondery Bridge: Action needed",
            ),
            ("restricted", TrayBadge::Stopped, "Bondery Bridge: Stopped"),
            (
                "signed_out",
                TrayBadge::SignedOut,
                "Bondery Bridge: Not signed in",
            ),
        ];
        for (status, badge, hover) in cases {
            let projection = project_status(&facts_for(status));
            assert_eq!(projection.status_code(), status, "{status}");
            let actual = TrayBadge::from_projection(&projection);
            assert_eq!(actual, badge, "{status}");
            assert_eq!(hover_text("en", actual), hover, "{status}");
        }
    }

    #[test]
    fn challenge_uses_the_attention_badge() {
        let mut facts = baseline();
        facts.challenge = true;
        let projection = project_status(&facts);
        assert_eq!(projection.status_code(), "auth_required");
        assert_eq!(
            TrayBadge::from_projection(&projection),
            TrayBadge::Attention
        );
    }

    #[test]
    fn hover_text_uses_the_catalog_and_keeps_the_product_name() {
        let german = hover_text("de", TrayBadge::Paused);
        assert!(german.starts_with("Bondery Bridge:"));
        assert_ne!(german, "Bondery Bridge: Paused");
        assert_eq!(
            hover_text("en", TrayBadge::None),
            "Bondery Bridge: Up to date"
        );
    }
}
