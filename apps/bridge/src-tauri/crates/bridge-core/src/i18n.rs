//! Bridge catalog strings, embedded from `packages/translations`.
//!
//! The UI and the tray read the same `Bridge` namespace. A missing key falls back to English.

use std::collections::HashMap;
use std::sync::OnceLock;

use serde_json::Value;

const LOCALES: &[(&str, &str)] = &[
    (
        "bg",
        include_str!(
            "../../../../../../packages/translations/src/locales/bg/platform/bridge/Bridge.json"
        ),
    ),
    (
        "cs",
        include_str!(
            "../../../../../../packages/translations/src/locales/cs/platform/bridge/Bridge.json"
        ),
    ),
    (
        "da",
        include_str!(
            "../../../../../../packages/translations/src/locales/da/platform/bridge/Bridge.json"
        ),
    ),
    (
        "de",
        include_str!(
            "../../../../../../packages/translations/src/locales/de/platform/bridge/Bridge.json"
        ),
    ),
    (
        "el",
        include_str!(
            "../../../../../../packages/translations/src/locales/el/platform/bridge/Bridge.json"
        ),
    ),
    (
        "en",
        include_str!(
            "../../../../../../packages/translations/src/locales/en/platform/bridge/Bridge.json"
        ),
    ),
    (
        "es",
        include_str!(
            "../../../../../../packages/translations/src/locales/es/platform/bridge/Bridge.json"
        ),
    ),
    (
        "et",
        include_str!(
            "../../../../../../packages/translations/src/locales/et/platform/bridge/Bridge.json"
        ),
    ),
    (
        "fi",
        include_str!(
            "../../../../../../packages/translations/src/locales/fi/platform/bridge/Bridge.json"
        ),
    ),
    (
        "fr",
        include_str!(
            "../../../../../../packages/translations/src/locales/fr/platform/bridge/Bridge.json"
        ),
    ),
    (
        "hr",
        include_str!(
            "../../../../../../packages/translations/src/locales/hr/platform/bridge/Bridge.json"
        ),
    ),
    (
        "hu",
        include_str!(
            "../../../../../../packages/translations/src/locales/hu/platform/bridge/Bridge.json"
        ),
    ),
    (
        "it",
        include_str!(
            "../../../../../../packages/translations/src/locales/it/platform/bridge/Bridge.json"
        ),
    ),
    (
        "lt",
        include_str!(
            "../../../../../../packages/translations/src/locales/lt/platform/bridge/Bridge.json"
        ),
    ),
    (
        "lv",
        include_str!(
            "../../../../../../packages/translations/src/locales/lv/platform/bridge/Bridge.json"
        ),
    ),
    (
        "nb",
        include_str!(
            "../../../../../../packages/translations/src/locales/nb/platform/bridge/Bridge.json"
        ),
    ),
    (
        "nl",
        include_str!(
            "../../../../../../packages/translations/src/locales/nl/platform/bridge/Bridge.json"
        ),
    ),
    (
        "pl",
        include_str!(
            "../../../../../../packages/translations/src/locales/pl/platform/bridge/Bridge.json"
        ),
    ),
    (
        "pt",
        include_str!(
            "../../../../../../packages/translations/src/locales/pt/platform/bridge/Bridge.json"
        ),
    ),
    (
        "ro",
        include_str!(
            "../../../../../../packages/translations/src/locales/ro/platform/bridge/Bridge.json"
        ),
    ),
    (
        "ru",
        include_str!(
            "../../../../../../packages/translations/src/locales/ru/platform/bridge/Bridge.json"
        ),
    ),
    (
        "sk",
        include_str!(
            "../../../../../../packages/translations/src/locales/sk/platform/bridge/Bridge.json"
        ),
    ),
    (
        "sl",
        include_str!(
            "../../../../../../packages/translations/src/locales/sl/platform/bridge/Bridge.json"
        ),
    ),
    (
        "sr",
        include_str!(
            "../../../../../../packages/translations/src/locales/sr/platform/bridge/Bridge.json"
        ),
    ),
    (
        "sv",
        include_str!(
            "../../../../../../packages/translations/src/locales/sv/platform/bridge/Bridge.json"
        ),
    ),
    (
        "tr",
        include_str!(
            "../../../../../../packages/translations/src/locales/tr/platform/bridge/Bridge.json"
        ),
    ),
    (
        "uk",
        include_str!(
            "../../../../../../packages/translations/src/locales/uk/platform/bridge/Bridge.json"
        ),
    ),
];

fn catalogs() -> &'static HashMap<&'static str, Value> {
    static CATALOGS: OnceLock<HashMap<&'static str, Value>> = OnceLock::new();
    CATALOGS.get_or_init(|| {
        LOCALES
            .iter()
            .map(|(code, text)| {
                let value = serde_json::from_str(text).unwrap_or(Value::Null);
                (*code, value)
            })
            .collect()
    })
}

/// Map a system tag such as `de-DE` to a catalog language code.
#[must_use]
pub fn normalize_locale(raw: &str) -> &'static str {
    let primary = raw.split(['-', '_']).next().unwrap_or("en");
    LOCALES
        .iter()
        .find(|(code, _)| *code == primary)
        .map_or("en", |(code, _)| *code)
}

#[must_use]
pub fn is_catalog_language(code: &str) -> bool {
    LOCALES.iter().any(|(known, _)| *known == code)
}

/// Read one catalog string and replace `{name}` tokens.
#[must_use]
pub fn translate(locale: &str, key: &str, vars: &[(&str, &str)]) -> String {
    let template = lookup(normalize_locale(locale), key)
        .or_else(|| lookup("en", key))
        .unwrap_or_else(|| key.to_owned());
    interpolate(&template, vars)
}

fn lookup(locale: &str, key: &str) -> Option<String> {
    let mut value = catalogs().get(locale)?;
    for part in key.split('.') {
        value = value.get(part)?;
    }
    value.as_str().map(str::to_owned)
}

fn interpolate(template: &str, vars: &[(&str, &str)]) -> String {
    let mut out = String::new();
    let mut rest = template;
    while let Some((before, after_brace)) = rest.split_once('{') {
        out.push_str(before);
        let Some((name, after)) = after_brace.split_once('}') else {
            out.push('{');
            out.push_str(after_brace);
            return out;
        };
        if let Some((_, value)) = vars.iter().find(|(key, _)| *key == name) {
            out.push_str(value);
        } else {
            out.push('{');
            out.push_str(name);
            out.push('}');
        }
        rest = after;
    }
    out.push_str(rest);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn locale_falls_back_and_keeps_unknown_tokens() {
        assert_eq!(normalize_locale("de-DE"), "de");
        assert_eq!(normalize_locale("xx"), "en");
        assert_eq!(translate("en", "Tray.SyncNow", &[]), "Sync now");
        assert_eq!(
            translate("en", "Tray.NextSync", &[("time", "14:30")]),
            "Next sync: 14:30"
        );
        assert_eq!(translate("en", "Tray.Missing", &[]), "Tray.Missing");
    }
}
