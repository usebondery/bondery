use crate::error::Error;
use crate::schemas::bridge_manifest::BridgeManifest;

#[derive(Debug)]
pub struct ServerManifest {
    pub api_base_url: String,
    pub webapp_url: String,
    pub min_bridge_version: String,
    pub linkedin_connection_sync: bool,
    pub authorization_endpoint: String,
    pub token_endpoint: String,
    pub revocation_endpoint: String,
    pub issuer: String,
    pub client_id: String,
    pub scopes: Vec<String>,
}

impl ServerManifest {
    pub fn scope(&self) -> String {
        self.scopes.join(" ")
    }
}

pub fn parse_manifest(body: &str, host: &str) -> Result<ServerManifest, Error> {
    let parsed: BridgeManifest =
        serde_json::from_str(body).map_err(|_error| Error::BadManifest {
            host: host.to_owned(),
        })?;
    let value = serde_json::to_value(&parsed)?;
    let api_base_url = required_string(&value, &["apiBaseUrl"], host)?;
    let webapp_url = required_string(&value, &["webappUrl"], host)?;
    let minimum = required_string(&value, &["minBridgeVersion"], host)?;
    let sync = value
        .pointer("/capabilities/linkedinConnectionSync")
        .and_then(serde_json::Value::as_bool)
        .ok_or_else(|| Error::BadManifest {
            host: host.to_owned(),
        })?;
    let authorization_endpoint =
        required_string(&value, &["oauth", "authorizationEndpoint"], host)?;
    let token_endpoint = required_string(&value, &["oauth", "tokenEndpoint"], host)?;
    let revocation_endpoint = required_string(&value, &["oauth", "revocationEndpoint"], host)?;
    let issuer = required_string(&value, &["oauth", "issuer"], host)?;
    let client_id = required_string(&value, &["oauth", "clientId"], host)?;
    if client_id != "bondery-bridge" {
        return Err(Error::BadManifest {
            host: host.to_owned(),
        });
    }
    let scopes = value
        .pointer("/oauth/scopes")
        .and_then(|item| item.as_array())
        .ok_or_else(|| Error::BadManifest {
            host: host.to_owned(),
        })?;
    let scopes = scopes
        .iter()
        .filter_map(|item| item.as_str().map(str::to_owned))
        .filter(|item| !item.is_empty())
        .collect::<Vec<_>>();
    if scopes.is_empty() || parse_semver(&minimum).is_none() {
        return Err(Error::BadManifest {
            host: host.to_owned(),
        });
    }
    for endpoint in [
        api_base_url.as_str(),
        webapp_url.as_str(),
        authorization_endpoint.as_str(),
        token_endpoint.as_str(),
        revocation_endpoint.as_str(),
        issuer.as_str(),
    ] {
        require_http_url(endpoint, host)?;
    }
    Ok(ServerManifest {
        api_base_url,
        webapp_url,
        min_bridge_version: minimum,
        linkedin_connection_sync: sync,
        authorization_endpoint,
        token_endpoint,
        revocation_endpoint,
        issuer,
        client_id,
        scopes,
    })
}

pub fn app_is_too_old(app_version: &str, minimum: &str, host: &str) -> Result<bool, Error> {
    let app = parse_semver(app_version).ok_or_else(|| {
        Error::Message("The Bridge version is not a three-part semver.".to_owned())
    })?;
    let minimum = parse_semver(minimum).ok_or_else(|| Error::BadManifest {
        host: host.to_owned(),
    })?;
    Ok(app < minimum)
}

fn required_string(value: &serde_json::Value, path: &[&str], host: &str) -> Result<String, Error> {
    let mut pointer = String::new();
    for segment in path {
        pointer.push('/');
        pointer.push_str(segment);
    }
    value
        .pointer(&pointer)
        .and_then(|item| item.as_str())
        .filter(|item| !item.is_empty())
        .map(str::to_owned)
        .ok_or_else(|| Error::BadManifest {
            host: host.to_owned(),
        })
}

fn require_http_url(value: &str, host: &str) -> Result<(), Error> {
    let url = url::Url::parse(value).map_err(|_error| Error::BadManifest {
        host: host.to_owned(),
    })?;
    let url_host = url.host_str().ok_or_else(|| Error::BadManifest {
        host: host.to_owned(),
    })?;
    match url.scheme() {
        "https" => Ok(()),
        "http" if url_host == "localhost" || url_host == "127.0.0.1" => Ok(()),
        _ => Err(Error::BadManifest {
            host: host.to_owned(),
        }),
    }
}

fn parse_semver(value: &str) -> Option<(u64, u64, u64)> {
    let mut parts = value.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next()?.parse().ok()?;
    let patch = parts.next()?.parse().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some((major, minor, patch))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_compare_uses_numeric_parts() {
        assert!(!app_is_too_old("0.1.0", "0.1.0", "host").expect("eq"));
        assert!(app_is_too_old("0.1.0", "0.1.1", "host").expect("patch"));
        assert!(app_is_too_old("0.1.9", "0.2.0", "host").expect("minor"));
        assert!(app_is_too_old("0.9.9", "1.0.0", "host").expect("major"));
        assert!(!app_is_too_old("1.2.3", "1.2.2", "host").expect("newer"));
        app_is_too_old("0.1.0", "1.2", "host").expect_err("short version");
    }
}
