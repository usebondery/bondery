use std::error::Error as StdError;

use crate::api::address::InsecureRedirect;

/// Failures the account flow can show or store.
///
/// Display text for sign-in and discovery is the product copy.
/// Other variants stay short and never include a token.
#[derive(Debug, thiserror::Error)]
#[expect(
    clippy::error_impl_error,
    reason = "the crate exports one error type, and callers already import bridge_core::Error"
)]
pub enum Error {
    #[error("Can't reach {host}. Check the address and your internet connection.")]
    Unreachable { host: String },

    #[error(
        "{host} isn't a Bondery server. Enter the address you use to open Bondery in your browser."
    )]
    NotBondery { host: String },

    #[error(
        "{host} isn't a Bondery server. Enter the address you use to open Bondery in your browser."
    )]
    BadManifest { host: String },

    #[error(
        "{host} runs an older Bondery that can't sync. Ask whoever runs it to update Bondery."
    )]
    ServerTooOld { host: String },

    #[error("{host} needs a newer Bondery Bridge.")]
    AppTooOld { host: String },

    #[error(
        "Bondery Bridge can't confirm that {host} is secure, so it won't connect. Ask whoever runs the server to fix its certificate."
    )]
    Tls { host: String },

    #[error("Enter an address that starts with https://.")]
    HttpRefused,

    #[error("You cancelled sign-in in your browser.")]
    Denied,

    #[error("Sign-in took too long. Try again.")]
    TimedOut,

    #[error("Sign-in didn't finish. Try again.")]
    ExchangeFailed,

    #[error("Sign-in didn't finish. Try again.")]
    StateMismatch,

    #[error("Bondery Bridge couldn't open your browser.")]
    Browser,

    #[error("Bondery Bridge can't open the system keychain, so it won't store the sign-in.")]
    KeychainUnavailable,

    #[error("This computer's system is not supported by Bondery Bridge.")]
    UnsupportedPlatform,

    #[error("Bondery Bridge is still finishing sign-in.")]
    SignInInProgress,

    #[error("Sign-in cancelled.")]
    Cancelled,

    #[error("The server rejected the refresh token.")]
    InvalidGrant,

    #[error(transparent)]
    Sqlite(#[from] rusqlite::Error),

    #[error(transparent)]
    Io(#[from] std::io::Error),

    #[error(transparent)]
    Json(#[from] serde_json::Error),

    #[error("{0}")]
    Message(String),
}

impl Error {
    #[must_use]
    pub const fn is_app_too_old(&self) -> bool {
        matches!(self, Self::AppTooOld { .. })
    }

    #[must_use]
    pub fn is_throttled(&self) -> bool {
        matches!(self, Self::Message(text) if text == "throttled")
    }

    #[must_use]
    pub const fn code(&self) -> &'static str {
        match self {
            Self::Unreachable { .. } => "unreachable",
            Self::NotBondery { .. } | Self::BadManifest { .. } => "not_bondery",
            Self::ServerTooOld { .. } => "server_too_old",
            Self::AppTooOld { .. } => "app_too_old",
            Self::Tls { .. } => "tls",
            Self::HttpRefused => "http",
            Self::Denied => "denied",
            Self::TimedOut => "timeout",
            Self::ExchangeFailed | Self::StateMismatch => "exchange_failed",
            Self::Browser => "browser",
            Self::Cancelled => "cancelled",
            Self::SignInInProgress => "in_progress",
            Self::KeychainUnavailable => "keychain",
            Self::UnsupportedPlatform => "platform",
            Self::InvalidGrant => "invalid_grant",
            Self::Sqlite(_) | Self::Io(_) | Self::Json(_) | Self::Message(_) => "internal",
        }
    }

    #[must_use]
    pub const fn host(&self) -> Option<&str> {
        match self {
            Self::Unreachable { host }
            | Self::NotBondery { host }
            | Self::BadManifest { host }
            | Self::ServerTooOld { host }
            | Self::AppTooOld { host }
            | Self::Tls { host } => Some(host.as_str()),
            _ => None,
        }
    }
}

pub fn host_of(url: &str) -> String {
    url::Url::parse(url)
        .ok()
        .and_then(|parsed| parsed.host_str().map(str::to_owned))
        .filter(|host| !host.is_empty())
        .unwrap_or_else(|| "server".to_owned())
}

pub fn transport_failure(error: &reqwest::Error, host: &str) -> Error {
    if is_insecure_redirect(error) || error_chain_is_tls(error) {
        return Error::Tls {
            host: host.to_owned(),
        };
    }
    Error::Unreachable {
        host: host.to_owned(),
    }
}

fn is_insecure_redirect(error: &reqwest::Error) -> bool {
    error.is_redirect()
        && error
            .source()
            .is_some_and(<dyn StdError>::is::<InsecureRedirect>)
}

fn error_chain_is_tls(error: &dyn StdError) -> bool {
    let mut current = Some(error);
    while let Some(item) = current {
        let text = item.to_string().to_ascii_lowercase();
        if text.contains("certificate") || text.contains("tls") || text.contains("rustls") {
            return true;
        }
        current = item.source();
    }
    false
}
