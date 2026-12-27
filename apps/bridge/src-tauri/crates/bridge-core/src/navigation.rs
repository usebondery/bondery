//! Which `LinkedIn` navigations the connector webview may follow.

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Navigation {
    /// Stay on this page. A connect flow may read the session from it.
    Allow,
    /// `LinkedIn` is asking the member to sign in or pass a checkpoint. Show the window.
    Show,
    /// Another origin, or a non-HTTPS URL. The webview must not follow it.
    Block,
}

const AUTH_PREFIXES: &[&str] = &[
    "/login",
    "/checkpoint",
    "/authwall",
    "/challenge",
    "/uas",
    "/restricted",
];

#[must_use]
pub fn linkedin_navigation(url: &str) -> Navigation {
    let Ok(parsed) = url::Url::parse(url) else {
        return Navigation::Block;
    };
    if parsed.scheme() != "https" || parsed.host_str() != Some("www.linkedin.com") {
        return Navigation::Block;
    }
    let path = parsed.path();
    if is_auth_path(path) {
        Navigation::Show
    } else {
        Navigation::Allow
    }
}

fn is_auth_path(path: &str) -> bool {
    if path.contains("login-challenge") {
        return true;
    }
    AUTH_PREFIXES.iter().any(|prefix| {
        let Some(rest) = path.strip_prefix(prefix) else {
            return false;
        };
        rest.is_empty() || rest.starts_with('/') || rest.starts_with('-')
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn auth_pages_are_shown_and_other_origins_are_blocked() {
        assert_eq!(
            linkedin_navigation("https://www.linkedin.com/login"),
            Navigation::Show
        );
        assert_eq!(
            linkedin_navigation("https://www.linkedin.com/checkpoint/challenge/123"),
            Navigation::Show
        );
        assert_eq!(
            linkedin_navigation("https://www.linkedin.com/authwall"),
            Navigation::Show
        );
        assert_eq!(
            linkedin_navigation("https://www.linkedin.com/challenge/"),
            Navigation::Show
        );
        assert_eq!(
            linkedin_navigation("https://www.linkedin.com/uas/login"),
            Navigation::Show
        );
        assert_eq!(
            linkedin_navigation("https://www.linkedin.com/checkpoint/lg/login-challenge"),
            Navigation::Show
        );
        assert_eq!(
            linkedin_navigation("https://www.linkedin.com/feed/"),
            Navigation::Allow
        );
        assert_eq!(
            linkedin_navigation("https://www.linkedin.com/in/sam-example/"),
            Navigation::Allow
        );
        assert_eq!(
            linkedin_navigation("https://accounts.google.com/o/oauth2"),
            Navigation::Block
        );
        assert_eq!(
            linkedin_navigation("https://appleid.apple.com/auth"),
            Navigation::Block
        );
        assert_eq!(
            linkedin_navigation("http://www.linkedin.com/feed/"),
            Navigation::Block
        );
        assert_eq!(
            linkedin_navigation("https://media.linkedin.com/image"),
            Navigation::Block
        );
    }
}
