//! Where the pages of the app may go.
//!
//! The content policy has no rule for navigation, so a script could send a window to a web site
//! with data in the address. A window shows only the pages of the app, unless its spec sets its
//! own list, as the `LinkedIn` window does.

use tauri::Url;

/// `WebView2` arguments for a window that shows the bundled pages.
///
/// `WebView2` sends the request of a navigation before it learns that the app cancelled it, so
/// `is_app_page` alone keeps the page but not the data in the address. With no host to resolve,
/// no request leaves. The pages lose nothing: Tauri answers for their files and commands, and the
/// Rust side makes every call to a server.
///
/// The first argument is the default of wry, which these arguments replace.
pub const OFFLINE_ARGS: &str = concat!(
    "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection",
    " --host-resolver-rules=\"MAP * ~NOTFOUND\"",
);

/// `dev_url` is the dev server in `tauri dev`, and `None` in a built app.
pub fn is_app_page(url: &Url, dev_url: Option<&Url>) -> bool {
    dev_url.map_or_else(|| is_bundled(url), |dev| same_site(url, dev))
}

/// Tauri serves the bundled files from `http://tauri.localhost` on Windows and from
/// `tauri://localhost` on macOS and Linux.
fn is_bundled(url: &Url) -> bool {
    let (scheme, host) = if cfg!(windows) {
        ("http", "tauri.localhost")
    } else {
        ("tauri", "localhost")
    };
    url.scheme() == scheme && url.host_str() == Some(host) && url.port().is_none()
}

/// `Url::origin` never matches for a custom scheme, so this compares the parts.
fn same_site(left: &Url, right: &Url) -> bool {
    left.scheme() == right.scheme()
        && left.host_str() == right.host_str()
        && left.port_or_known_default() == right.port_or_known_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_ipc::{app_url, url};

    #[test]
    fn a_built_window_shows_only_the_bundled_pages() {
        let page = app_url().join("/index.html").expect("page");

        assert!(is_app_page(&app_url(), None));
        assert!(is_app_page(&page, None));
        for outside in [
            "https://example.com/?data=1",
            "https://www.linkedin.com/feed/",
            "http://tauri.localhost.example.com/",
            "http://tauri.localhost:8080/",
            "http://localhost:1420/",
            "file:///C:/Windows/win.ini",
            "data:text/html,hello",
            "about:blank",
        ] {
            assert!(!is_app_page(&url(outside), None), "{outside}");
        }
    }

    #[test]
    fn a_dev_window_shows_only_the_dev_server() {
        let dev = url("http://localhost:1420");

        assert!(is_app_page(
            &url("http://localhost:1420/index.html"),
            Some(&dev)
        ));
        assert!(!is_app_page(&url("http://localhost:3000/"), Some(&dev)));
        assert!(!is_app_page(&url("https://example.com/"), Some(&dev)));
    }
}
