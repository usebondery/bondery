use std::path::PathBuf;
use std::sync::{Arc, Mutex, PoisonError};

use super::*;
use crate::account::{memory_secrets, CoreConfig, MemorySecretStore};
use crate::api::test_http::{spawn, TestReply};
use crate::settings::SessionWrite;

const CASEY: &str = "44444444-4444-4444-8444-444444444444";
const JORDAN: &str = "55555555-5555-4555-8555-555555555555";
/// 2026-12-14 14:30 UTC.
const NOW: i64 = 1_797_258_600;

struct Fixture {
    core: BridgeCore,
    dir: PathBuf,
    calls: Arc<Mutex<Vec<String>>>,
    opened: Arc<Mutex<Vec<String>>>,
}

impl Fixture {
    async fn open(status: u16) -> Self {
        let calls = Arc::new(Mutex::new(Vec::new()));
        let opened = Arc::new(Mutex::new(Vec::new()));
        let origin = serve(status, Arc::clone(&calls)).await;
        let dir = std::env::temp_dir().join(format!("bridge-people-{}", Uuid::now_v7()));
        let seen = Arc::clone(&opened);
        let core = BridgeCore::open_with(
            &dir,
            CoreConfig {
                default_server: "https://app.example.test".to_owned(),
                version: "0.1.0".to_owned(),
                platform: None,
                computer_name: "Studio".to_owned(),
            },
            memory_secrets(Arc::new(MemorySecretStore::new())),
            Arc::new(move |url| {
                push(&seen, url);
                Ok(())
            }),
        )
        .expect("open");
        core.db.save_session(&session(&origin)).expect("session");
        core.store_refresh_for_test("refresh");
        Self {
            core,
            dir,
            calls,
            opened,
        }
    }

    async fn list(&self, search: &str, offset: u32) -> Result<SyncedPeople, Error> {
        let format = WhenFormat {
            locale: "en",
            now_unix: NOW,
            time_zone: TimeZone::UTC,
        };
        self.core.synced_people(search, offset, &format).await
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        if let Err(error) = std::fs::remove_dir_all(&self.dir) {
            log::warn!("remove people fixture: {error}");
        }
    }
}

fn push(list: &Mutex<Vec<String>>, entry: &str) {
    list.lock()
        .unwrap_or_else(PoisonError::into_inner)
        .push(entry.to_owned());
}

fn read(list: &Mutex<Vec<String>>) -> Vec<String> {
    list.lock().unwrap_or_else(PoisonError::into_inner).clone()
}

fn session(origin: &str) -> SessionWrite {
    SessionWrite {
        signed_in: true,
        user_id: "user-1".to_owned(),
        display_name: "Ada".to_owned(),
        email: "ada@example.com".to_owned(),
        picture: None,
        server_address: "https://bondery.example.test/".to_owned(),
        api_origin: origin.to_owned(),
        supports_sync: true,
        token_endpoint: format!("{origin}/token"),
        revocation_endpoint: format!("{origin}/revoke"),
        client_id: "bondery-bridge".to_owned(),
        resource: origin.to_owned(),
        issuer: origin.to_owned(),
    }
}

async fn serve(status: u16, calls: Arc<Mutex<Vec<String>>>) -> String {
    spawn(move |path, raw| {
        push(&calls, path);
        let (status, body) = if path == "/token" {
            let token = r#"{"access_token":"access","refresh_token":"rotated","expires_in":3600}"#;
            (200, token.to_owned())
        } else if path == "/casey.webp" {
            assert!(!raw.to_ascii_lowercase().contains("authorization:"));
            (200, "RIFF0000WEBPrest".to_owned())
        } else {
            let host = raw
                .lines()
                .find_map(|line| line.strip_prefix("host: "))
                .unwrap_or_default();
            (status, page(&format!("http://{host}/casey.webp")))
        };
        TestReply {
            status,
            location: None,
            body,
        }
    })
    .await
}

fn page(photo: &str) -> String {
    serde_json::json!({
        "pagination": {
            "hasMore": true, "limit": 50, "offset": 0,
            "search": null, "sort": "syncedAtDesc", "totalCount": 120
        },
        "people": [
            {
                "added": true, "avatar": photo, "firstName": "Casey",
                "headline": "Keeps the studio calendar", "id": CASEY, "lastName": "Quinn",
                "profile": "saved", "syncedAt": "2026-12-14T02:14:00.000Z"
            },
            {
                "added": false, "avatar": null, "firstName": "Jordan", "headline": " ",
                "id": JORDAN, "lastName": null,
                "profile": "failed", "syncedAt": "2026-12-12T09:05:00.000Z"
            }
        ]
    })
    .to_string()
}

#[tokio::test]
async fn a_page_reads_as_people_with_the_time_in_words() {
    let fixture = Fixture::open(200).await;
    let page = fixture.list("", 0).await.expect("page");
    assert_eq!((page.total, page.has_more), (120, true));
    let [casey, jordan] = page.people.as_slice() else {
        panic!("two people");
    };
    assert_eq!(casey.name, "Casey Quinn");
    assert_eq!(casey.when, "today at 02:14");
    assert_eq!(casey.profile, Some(ProfileResult::Saved));
    assert!(casey.added && casey.has_photo);
    assert_eq!(jordan.name, "Jordan");
    assert_eq!(jordan.headline, None);
    assert_eq!(jordan.when, "2026-12-12 at 09:05");
    assert_eq!(jordan.profile, Some(ProfileResult::Failed));
    assert!(!jordan.added && !jordan.has_photo);
}

#[tokio::test]
async fn the_search_text_is_encoded_and_an_empty_one_is_left_out() {
    let fixture = Fixture::open(200).await;
    fixture.list("  ", 0).await.expect("all");
    fixture.list(" Zoë & co ", 50).await.expect("search");
    let calls = read(&fixture.calls);
    assert!(calls.contains(&"/bridge/people?limit=50&offset=0".to_owned()));
    assert!(
        calls.contains(&"/bridge/people?limit=50&offset=50&search=Zo%C3%AB+%26+co".to_owned()),
        "{calls:?}"
    );
}

#[tokio::test]
async fn a_photo_is_served_only_for_a_listed_person_while_signed_in() {
    let fixture = Fixture::open(200).await;
    assert_eq!(fixture.core.synced_person_photo(CASEY).await, None);
    fixture.list("", 0).await.expect("page");
    let photo = fixture.core.synced_person_photo(CASEY).await;
    assert!(photo.is_some_and(|url| url.starts_with("data:image/webp;base64,")));
    assert_eq!(fixture.core.synced_person_photo(JORDAN).await, None);
    fixture.core.db.set_signed_in(false).expect("sign out");
    assert_eq!(fixture.core.synced_person_photo(CASEY).await, None);
}

#[tokio::test]
async fn a_refusal_and_a_signed_out_account_are_errors() {
    let refused = Fixture::open(500).await;
    assert!(matches!(
        refused.list("", 0).await,
        Err(Error::Unreachable { .. })
    ));
    let signed_out = Fixture::open(200).await;
    signed_out.core.db.set_signed_in(false).expect("sign out");
    signed_out
        .list("", 0)
        .await
        .expect_err("a signed-out account has no list");
    assert_eq!(read(&signed_out.calls), Vec::<String>::new());
}

#[tokio::test]
async fn a_person_opens_in_the_web_app_and_other_text_does_not() {
    let fixture = Fixture::open(200).await;
    fixture.core.open_person(CASEY).expect("open");
    assert!(fixture.core.open_person("../settings").is_err());
    assert_eq!(
        read(&fixture.opened),
        [format!("https://bondery.example.test/app/person/{CASEY}")]
    );
}
