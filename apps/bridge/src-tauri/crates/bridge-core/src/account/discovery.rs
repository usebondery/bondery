use crate::account::manifest::{app_is_too_old, parse_manifest, ServerManifest};
use crate::api::client::ApiClient;
use crate::error::Error;

#[derive(Debug)]
pub struct Discovered {
    /// Where the server says its webapp is. This is the server the app remembers and names,
    /// whichever of its addresses was typed.
    pub webapp_origin: String,
    pub host: String,
    pub manifest: ServerManifest,
}

pub struct NormalisedAddress {
    pub origin: String,
    pub host: String,
}

pub fn normalise_server_address(input: &str) -> Result<NormalisedAddress, Error> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err(Error::NotBondery {
            host: String::new(),
        });
    }
    let with_scheme = if trimmed.contains("://") {
        trimmed.to_owned()
    } else {
        format!("https://{trimmed}")
    };
    let url = url::Url::parse(&with_scheme).map_err(|_error| Error::NotBondery {
        host: trimmed.to_owned(),
    })?;
    if !url.username().is_empty() || url.password().is_some() {
        return Err(Error::NotBondery {
            host: display_host(&url),
        });
    }
    let host = display_host(&url);
    if host == "server" {
        return Err(Error::NotBondery { host });
    }
    match url.scheme() {
        "https" => {}
        "http" if matches!(url.host_str(), Some("localhost" | "127.0.0.1")) => {}
        "http" => return Err(Error::HttpRefused),
        _ => return Err(Error::NotBondery { host }),
    }
    Ok(NormalisedAddress {
        origin: origin_of(&url),
        host,
    })
}

pub async fn discover(
    http: &ApiClient,
    address: &str,
    app_version: &str,
) -> Result<Discovered, Error> {
    let address = normalise_server_address(address)?;
    let body = fetch_manifest(http, &address).await?;
    let manifest = parse_manifest(&body, &address.host)?;
    let webapp_origin = http_origin(&manifest.webapp_url)?;
    let host = crate::error::host_of(&webapp_origin);
    if app_is_too_old(app_version, &manifest.min_bridge_version, &host)? {
        return Err(Error::AppTooOld { host });
    }
    if !manifest.linkedin_connection_sync {
        return Err(Error::ServerTooOld { host });
    }
    Ok(Discovered {
        webapp_origin,
        host,
        manifest,
    })
}

async fn fetch_manifest(http: &ApiClient, address: &NormalisedAddress) -> Result<String, Error> {
    let well_known = format!("{}/.well-known/bondery", address.origin);
    match http.get(&well_known).await {
        Ok(response) if response.status == 404 => fetch_direct(http, address).await,
        Ok(response) if (200..300).contains(&response.status) => Ok(response.body),
        Ok(_) => Err(Error::NotBondery {
            host: address.host.clone(),
        }),
        Err(Error::AppTooOld { host }) => Err(Error::AppTooOld { host }),
        Err(error) => Err(error),
    }
}

async fn fetch_direct(http: &ApiClient, address: &NormalisedAddress) -> Result<String, Error> {
    let url = format!("{}/bridge/manifest", address.origin);
    match http.get(&url).await {
        Ok(response) if (200..300).contains(&response.status) => Ok(response.body),
        Ok(response) if response.status == 404 => Err(Error::NotBondery {
            host: address.host.clone(),
        }),
        Ok(_) => Err(Error::NotBondery {
            host: address.host.clone(),
        }),
        Err(error) => Err(error),
    }
}

pub fn http_origin(value: &str) -> Result<String, Error> {
    let url = url::Url::parse(value).map_err(|_error| Error::BadManifest {
        host: crate::error::host_of(value),
    })?;
    if !matches!(url.scheme(), "https" | "http") {
        return Err(Error::BadManifest {
            host: crate::error::host_of(value),
        });
    }
    Ok(origin_of(&url))
}

fn origin_of(url: &url::Url) -> String {
    let host = url.host_str().unwrap_or("server");
    match (url.scheme(), url.port()) {
        (scheme, Some(port)) => format!("{scheme}://{host}:{port}"),
        (scheme, None) => format!("{scheme}://{host}"),
    }
}

fn display_host(url: &url::Url) -> String {
    let Some(host) = url.host_str() else {
        return "server".to_owned();
    };
    url.port()
        .map_or_else(|| host.to_owned(), |port| format!("{host}:{port}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::client::ApiClient;
    use crate::api::test_http::{spawn, TestReply};

    #[test]
    fn url_normalisation_adds_https_strips_the_path_and_refuses_plain_http() {
        let plain = normalise_server_address("usebondery.com").expect("plain");
        assert_eq!(plain.origin, "https://usebondery.com");
        assert_eq!(plain.host, "usebondery.com");

        let path =
            normalise_server_address("https://bondery.example.com/settings?x=1#top").expect("path");
        assert_eq!(path.origin, "https://bondery.example.com");

        let local = normalise_server_address("http://127.0.0.1:8787/bridge").expect("local");
        assert_eq!(local.origin, "http://127.0.0.1:8787");
        let localhost = normalise_server_address("http://localhost:3000/app").expect("localhost");
        assert_eq!(localhost.origin, "http://localhost:3000");

        assert!(matches!(
            normalise_server_address("http://example.com"),
            Err(Error::HttpRefused)
        ));
        assert!(matches!(
            normalise_server_address("   "),
            Err(Error::NotBondery { .. })
        ));
    }

    #[tokio::test]
    async fn discovery_reports_a_bad_manifest_a_too_old_app_and_a_missing_capability() {
        let http = ApiClient::new("0.1.0").expect("client");

        let bad = serve_well_known("bad").await;
        let error = discover(&http, &bad, "0.1.0").await.expect_err("bad");
        assert!(matches!(error, Error::BadManifest { .. }));
        assert!(error.to_string().contains("isn't a Bondery server"));

        let old = serve_well_known("old").await;
        let error = discover(&http, &old, "0.1.0").await.expect_err("old");
        assert!(matches!(error, Error::AppTooOld { .. }));
        assert!(error.to_string().contains("needs a newer Bondery Bridge"));

        let off = serve_well_known("off").await;
        let error = discover(&http, &off, "0.1.0")
            .await
            .expect_err("capability");
        assert!(matches!(error, Error::ServerTooOld { .. }));

        let origin = serve_well_known("ok").await;
        let found = discover(&http, &origin, "0.1.0").await.expect("ok");
        assert_eq!(found.manifest.client_id, "bondery-bridge");
        assert_eq!(found.manifest.api_base_url, "https://api.example.test");
        assert_eq!(found.webapp_origin, "https://app.example.test");
        assert_eq!(found.host, "app.example.test");
    }

    #[tokio::test]
    async fn discovery_follows_the_well_known_redirect() {
        let origin = spawn(|path, _raw| {
            if path.starts_with("/.well-known/bondery") {
                return TestReply {
                    status: 308,
                    location: Some("/bridge/manifest".to_owned()),
                    body: String::new(),
                };
            }
            TestReply {
                status: 200,
                location: None,
                body: fixture().to_string(),
            }
        })
        .await;
        let http = ApiClient::new("0.1.0").expect("client");
        let found = discover(&http, &origin, "0.1.0").await.expect("redirect");
        assert!(found.manifest.linkedin_connection_sync);
    }

    fn fixture() -> serde_json::Value {
        serde_json::from_str(include_str!("../../fixtures/bridge-manifest.json")).expect("fixture")
    }

    async fn serve_well_known(kind: &'static str) -> String {
        spawn(move |path, _raw| {
            if path.starts_with("/.well-known/bondery") {
                return match kind {
                    "bad" => TestReply {
                        status: 200,
                        location: None,
                        body: "{\"nope\":true}".to_owned(),
                    },
                    "old" => {
                        let mut body = fixture();
                        body["minBridgeVersion"] = serde_json::json!("9.0.0");
                        TestReply {
                            status: 200,
                            location: None,
                            body: body.to_string(),
                        }
                    }
                    "off" => {
                        let mut body = fixture();
                        body["capabilities"]["linkedinConnectionSync"] = serde_json::json!(false);
                        TestReply {
                            status: 200,
                            location: None,
                            body: body.to_string(),
                        }
                    }
                    _ => TestReply {
                        status: 404,
                        location: None,
                        body: String::new(),
                    },
                };
            }
            TestReply {
                status: 200,
                location: None,
                body: fixture().to_string(),
            }
        })
        .await
    }
}
