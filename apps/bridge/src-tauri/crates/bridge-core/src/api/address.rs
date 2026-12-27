//! Which addresses the Bridge may talk to.

use std::fmt;

const MAX_REDIRECTS: usize = 5;

/// `https`, or plain `http` to this computer. Tokens go to these addresses, so nobody on the
/// network can read them.
pub fn is_secure(url: &url::Url) -> bool {
    match url.scheme() {
        "https" => true,
        "http" => is_loopback(url),
        _ => false,
    }
}

fn is_loopback(url: &url::Url) -> bool {
    match url.host() {
        Some(url::Host::Domain(host)) => host == "localhost",
        Some(url::Host::Ipv4(address)) => address.is_loopback(),
        Some(url::Host::Ipv6(address)) => address.is_loopback(),
        None => false,
    }
}

/// The reason inside a `reqwest` error when a redirect left the secure addresses.
#[derive(Debug)]
pub struct InsecureRedirect;

impl fmt::Display for InsecureRedirect {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("the redirect leaves https")
    }
}

impl std::error::Error for InsecureRedirect {}

/// A server on the internet has no reason to send a request to this computer, so a redirect
/// never goes from `https` to `http`.
fn may_follow(from: Option<&url::Url>, next: &url::Url) -> bool {
    is_secure(next) && (next.scheme() == "https" || from.is_none_or(|from| from.scheme() == "http"))
}

/// A 307 or 308 repeats the body, and the body can hold a refresh token.
pub fn redirect_policy() -> reqwest::redirect::Policy {
    reqwest::redirect::Policy::custom(|attempt| {
        if !may_follow(attempt.previous().last(), attempt.url()) {
            attempt.error(InsecureRedirect)
        } else if attempt.previous().len() > MAX_REDIRECTS {
            attempt.error("too many redirects")
        } else {
            attempt.follow()
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(text: &str) -> url::Url {
        url::Url::parse(text).expect("url")
    }

    #[test]
    fn only_https_and_this_computer_are_secure() {
        for allowed in [
            "https://app.example.com/x",
            "http://localhost:3000",
            "http://127.0.0.1:8787",
            "http://[::1]:8787",
        ] {
            assert!(is_secure(&url(allowed)), "{allowed}");
        }
        for refused in [
            "http://app.example.com",
            "http://localhost.example.com",
            "http://127.0.0.1.example.com",
            "http://192.168.1.10",
            "ftp://localhost",
        ] {
            assert!(!is_secure(&url(refused)), "{refused}");
        }
    }

    #[test]
    fn a_redirect_never_leaves_https() {
        let web = url("https://app.example.com");
        let local = url("http://localhost:3000");

        assert!(may_follow(Some(&web), &url("https://api.example.com")));
        assert!(may_follow(Some(&local), &url("http://127.0.0.1:3001")));
        assert!(may_follow(Some(&local), &web));
        assert!(!may_follow(Some(&web), &url("http://app.example.com")));
        assert!(!may_follow(Some(&web), &local));
        assert!(!may_follow(Some(&local), &url("http://app.example.com")));
    }
}
