//! A client for images only: no redirect, no cookie and no Bondery header or token.

use std::future::Future;
use std::time::Duration;

use crate::error::Error;

const TIME_LIMIT: Duration = Duration::from_secs(5);
pub const SIZE_LIMIT: usize = 256 * 1024;

pub trait PhotoFetch: Send + Sync {
    /// The bytes at `url`, or none when they cannot be had within the limits.
    fn fetch(&self, url: &url::Url) -> impl Future<Output = Option<Vec<u8>>> + Send;
}

pub struct HttpPhotoFetch {
    http: reqwest::Client,
}

impl HttpPhotoFetch {
    /// # Errors
    ///
    /// Returns [`Error`] when the HTTP client cannot start.
    pub fn new() -> Result<Self, Error> {
        let http = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(TIME_LIMIT)
            .build()
            .map_err(|error| Error::Message(error.to_string()))?;
        Ok(Self { http })
    }
}

impl PhotoFetch for HttpPhotoFetch {
    async fn fetch(&self, url: &url::Url) -> Option<Vec<u8>> {
        let mut response = self.http.get(url.clone()).send().await.ok()?;
        if response.status() != reqwest::StatusCode::OK {
            return None;
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.ok()? {
            if bytes.len() + chunk.len() > SIZE_LIMIT {
                return None;
            }
            bytes.extend_from_slice(&chunk);
        }
        Some(bytes)
    }
}
