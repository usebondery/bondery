use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Arc;

use uuid::Uuid;

use super::fetch::SIZE_LIMIT;
use super::*;
use crate::api::test_http::{spawn, TestReply};
use crate::settings::SessionWrite;
use crate::sync::state::{upsert_connector, ConnectorRow};

const ORIGIN: &str = "https://api.example.test";
const WEBP: &[u8] = b"RIFF0000WEBPrest";

struct FakeFetch {
    body: Option<Vec<u8>>,
    calls: AtomicU32,
}

impl FakeFetch {
    fn returning(body: Option<&[u8]>) -> Self {
        Self {
            body: body.map(<[u8]>::to_vec),
            calls: AtomicU32::new(0),
        }
    }

    fn calls(&self) -> u32 {
        self.calls.load(Ordering::SeqCst)
    }
}

impl PhotoFetch for FakeFetch {
    fn fetch(&self, _url: &url::Url) -> impl std::future::Future<Output = Option<Vec<u8>>> + Send {
        self.calls.fetch_add(1, Ordering::SeqCst);
        std::future::ready(self.body.clone())
    }
}

struct Fixture {
    dir: std::path::PathBuf,
    db: Database,
}

impl Fixture {
    fn open() -> Self {
        let dir = std::env::temp_dir().join(format!("bridge-photo-{}", Uuid::now_v7()));
        let db = Database::open(&dir.join("bridge.sqlite")).expect("open");
        db.save_session(&SessionWrite {
            signed_in: true,
            user_id: "user-1".to_owned(),
            display_name: "Ada".to_owned(),
            email: "ada@example.com".to_owned(),
            picture: None,
            server_address: "https://usebondery.com".to_owned(),
            api_origin: ORIGIN.to_owned(),
            supports_sync: true,
            token_endpoint: String::new(),
            revocation_endpoint: String::new(),
            client_id: "bondery-bridge".to_owned(),
            resource: ORIGIN.to_owned(),
            issuer: String::new(),
        })
        .expect("session");
        upsert_connector(
            &db,
            &ConnectorRow {
                api_origin: ORIGIN.to_owned(),
                user_id: "user-1".to_owned(),
                connector: LINKEDIN.to_owned(),
                account_ref: "ada".to_owned(),
                account_label: None,
                watermark_ms: None,
                recent_urns: "[]".to_owned(),
                session: "signed_in".to_owned(),
                last_success_at: None,
                throttle_day: None,
                throttle_streak: 0,
                watching: true,
            },
        )
        .expect("connector");
        Self { dir, db }
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        if let Err(error) = std::fs::remove_dir_all(&self.dir) {
            log::warn!("remove photo fixture: {error}");
        }
    }
}

fn slot(owner: PhotoOwner) -> PhotoSlot {
    PhotoSlot {
        api_origin: ORIGIN.to_owned(),
        user_id: "user-1".to_owned(),
        owner,
        account_ref: match owner {
            PhotoOwner::User => String::new(),
            PhotoOwner::LinkedIn => "ada".to_owned(),
        },
    }
}

#[test]
fn linkedin_allows_only_https_on_licdn() {
    let allowed = |url| PhotoOwner::LinkedIn.allowed(url).is_some();
    assert!(allowed("https://media.licdn.com/a.jpg?e=1"));
    assert!(allowed("https://licdn.com/a.jpg"));
    for url in [
        "http://media.licdn.com/a.jpg",
        "https://licdn.com.evil.test/a.jpg",
        "https://evil-licdn.com/a.jpg",
        "https://media.licdn.com@evil.test/a.jpg",
        "https://user:pass@media.licdn.com/a.jpg",
        "https://127.0.0.1/a.jpg",
        "https://[::1]/a.jpg",
        "data:image/png;base64,AAAA",
        "not a url",
    ] {
        assert!(!allowed(url), "{url}");
    }
}

#[test]
fn the_user_picture_allows_https_and_loopback_http() {
    let allowed = |url| PhotoOwner::User.allowed(url).is_some();
    assert!(allowed("https://cdn.example.test/a.png"));
    assert!(allowed("http://localhost:3000/a.png"));
    assert!(allowed("http://127.0.0.1/a.png"));
    assert!(!allowed("http://cdn.example.test/a.png"));
    assert!(!allowed("http://192.168.1.2/a.png"));
    assert!(!allowed("file:///c:/a.png"));
}

#[test]
fn only_jpeg_png_and_webp_bytes_are_a_photo() {
    assert!(data_url(&[0xFF, 0xD8, 0xFF, 0x00])
        .is_some_and(|url| url.starts_with("data:image/jpeg;base64,")));
    assert!(data_url(b"\x89PNG\r\n\x1a\nrest")
        .is_some_and(|url| url.starts_with("data:image/png;base64,")));
    assert!(data_url(WEBP).is_some_and(|url| url.starts_with("data:image/webp;base64,")));
    assert_eq!(data_url(b"GIF89a"), None);
    assert_eq!(data_url(b"<svg xmlns='http://www.w3.org/2000/svg'/>"), None);
    assert_eq!(data_url(b""), None);
}

#[tokio::test]
async fn a_changed_query_alone_does_not_fetch_again() {
    let fixture = Fixture::open();
    let fetch = FakeFetch::returning(Some(WEBP));
    let slot = slot(PhotoOwner::LinkedIn);
    for url in [
        "https://media.licdn.com/a.jpg?e=1",
        "https://media.licdn.com/a.jpg?e=2",
    ] {
        refresh_photo(&fixture.db, &fetch, &slot, Some(url))
            .await
            .expect("refresh");
    }
    assert_eq!(fetch.calls(), 1);
    refresh_photo(
        &fixture.db,
        &fetch,
        &slot,
        Some("https://media.licdn.com/b.jpg"),
    )
    .await
    .expect("refresh");
    assert_eq!(fetch.calls(), 2);
    assert!(photo_data(&fixture.db, &slot).expect("read").is_some());
}

#[tokio::test]
async fn a_refused_or_failed_photo_leaves_none() {
    let fixture = Fixture::open();
    let slot = slot(PhotoOwner::LinkedIn);
    let good = FakeFetch::returning(Some(WEBP));
    let url = Some("https://media.licdn.com/a.jpg");
    let cases = [
        (Some("https://evil.test/a.jpg"), FakeFetch::returning(None)),
        (
            Some("https://media.licdn.com/b.jpg"),
            FakeFetch::returning(None),
        ),
        (
            Some("https://media.licdn.com/c.jpg"),
            FakeFetch::returning(Some(b"<html>")),
        ),
        (None, FakeFetch::returning(None)),
    ];
    for (next, fetch) in cases {
        refresh_photo(&fixture.db, &good, &slot, url)
            .await
            .expect("store");
        refresh_photo(&fixture.db, &fetch, &slot, next)
            .await
            .expect("refresh");
        assert_eq!(photo_data(&fixture.db, &slot).expect("read"), None);
    }
}

#[tokio::test]
async fn a_photo_that_arrives_after_disconnect_or_sign_out_is_dropped() {
    let fixture = Fixture::open();
    let fetch = FakeFetch::returning(Some(WEBP));
    let mut other = slot(PhotoOwner::LinkedIn);
    "grace".clone_into(&mut other.account_ref);
    let url = Some("https://media.licdn.com/a.jpg");
    assert!(!refresh_photo(&fixture.db, &fetch, &other, url)
        .await
        .expect("other"));
    fixture.db.set_signed_in(false).expect("sign out");
    assert!(
        !refresh_photo(&fixture.db, &fetch, &slot(PhotoOwner::User), url)
            .await
            .expect("signed out")
    );
}

#[tokio::test]
async fn signing_out_deletes_both_photos() {
    let fixture = Fixture::open();
    let fetch = FakeFetch::returning(Some(WEBP));
    let url = Some("https://media.licdn.com/a.jpg");
    for owner in [PhotoOwner::User, PhotoOwner::LinkedIn] {
        assert!(refresh_photo(&fixture.db, &fetch, &slot(owner), url)
            .await
            .expect("store"));
    }
    fixture.db.set_signed_in(false).expect("sign out");
    for owner in [PhotoOwner::User, PhotoOwner::LinkedIn] {
        assert_eq!(photo_data(&fixture.db, &slot(owner)).expect("read"), None);
    }
}

#[tokio::test]
async fn disconnecting_linkedin_deletes_its_photo_only() {
    let fixture = Fixture::open();
    let fetch = FakeFetch::returning(Some(WEBP));
    let url = Some("https://media.licdn.com/a.jpg");
    for owner in [PhotoOwner::User, PhotoOwner::LinkedIn] {
        refresh_photo(&fixture.db, &fetch, &slot(owner), url)
            .await
            .expect("store");
    }
    crate::linkedin::LinkedInFlow::new()
        .disconnect(&fixture.db)
        .expect("disconnect");
    let data = |owner| photo_data(&fixture.db, &slot(owner)).expect("read");
    assert_eq!(data(PhotoOwner::LinkedIn), None);
    assert!(data(PhotoOwner::User).is_some());
}

#[tokio::test]
async fn the_client_follows_no_redirect_sends_no_credentials_and_limits_the_size() {
    let hits = Arc::new(AtomicU32::new(0));
    let seen = Arc::clone(&hits);
    let origin = spawn(move |path, raw| {
        let head = raw.to_ascii_lowercase();
        assert!(!head.contains("authorization:"));
        assert!(!head.contains("cookie:"));
        assert!(!head.contains("x-bondery"));
        let mut reply = TestReply {
            status: 200,
            location: None,
            body: "RIFF0000WEBPrest".to_owned(),
        };
        match path {
            "/moved" => {
                reply.status = 302;
                reply.location = Some("/target".to_owned());
            }
            "/target" => {
                seen.fetch_add(1, Ordering::SeqCst);
            }
            "/large" => reply.body = "a".repeat(SIZE_LIMIT + 1),
            "/limit" => reply.body = "a".repeat(SIZE_LIMIT),
            "/missing" => reply.status = 404,
            _ => {}
        }
        reply
    })
    .await;
    let client = HttpPhotoFetch::new().expect("client");
    let get = |path: &str| {
        let url = url::Url::parse(&format!("{origin}{path}")).expect("url");
        let client = &client;
        async move { client.fetch(&url).await }
    };
    assert_eq!(get("/photo").await.as_deref(), Some(WEBP));
    assert_eq!(get("/moved").await, None);
    assert_eq!(hits.load(Ordering::SeqCst), 0);
    assert_eq!(get("/large").await, None);
    assert_eq!(
        get("/limit").await.map(|bytes| bytes.len()),
        Some(SIZE_LIMIT)
    );
    assert_eq!(get("/missing").await, None);
}
