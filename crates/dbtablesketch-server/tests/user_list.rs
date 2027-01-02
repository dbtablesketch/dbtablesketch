//! `GET /api/instance/users` (SV-10.1) over the real router and a real database (SQLite, or PostgreSQL
//! when `DBTABLESKETCH_TEST_DATABASE_URL` is set): what it tells of an account, its order, pages and
//! search, and who may send the requests of the accounts at all.

mod common;

use std::time::{Duration as StdDuration, Instant};

use axum::http::{Method, StatusCode};
use serde_json::{Value, json};
use time::Duration;

use common::fixed_now;
use common::sharing_server::{MEMBER_EMAIL, OWNER_EMAIL, OWNER_NAME, SharingServer, session_token};
use common::team_server::MEMBER_USER_ID;
use common::user_requests::{USERS_PATH, owner_user_id, sign_in, suspension_path};
use common::valid_password;

/// How many accounts the largest list has.
const MANY_ACCOUNTS: usize = 10_000;

/// How long a search among them may take in a debug build on a busy runner.
const SEARCH_TIME_LIMIT: StdDuration = StdDuration::from_secs(3);

/// The admin's page of the list for this query, checked to answer 200.
async fn read_page(server: &SharingServer, query: &str) -> Value {
    let path = format!("{USERS_PATH}{query}");
    let answer = server
        .send(Method::GET, &path, None, Some(&server.owner_token))
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{query}");
    answer.json()
}

fn names(page: &Value) -> Vec<&str> {
    page["users"]
        .as_array()
        .expect("the page has users")
        .iter()
        .map(|user| user["name"].as_str().expect("a user has a name"))
        .collect()
}

/// Stores accounts numbered from 1, each named after its number.
async fn insert_people(server: &SharingServer, count: usize) {
    server
        .database
        .execute(
            "WITH RECURSIVE numbers(number) AS (SELECT 1 UNION ALL SELECT number + 1 FROM numbers \
             WHERE number < CAST(? AS INTEGER)) \
             INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             SELECT '0193b8a0-0000-7000-9000-' || CAST(100000000000 + number AS TEXT), \
             'Person ' || CAST(100000 + number AS TEXT), \
             'person' || CAST(number AS TEXT) || '@example.com', 'none', 'member', \
             '2026-12-13T09:30:00Z', '2026-12-13T09:30:00Z' FROM numbers",
            &[&count.to_string()],
        )
        .await;
}

// AC: SV-10.1
#[tokio::test]
async fn sv_10_1_the_list_tells_exactly_these_things_of_an_account() {
    let server = SharingServer::start("user-list").await;
    server.clock.set(fixed_now() + Duration::hours(1));
    let signed_in = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    assert_eq!(signed_in.status, StatusCode::OK);
    let page = read_page(&server, "").await;
    assert_eq!(
        page,
        json!({
            "users": [
                {
                    "id": owner_user_id(&server).await,
                    "name": OWNER_NAME,
                    "email": OWNER_EMAIL,
                    "role": "admin",
                    "suspended": false,
                    "created_at": "2026-12-13T09:30:00Z",
                    // The session a new account starts with counts too.
                    "last_sign_in_at": "2026-12-13T09:30:00Z",
                    "avatar_id": null,
                },
                {
                    "id": MEMBER_USER_ID,
                    "name": "Grace Hopper",
                    "email": MEMBER_EMAIL,
                    "role": "member",
                    "suspended": false,
                    "created_at": "2026-12-13T09:30:00Z",
                    "last_sign_in_at": "2026-12-13T10:30:00Z",
                    "avatar_id": null,
                },
            ],
            "next_cursor": null,
            "last_admin_id": owner_user_id(&server).await,
        })
    );
    insert_people(&server, 1).await;
    let never_signed_in = read_page(&server, "?search=PERSON1%40").await;
    assert_eq!(never_signed_in["users"][0]["last_sign_in_at"], Value::Null);
}

// AC: SV-10.1
#[tokio::test]
async fn sv_10_1_the_order_and_the_search_are_the_same_on_both_databases() {
    let server = SharingServer::start("user-order").await;
    for (user_id, name, email) in [
        (
            "0193b8a0-0000-7000-8000-0000000000e1",
            "Émile",
            "emile@example.com",
        ),
        (
            "0193b8a0-0000-7000-8000-0000000000e2",
            "ada_b",
            "b@example.com",
        ),
        (
            "0193b8a0-0000-7000-8000-0000000000e3",
            "Zoe",
            "ÖZIL@example.com",
        ),
    ] {
        server
            .database
            .execute(
                "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
                 VALUES (?, ?, ?, 'none', 'member', '2026-12-13T09:30:00Z', \
                 '2026-12-13T09:30:00Z')",
                &[user_id, name, email],
            )
            .await;
    }
    let everybody = [OWNER_NAME, "ada_b", "Grace Hopper", "Zoe", "Émile"];
    for (query, expected) in [
        ("", &everybody[..]),
        ("?search=%20", &everybody[..]),
        ("?search=%C3%89MILE", &["Émile"][..]),
        ("?search=%C3%B6zil", &["Zoe"][..]),
        ("?search=ADA", &[OWNER_NAME, "ada_b"][..]),
        ("?search=%25", &[][..]),
    ] {
        assert_eq!(names(&read_page(&server, query).await), expected, "{query}");
    }
}

// AC: SV-10.1
#[tokio::test]
async fn sv_10_1_a_page_has_fifty_accounts_and_the_cursor_of_the_next() {
    let server = SharingServer::start("user-pages").await;
    insert_people(&server, 100).await;
    let mut listed_names = Vec::new();
    let mut page_sizes = Vec::new();
    let mut query = String::new();
    loop {
        let page = read_page(&server, &query).await;
        page_sizes.push(names(&page).len());
        listed_names.extend(names(&page).into_iter().map(str::to_owned));
        let Some(cursor) = page["next_cursor"].as_str() else {
            break;
        };
        query = format!("?cursor={}", cursor.replace(' ', "%20"));
    }
    assert_eq!(page_sizes, [50, 50, 2]);
    let mut expected_names = vec![OWNER_NAME.to_owned(), "Grace Hopper".to_owned()];
    expected_names.extend((1..=100).map(|number| format!("Person {}", 100_000 + number)));
    assert_eq!(listed_names, expected_names);

    for query in ["?cursor=nothing", "?search=a&search=b"] {
        let path = format!("{USERS_PATH}{query}");
        let refused = server
            .send(Method::GET, &path, None, Some(&server.owner_token))
            .await;
        assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY, "{query}");
        assert_eq!(refused.error_code(), "invalid_fields", "{query}");
    }
}

// AC: SV-10.1
#[tokio::test]
async fn sv_10_1_ten_thousand_accounts_are_searched_in_time() {
    let server = SharingServer::start("user-many").await;
    insert_people(&server, MANY_ACCOUNTS).await;
    let started_at = Instant::now();
    let page = read_page(&server, "?search=PERSON9999%40").await;
    let search_time = started_at.elapsed();
    assert_eq!(names(&page), ["Person 109999"]);
    assert!(
        search_time < SEARCH_TIME_LIMIT,
        "the search took {search_time:?}"
    );
}

// AC: SV-10.1
#[tokio::test]
async fn sv_10_1_only_an_admin_sends_the_requests_of_the_accounts() {
    let server = SharingServer::start("user-rights").await;
    let requests = [
        (Method::GET, USERS_PATH.to_owned(), None),
        (Method::PUT, suspension_path(MEMBER_USER_ID), None),
        (Method::DELETE, suspension_path(MEMBER_USER_ID), None),
        (Method::PUT, suspension_path("nobody"), None),
        (
            Method::PUT,
            format!("{USERS_PATH}/{MEMBER_USER_ID}/role"),
            Some(r#"{"role":"admin"}"#),
        ),
        // A body that cannot be read tells nothing either.
        (
            Method::PUT,
            format!("{USERS_PATH}/{MEMBER_USER_ID}/role"),
            Some("{"),
        ),
    ];
    let contents_before = server.database.contents().await;
    for (position, (method, path, body)) in requests.into_iter().enumerate() {
        for (session_token, status, code) in [
            (
                Some(server.member_token.as_str()),
                StatusCode::FORBIDDEN,
                "forbidden",
            ),
            (None, StatusCode::UNAUTHORIZED, "unauthenticated"),
        ] {
            let answer = server
                .send(method.clone(), &path, body, session_token)
                .await;
            assert_eq!(answer.status, status, "{method}, request {position}");
            assert_eq!(answer.error_code(), code, "{method}, request {position}");
        }
    }
    assert!(server.database.contents().await == contents_before);
}

// AC: SV-10.1
#[tokio::test]
async fn sv_10_1_the_last_sign_in_is_the_newest_session_s() {
    let server = SharingServer::start("last-sign-in").await;
    let last_sign_in = || async {
        let page = read_page(&server, "?search=grace").await;
        page["users"][0]["last_sign_in_at"].clone()
    };
    assert_eq!(last_sign_in().await, "2026-12-13T09:30:00Z");
    server.clock.set(fixed_now() + Duration::days(2));
    // Using a session, which renews it, is no sign-in.
    let used = server
        .send(
            Method::GET,
            "/api/auth/session",
            None,
            Some(&server.member_token),
        )
        .await;
    assert_eq!(used.status, StatusCode::OK);
    assert_eq!(last_sign_in().await, "2026-12-13T09:30:00Z");
    let signed_in = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    assert!(!session_token(&signed_in).is_empty());
    assert_eq!(last_sign_in().await, "2026-12-15T09:30:00Z");
}
