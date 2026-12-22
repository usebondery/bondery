use std::sync::{Arc, Mutex};
use std::time::Duration;

use bytes::Bytes;
use http_body_util::Full;
use hyper::body::Incoming;
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Request, Response, StatusCode};
use hyper_util::rt::TokioIo;
use tokio::net::TcpListener;

use crate::account::oauth::states_match;
use crate::error::Error;

const CALLBACK_PATH: &str = "/oauth/callback";

pub fn redirect_uri(port: u16) -> String {
    format!("http://127.0.0.1:{port}{CALLBACK_PATH}")
}
const SUCCESS_PAGE: &str = "You're signed in to Bondery Bridge. You can close this tab.";
const DENIED_PAGE: &str = "Sign-in cancelled. You can close this tab.";
const FAILED_PAGE: &str = "Sign-in didn't finish. You can close this tab.";

#[derive(Debug)]
pub enum Callback {
    Code(String),
    Denied,
    StateMismatch,
}

pub struct Loopback {
    port: u16,
    task: tokio::task::JoinHandle<()>,
    rx: tokio::sync::oneshot::Receiver<Callback>,
}

impl Drop for Loopback {
    fn drop(&mut self) {
        self.task.abort();
    }
}

impl Loopback {
    #[must_use]
    pub const fn port(&self) -> u16 {
        self.port
    }

    pub async fn bind(expected_state: String) -> Result<Self, Error> {
        let listener = TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, 0)).await?;
        let port = listener.local_addr()?.port();
        let (tx, rx) = tokio::sync::oneshot::channel();
        let slot = Arc::new(Mutex::new(Some(tx)));
        let task = tokio::spawn(async move {
            serve(listener, expected_state, slot).await;
        });
        Ok(Self { port, task, rx })
    }

    pub async fn wait(&mut self, timeout: Duration) -> Result<Callback, Error> {
        match tokio::time::timeout(timeout, &mut self.rx).await {
            Ok(Ok(callback)) => Ok(callback),
            Ok(Err(_)) => Err(Error::ExchangeFailed),
            Err(_) => Err(Error::TimedOut),
        }
    }
}

async fn serve(
    listener: TcpListener,
    expected_state: String,
    slot: Arc<Mutex<Option<tokio::sync::oneshot::Sender<Callback>>>>,
) {
    loop {
        let Ok((stream, _)) = listener.accept().await else {
            return;
        };
        let io = TokioIo::new(stream);
        let expected_state = expected_state.clone();
        let connection_slot = Arc::clone(&slot);
        let service = service_fn(move |request: Request<Incoming>| {
            let expected_state = expected_state.clone();
            let slot = Arc::clone(&connection_slot);
            async move { Ok::<_, hyper::Error>(handle(&request, &expected_state, &slot)) }
        });
        if let Err(error) = http1::Builder::new()
            .keep_alive(false)
            .serve_connection(io, service)
            .await
        {
            log::warn!("loopback connection: {error}");
        }
        let finished = slot
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .is_none();
        if finished {
            return;
        }
    }
}

fn handle(
    request: &Request<Incoming>,
    expected_state: &str,
    slot: &Mutex<Option<tokio::sync::oneshot::Sender<Callback>>>,
) -> Response<Full<Bytes>> {
    if request.method() != hyper::Method::GET || request.uri().path() != CALLBACK_PATH {
        return page(StatusCode::NOT_FOUND, FAILED_PAGE);
    }
    let query = request.uri().query().unwrap_or("");
    let parsed = url::form_urlencoded::parse(query.as_bytes());
    let mut code = None;
    let mut state = None;
    let mut error = None;
    for (key, value) in parsed {
        match key.as_ref() {
            "code" => code = Some(value.into_owned()),
            "state" => state = Some(value.into_owned()),
            "error" => error = Some(value.into_owned()),
            _ => {}
        }
    }
    let callback = match (error.as_deref(), state.as_deref(), code) {
        (_, Some(returned), _) if !states_match(expected_state, returned) => {
            Callback::StateMismatch
        }
        (Some("access_denied"), _, _) => Callback::Denied,
        (_, _, Some(code)) if !code.is_empty() => Callback::Code(code),
        _ => Callback::StateMismatch,
    };
    let body = match &callback {
        Callback::Code(_) => SUCCESS_PAGE,
        Callback::Denied => DENIED_PAGE,
        Callback::StateMismatch => FAILED_PAGE,
    };
    let sender = slot
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .take();
    if let Some(sender) = sender {
        if sender.send(callback).is_err() {
            log::warn!("loopback callback receiver dropped");
        }
    }
    page(StatusCode::OK, body)
}

fn page(status: StatusCode, message: &str) -> Response<Full<Bytes>> {
    let safe = message
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    let html = format!(
        "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>Bondery Bridge</title></head><body><p>{safe}</p></body></html>"
    );
    Response::builder()
        .status(status)
        .header(hyper::header::CONTENT_TYPE, "text/html; charset=utf-8")
        .body(Full::new(Bytes::from(html)))
        .unwrap_or_else(|_error| {
            let mut response = Response::new(Full::new(Bytes::from_static(
                b"Sign-in didn't finish. You can close this tab.",
            )));
            *response.status_mut() = StatusCode::INTERNAL_SERVER_ERROR;
            response
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn one_shot_listener_checks_state_and_answers_with_the_page() {
        let state = "state-value".to_owned();
        let mut loopback = Loopback::bind(state.clone()).await.expect("bind");
        let port = loopback.port();
        let success = reqwest::get(format!(
            "http://127.0.0.1:{port}/oauth/callback?code=abc&state={state}"
        ))
        .await
        .expect("request");
        let body = success.text().await.expect("body");
        assert!(body.contains(SUCCESS_PAGE));
        match loopback
            .wait(Duration::from_secs(2))
            .await
            .expect("callback")
        {
            Callback::Code(code) => assert_eq!(code, "abc"),
            other => panic!("expected a code, got a different callback: {other:?}"),
        }
    }

    #[tokio::test]
    async fn mismatched_state_and_denial_do_not_return_a_code() {
        let mut loopback = Loopback::bind("expected".to_owned()).await.expect("bind");
        let port = loopback.port();
        let mismatch = reqwest::get(format!(
            "http://127.0.0.1:{port}/oauth/callback?code=abc&state=nope"
        ))
        .await
        .expect("request");
        let body = mismatch.text().await.expect("body");
        assert!(body.contains(FAILED_PAGE));
        assert!(matches!(
            loopback
                .wait(Duration::from_secs(2))
                .await
                .expect("callback"),
            Callback::StateMismatch
        ));

        let mut denied = Loopback::bind("expected".to_owned()).await.expect("bind");
        let port = denied.port();
        let response = reqwest::get(format!(
            "http://127.0.0.1:{port}/oauth/callback?error=access_denied&state=expected"
        ))
        .await
        .expect("request");
        let body = response.text().await.expect("body");
        assert!(body.contains(DENIED_PAGE));
        assert!(matches!(
            denied.wait(Duration::from_secs(2)).await.expect("callback"),
            Callback::Denied
        ));
    }

    #[tokio::test]
    async fn the_listener_times_out() {
        let mut loopback = Loopback::bind("state".to_owned()).await.expect("bind");
        let error = loopback
            .wait(Duration::from_millis(50))
            .await
            .expect_err("timeout");
        assert!(matches!(error, Error::TimedOut));
    }
}
