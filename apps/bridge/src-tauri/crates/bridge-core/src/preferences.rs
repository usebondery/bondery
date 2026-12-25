//! The language and theme of the app on this computer. They are stored here, not in the
//! Bondery account, and they apply only while an account is signed in. Without one the app
//! follows the system, and the stored choice waits.

use crate::account::BridgeCore;
use crate::error::Error;
use crate::i18n::{is_catalog_language, normalize_locale};

const KEY_LANGUAGE: &str = "ui.language";
const KEY_THEME: &str = "ui.theme";

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum UiTheme {
    /// Follow the system.
    #[default]
    Auto,
    Light,
    Dark,
}

impl UiTheme {
    const fn as_str(self) -> &'static str {
        match self {
            Self::Auto => "auto",
            Self::Light => "light",
            Self::Dark => "dark",
        }
    }
}

impl BridgeCore {
    /// A stored choice, while it applies.
    fn chosen(&self, key: &str) -> Result<Option<String>, Error> {
        if !self.db.has_account()? {
            return Ok(None);
        }
        self.db.get(key)
    }

    /// The theme in effect: the chosen one, else `Auto`.
    ///
    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be read.
    pub fn ui_theme(&self) -> Result<UiTheme, Error> {
        Ok(match self.chosen(KEY_THEME)?.as_deref() {
            Some("light") => UiTheme::Light,
            Some("dark") => UiTheme::Dark,
            _ => UiTheme::Auto,
        })
    }

    /// # Errors
    ///
    /// Returns [`Error`] when the settings row cannot be written.
    pub fn set_ui_theme(&self, theme: UiTheme) -> Result<(), Error> {
        self.db.set(KEY_THEME, theme.as_str())?;
        self.touch();
        Ok(())
    }

    /// The language in effect: the chosen one, else the catalog language of `system`, else
    /// English.
    #[must_use]
    pub fn ui_language(&self, system: Option<&str>) -> String {
        let chosen = self.chosen(KEY_LANGUAGE).unwrap_or_else(|error| {
            log::warn!("read language: {}", error.code());
            None
        });
        chosen.unwrap_or_else(|| system.map_or("en", normalize_locale).to_owned())
    }

    /// # Errors
    ///
    /// Returns [`Error`] when the app has no strings for `language` or the row cannot be written.
    pub fn set_ui_language(&self, language: &str) -> Result<(), Error> {
        if !is_catalog_language(language) {
            return Err(Error::Message("Unknown language.".to_owned()));
        }
        self.db.set(KEY_LANGUAGE, language)?;
        self.touch();
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::account::{CoreConfig, MemorySecretStore};
    use crate::settings::SessionWrite;

    fn sign_in(core: &BridgeCore) {
        core.db
            .save_session(&SessionWrite {
                signed_in: true,
                user_id: "user-1".to_owned(),
                display_name: "Ada".to_owned(),
                email: "ada@example.com".to_owned(),
                picture: None,
                server_address: "https://app.example.test".to_owned(),
                api_origin: "https://api.example.test".to_owned(),
                supports_sync: true,
                token_endpoint: String::new(),
                revocation_endpoint: String::new(),
                client_id: "bondery-bridge".to_owned(),
                resource: "https://api.example.test".to_owned(),
                issuer: String::new(),
            })
            .expect("session");
    }

    fn effective(core: &BridgeCore) -> (UiTheme, String) {
        (
            core.ui_theme().expect("theme"),
            core.ui_language(Some("fr-FR")),
        )
    }

    #[test]
    fn a_stored_choice_applies_only_while_an_account_is_signed_in() {
        let dir = std::env::temp_dir().join(format!("bridge-prefs-{}", uuid::Uuid::now_v7()));
        let core = open(&dir);
        core.set_ui_theme(UiTheme::Dark).expect("theme");
        core.set_ui_language("de").expect("language");
        let system = (UiTheme::Auto, "fr".to_owned());
        let stored = (UiTheme::Dark, "de".to_owned());
        assert_eq!(effective(&core), system);

        sign_in(&core);
        assert_eq!(effective(&core), stored);
        core.db.expire_session().expect("expired");
        assert_eq!(effective(&core), stored);
        assert!(core.db.has_account().expect("account"));

        sign_in(&core);
        core.db.set_signed_in(false).expect("sign out");
        assert_eq!(effective(&core), system);
        assert!(!core.db.has_account().expect("account"));
        sign_in(&core);
        assert_eq!(effective(&core), stored);
        drop(core);
        if let Err(error) = std::fs::remove_dir_all(dir) {
            log::warn!("remove temp prefs dir: {error}");
        }
    }

    fn open(dir: &std::path::Path) -> BridgeCore {
        BridgeCore::open_with(
            dir,
            CoreConfig {
                default_server: "https://app.example.test".to_owned(),
                version: "0.1.0".to_owned(),
                platform: None,
                computer_name: "Laptop".to_owned(),
            },
            Arc::new(MemorySecretStore::new()),
            Arc::new(|_| Ok(())),
        )
        .expect("open")
    }

    #[test]
    fn the_system_decides_until_the_user_chooses() {
        let dir = std::env::temp_dir().join(format!("bridge-prefs-{}", uuid::Uuid::now_v7()));
        let core = open(&dir);
        sign_in(&core);
        assert_eq!(core.ui_theme().expect("theme"), UiTheme::Auto);
        assert_eq!(core.ui_language(Some("de-DE")), "de");
        assert_eq!(core.ui_language(Some("ja-JP")), "en");
        assert_eq!(core.ui_language(None), "en");

        core.set_ui_language("cs").expect("language");
        core.set_ui_theme(UiTheme::Dark).expect("theme");
        core.set_ui_language("de-DE").expect_err("a tag");
        core.set_ui_language("xx").expect_err("unknown");
        drop(core);

        let again = open(&dir);
        assert_eq!(again.ui_language(Some("de-DE")), "cs");
        assert_eq!(again.ui_theme().expect("theme"), UiTheme::Dark);
        again.set_ui_theme(UiTheme::Auto).expect("back");
        assert_eq!(again.ui_theme().expect("theme"), UiTheme::Auto);
        drop(again);
        if let Err(error) = std::fs::remove_dir_all(dir) {
            log::warn!("remove temp prefs dir: {error}");
        }
    }
}
