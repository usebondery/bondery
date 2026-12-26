use std::sync::Mutex;
use std::time::Duration;

use reqwest::header::{HeaderMap, HeaderValue, AUTHORIZATION, CONTENT_TYPE};

use super::address::{is_secure, redirect_policy};
use crate::error::{host_of, transport_failure, Error};

const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
/// Shared by all addresses of a host. Without it, one dead address uses up the request
/// timeout and the next address is never tried.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

pub const VERSION_HEADER: &str = "X-Bondery-Bridge-Version";
pub const DEVICE_HEADER: &str = "X-Bondery-Bridge-Device";
const BODY_LIMIT: usize = 1_048_576;

pub struct ApiClient {
    http: reqwest::Client,
    version: String,
    device_id: Mutex<Option<String>>,
}

#[derive(Debug)]
pub struct HttpResponse {
    pub status: u16,
    pub body: String,
}

impl HttpResponse {
    /// The error for an answer that the caller cannot accept. A Bondery server answers in
    /// JSON, so any other body comes from something in front of it.
    pub fn rejection(&self, url: &str) -> Error {
        if serde_json::from_str::<serde::de::IgnoredAny>(&self.body).is_ok() {
            Error::ExchangeFailed
        } else {
            Error::Unreachable { host: host_of(url) }
        }
    }
}

impl ApiClient {
    pub fn new(version: impl Into<String>) -> Result<Self, Error> {
        let http = reqwest::Client::builder()
            .redirect(redirect_policy())
            .timeout(REQUEST_TIMEOUT)
            .connect_timeout(CONNECT_TIMEOUT)
            .build()
            .map_err(|error| Error::Message(error.to_string()))?;
        Ok(Self {
            http,
            version: version.into(),
            device_id: Mutex::new(None),
        })
    }

    pub fn set_device_id(&self, device_id: Option<String>) {
        *self
            .device_id
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner) = device_id;
    }

    pub async fn get(&self, url: &str) -> Result<HttpResponse, Error> {
        self.send(self.http.get(url), url, None).await
    }

    pub async fn get_bearer(&self, url: &str, access_token: &str) -> Result<HttpResponse, Error> {
        let builder = self.http.get(url).header(
            AUTHORIZATION,
            HeaderValue::from_str(&format!("Bearer {access_token}"))
                .map_err(|_error| Error::ExchangeFailed)?,
        );
        self.send(builder, url, None).await
    }

    pub async fn post_json_bearer(
        &self,
        url: &str,
        body: &(impl serde::Serialize + Sync),
        access_token: &str,
    ) -> Result<HttpResponse, Error> {
        let bytes = serde_json::to_vec(body)?;
        let mut builder = self.http.post(url).header(CONTENT_TYPE, "application/json");
        if !access_token.is_empty() {
            builder = builder.header(
                AUTHORIZATION,
                HeaderValue::from_str(&format!("Bearer {access_token}"))
                    .map_err(|_error| Error::ExchangeFailed)?,
            );
        }
        self.send(builder, url, Some(bytes)).await
    }

    pub async fn patch_json_bearer(
        &self,
        url: &str,
        body: &(impl serde::Serialize + Sync),
        access_token: &str,
    ) -> Result<HttpResponse, Error> {
        let bytes = serde_json::to_vec(body)?;
        let mut builder = self
            .http
            .patch(url)
            .header(CONTENT_TYPE, "application/json");
        if !access_token.is_empty() {
            builder = builder.header(
                AUTHORIZATION,
                HeaderValue::from_str(&format!("Bearer {access_token}"))
                    .map_err(|_error| Error::ExchangeFailed)?,
            );
        }
        self.send(builder, url, Some(bytes)).await
    }

    pub async fn delete_bearer(
        &self,
        url: &str,
        access_token: &str,
    ) -> Result<HttpResponse, Error> {
        let builder = self.http.delete(url).header(
            AUTHORIZATION,
            HeaderValue::from_str(&format!("Bearer {access_token}"))
                .map_err(|_error| Error::ExchangeFailed)?,
        );
        self.send(builder, url, None).await
    }

    pub async fn post_form(
        &self,
        url: &str,
        fields: &[(&str, &str)],
    ) -> Result<HttpResponse, Error> {
        let body = url::form_urlencoded::Serializer::new(String::new())
            .extend_pairs(fields.iter().copied())
            .finish()
            .into_bytes();
        let builder = self
            .http
            .post(url)
            .header(CONTENT_TYPE, "application/x-www-form-urlencoded");
        self.send(builder, url, Some(body)).await
    }

    /// Every call to a server goes through here, so this is where an address is refused. Some of
    /// them come from an answer of the server, such as the one for the profile.
    async fn send(
        &self,
        mut builder: reqwest::RequestBuilder,
        url: &str,
        body: Option<Vec<u8>>,
    ) -> Result<HttpResponse, Error> {
        if !url::Url::parse(url).is_ok_and(|url| is_secure(&url)) {
            return Err(Error::Tls { host: host_of(url) });
        }
        let mut headers = HeaderMap::new();
        headers.insert(
            VERSION_HEADER,
            HeaderValue::from_str(&self.version)
                .map_err(|_error| Error::Message("invalid version".into()))?,
        );
        let device_id = self
            .device_id
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .clone();
        if let Some(device_id) = device_id {
            headers.insert(
                DEVICE_HEADER,
                HeaderValue::from_str(&device_id)
                    .map_err(|_error| Error::Message("invalid device id".into()))?,
            );
        }
        builder = builder.headers(headers);
        if let Some(body) = body {
            builder = builder.body(body);
        }
        let response = builder
            .send()
            .await
            .map_err(|error| transport_failure(&error, &host_of(url)))?;
        let status = response.status().as_u16();
        let text = response
            .text()
            .await
            .map_err(|error| transport_failure(&error, &host_of(url)))?;
        if text.len() > BODY_LIMIT {
            return Err(Error::NotBondery { host: host_of(url) });
        }
        if status == 426 {
            return Err(Error::AppTooOld { host: host_of(url) });
        }
        // The server or its gateway is down. No caller reads anything else from a 5xx.
        if status >= 500 {
            return Err(Error::Unreachable { host: host_of(url) });
        }
        Ok(HttpResponse { status, body: text })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn every_request_sends_the_version_and_a_426_is_update_needed() {
        let seen = std::sync::Arc::new(Mutex::new(String::new()));
        let seen_task = std::sync::Arc::clone(&seen);
        let origin = crate::api::test_http::spawn(move |path, raw| {
            *seen_task.lock().expect("seen") = raw.to_owned();
            if path.starts_with("/old") {
                return crate::api::test_http::TestReply {
                    status: 426,
                    location: None,
                    body: String::new(),
                };
            }
            crate::api::test_http::TestReply {
                status: 204,
                location: None,
                body: String::new(),
            }
        })
        .await;
        let client = ApiClient::new("0.1.0").expect("client");
        let ok = client.get(&format!("{origin}/ping")).await.expect("get");
        assert_eq!(ok.status, 204);
        let raw = seen.lock().expect("seen").to_ascii_lowercase();
        assert!(raw.contains("x-bondery-bridge-version: 0.1.0"), "{raw}");
        assert!(!raw.contains("x-bondery-bridge-device"));

        client.set_device_id(Some("11111111-1111-4111-8111-111111111111".to_owned()));
        let _ = client.get(&format!("{origin}/ping")).await.expect("get");
        let raw = seen.lock().expect("seen").to_ascii_lowercase();
        assert!(raw.contains("x-bondery-bridge-device: 11111111-1111-4111-8111-111111111111"));

        let error = client.get(&format!("{origin}/old")).await.expect_err("426");
        assert!(error.is_app_too_old());
    }

    // 192.0.2.1 is reserved for examples. A request to it would end in `Unreachable`.
    #[tokio::test]
    async fn no_token_goes_to_a_plain_http_address() {
        let client = ApiClient::new("0.1.0").expect("client");

        let bearer = client.get_bearer("http://192.0.2.1/me", "access").await;
        assert!(matches!(bearer, Err(Error::Tls { .. })), "{bearer:?}");
        let form = client
            .post_form("http://192.0.2.1/token", &[("refresh_token", "refresh")])
            .await;
        assert!(matches!(form, Err(Error::Tls { .. })), "{form:?}");
    }

    #[tokio::test]
    async fn a_redirect_to_plain_http_is_refused_and_a_local_one_is_followed() {
        let origin = crate::api::test_http::spawn(|path, _raw| {
            let location = match path {
                "/token" => Some("http://192.0.2.1/token".to_owned()),
                "/moved" => Some("/here".to_owned()),
                _ => None,
            };
            crate::api::test_http::TestReply {
                status: if location.is_some() { 308 } else { 204 },
                location,
                body: String::new(),
            }
        })
        .await;
        let client = ApiClient::new("0.1.0").expect("client");

        let refused = client
            .post_form(&format!("{origin}/token"), &[("refresh_token", "refresh")])
            .await;
        assert!(matches!(refused, Err(Error::Tls { .. })), "{refused:?}");
        let followed = client.get(&format!("{origin}/moved")).await;
        assert_eq!(followed.expect("followed").status, 204);
    }
}
