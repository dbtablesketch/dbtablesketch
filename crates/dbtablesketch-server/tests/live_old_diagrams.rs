//! A diagram from before live editing (RT-07.8), over a database of the last release (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set): it opens with the same document,
//! versions and revision, for its owner and with its link, and is edited live from there.

mod common;

use std::sync::Arc;

use axum::http::header::SET_COOKIE;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::state::AppState;
use dbtablesketch_server::{build_router, serve};
use serde_json::{Value, json};
use tokio::net::TcpListener;

use common::live_client::{LiveClient, batch_message, join_message, rename_diagram};
use common::sharing_server::{
    LIBRARY_DOCUMENT, LIBRARY_ID, diagram_path, respaced_library, send_to,
};
use common::{
    CountingPasswordHasher, FixedClock, OldTestDatabase, old_test_database, valid_password,
};

/// The newest migration of the last release, 0.1.0-beta.2: `0011_snapshots.sql`.
const LAST_MIGRATION_OF_LAST_RELEASE: i64 = 11;

const EMAIL: &str = "ada@example.com";
const SHARE_ID: &str = "AAAAAAAAAAAAAAAAAAAAAA";

/// The revision that the diagram was saved as last.
const REVISION: i64 = 7;

/// The library as it was tagged, before its last saves. The file format is the one of the last release.
fn tagged_library() -> String {
    LIBRARY_DOCUMENT.replacen("\"Library\"", "\"First library\"", 1)
}

/// A database of the last release with one person, whose public library has two versions.
async fn filled_old_database(test_name: &str) -> OldTestDatabase {
    let database = old_test_database(test_name, LAST_MIGRATION_OF_LAST_RELEASE).await;
    let password_hash = CountingPasswordHasher::default()
        .hash(&valid_password())
        .expect("the fake hasher hashes");
    database
        .execute(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             VALUES ('ada', 'Ada Lovelace', ?, ?, 'admin', '2026-12-01T09:30:00Z', \
             '2026-12-01T09:30:00Z')",
            &[EMAIL, &password_hash],
        )
        .await;
    database
        .execute(
            "INSERT INTO diagrams (id, owner_user_id, revision, document, name, description, \
             dialect, table_count, created_at, updated_at, visibility, share_id) \
             VALUES (?, 'ada', 7, ?, 'Library', '', 'postgresql', 7, '2026-12-01T10:00:00Z', \
             '2026-12-02T10:00:00Z', 'public', ?)",
            &[LIBRARY_ID, &respaced_library(), SHARE_ID],
        )
        .await;
    for (version_id, name, revision_sql) in [
        (
            "first",
            "First",
            "INSERT INTO diagram_versions (id, diagram_id, author_user_id, name, note, revision, \
             document, created_at) VALUES (?, ?, 'ada', ?, 'A note', 3, ?, '2026-12-01T11:00:00Z')",
        ),
        (
            "second",
            "Second",
            "INSERT INTO diagram_versions (id, diagram_id, author_user_id, name, note, revision, \
             document, created_at) VALUES (?, ?, 'ada', ?, '', 5, ?, '2026-12-01T12:00:00Z')",
        ),
    ] {
        database
            .execute(
                revision_sql,
                &[version_id, LIBRARY_ID, name, &tagged_library()],
            )
            .await;
    }
    database
}

/// The token of a new session of the person's.
async fn sign_in(state: &AppState) -> String {
    let body = json!({ "email": EMAIL, "password": valid_password() }).to_string();
    let path = "/api/auth/sign-in";
    let answer = send_to(state.clone(), Method::POST, path, Some(&body), None).await;
    assert_eq!(answer.status, StatusCode::OK);
    let cookie = answer.header(SET_COOKIE).expect("a session cookie");
    let (_, value) = cookie.split_once('=').expect("a name and a value");
    value.split(';').next().expect("a value").to_owned()
}

async fn read(state: &AppState, path: &str, session_token: Option<&str>) -> (String, Value) {
    let answer = send_to(state.clone(), Method::GET, path, None, session_token).await;
    assert_eq!(answer.status, StatusCode::OK, "{path}");
    let text = String::from_utf8(answer.body.clone()).expect("the answer is text");
    (text, answer.json())
}

// AC: RT-07.8
#[tokio::test]
async fn rt_07_8_a_diagram_of_the_last_release_opens_as_it_was_and_is_live_from_there() {
    let database = filled_old_database("live-old-diagrams")
        .await
        .upgrade()
        .await;
    let state = AppState {
        clock: Arc::new(FixedClock::default()),
        password_hasher: Arc::new(CountingPasswordHasher::default()),
        ..database.state()
    };
    let token = sign_in(&state).await;

    // Byte for byte, so nothing was written again on the way.
    let shared_path = format!("/api/shared/{SHARE_ID}");
    for (path, session_token) in [
        (diagram_path(), Some(token.as_str())),
        (shared_path.clone(), None),
    ] {
        let (text, opened) = read(&state, &path, session_token).await;
        assert!(text.contains(respaced_library().trim()), "{path}");
        assert_eq!(opened["revision"], REVISION, "{path}");
    }
    let versions_path = format!("{}/versions", diagram_path());
    let (_, versions) = read(&state, &versions_path, Some(&token)).await;
    let listed: Vec<(&Value, &Value)> = versions
        .as_array()
        .expect("a list")
        .iter()
        .map(|version| (&version["name"], &version["revision"]))
        .collect();
    assert_eq!(
        listed,
        [(&json!("Second"), &json!(5)), (&json!("First"), &json!(3))]
    );
    let version_path = format!("{versions_path}/first");
    let (version_text, _) = read(&state, &version_path, Some(&token)).await;
    assert!(version_text.contains(tagged_library().trim()));

    let listener = TcpListener::bind("127.0.0.1:0").await.expect("a free port");
    let address = listener.local_addr().expect("the listener has an address");
    let router = build_router(state.clone());
    tokio::spawn(serve(listener, router, std::future::pending()));
    let mut editor = LiveClient::open(address, LIBRARY_ID, &token)
        .await
        .expect("the connection opens");
    editor.send(join_message(REVISION)).await;
    let joined = editor.receive().await;
    assert_eq!(joined["type"], "joined", "{joined}");
    assert_eq!(joined["revision"], REVISION);
    editor
        .send(batch_message(1, REVISION, rename_diagram("Branches")))
        .await;
    assert_eq!(editor.receive().await["revision"], REVISION + 1);

    // The first live change is all that is new.
    let mut expected: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON");
    expected["name"] = json!("Branches");
    let (_, mut changed) = read(&state, &shared_path, None).await;
    assert_eq!(changed["revision"], REVISION + 1);
    expected["meta"] = Value::Null;
    changed["document"]["meta"] = Value::Null;
    assert_eq!(changed["document"], expected);
    let (_, versions_after) = read(&state, &versions_path, Some(&token)).await;
    assert_eq!(versions_after, versions);
}
