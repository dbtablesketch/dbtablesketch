//! The tokens of private embeds (SH-05.4 to SH-05.6) over the real router and a real database (SQLite,
//! or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set): who gets one, the one request it
//! opens, and everything that ends it. No assertion message prints a token.

mod common;

use axum::body::Body;
use axum::http::header::{
    AUTHORIZATION, CACHE_CONTROL, CONTENT_TYPE, COOKIE, ETAG, IF_NONE_MATCH, SET_COOKIE,
};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::access::level::{AccessLevel, LevelCheck};
use dbtablesketch_server::features::access::route_rules::{DIAGRAM_PATH, ROUTE_RULES};
use dbtablesketch_server::features::auth::session_service::session_token_hash;
use dbtablesketch_server::features::embeds::repository::NewEmbedToken;
use dbtablesketch_server::features::embeds::service::{
    EMBED_TOKEN_LIFETIME, EMBED_TOKENS_PER_SESSION,
};
use dbtablesketch_server::features::instance::route_rules::{
    INSTANCE_PATH, INSTANCE_ROUTE_RULES, InstanceRightsRow,
};
use dbtablesketch_server::features::teams::route_rules::{TEAM_PATH, TEAM_ROUTE_RULES};
use serde_json::json;
use time::format_description::well_known::Rfc3339;
use time::{Duration, OffsetDateTime};

use common::account_requests::new_password;
use common::diagram_requests::MISSING_DIAGRAM_ID;
use common::embed_requests::{embed_tokens_path, issue_embed_token, read_embedded};
use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, MEMBER_EMAIL, SharingServer, session_token,
};
use common::signed_in_routes::SIGNED_IN_API_ROUTES;
use common::team_server::{MEMBER_USER_ID, TeamServer};
use common::user_requests::{send_suspension, session_status, sign_in};
use common::{fixed_now, valid_password};

/// A second diagram of the owner.
const OTHER_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000702";

/// A server whose private library the member can view.
async fn start_with_viewer(test_name: &str) -> SharingServer {
    let server = SharingServer::start(&format!("embed-tokens-{test_name}")).await;
    grant_view(&server, LIBRARY_ID).await;
    server
}

async fn grant_view(server: &SharingServer, diagram_id: &str) {
    server
        .database
        .execute(
            "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, 'view')",
            &[diagram_id, MEMBER_USER_ID],
        )
        .await;
}

/// The member's token for the library.
async fn member_embed_token(server: &SharingServer) -> String {
    issue_embed_token(server, LIBRARY_ID, &server.member_token).await
}

async fn library_status(server: &SharingServer, token: &str) -> StatusCode {
    read_embedded(server, LIBRARY_ID, Some(token)).await.status
}

async fn stored_token_count(server: &SharingServer) -> i64 {
    server
        .database
        .count("SELECT COUNT(*) FROM embed_tokens", &[])
        .await
}

fn assert_unauthenticated(answer: &Answer, case: &str) {
    assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{case}");
    assert_eq!(answer.error_code(), "unauthenticated", "{case}");
}

// AC: SH-05.4
#[tokio::test]
async fn sh_05_4_whoever_can_open_the_diagram_gets_a_token_that_is_stored_as_its_hash() {
    let server = start_with_viewer("made").await;
    let answer = server
        .send(
            Method::POST,
            &embed_tokens_path(LIBRARY_ID),
            None,
            Some(&server.member_token),
        )
        .await;
    assert_eq!(answer.status, StatusCode::CREATED);
    assert_eq!(answer.header(CACHE_CONTROL), Some("no-store"));
    let body = answer.json();
    assert_eq!(body.as_object().expect("an object").len(), 2);
    let token = body["token"].as_str().expect("the token is text");
    assert_eq!(token.len(), 64, "32 bytes in hex");
    assert!(token.bytes().all(|byte| byte.is_ascii_hexdigit()));
    let expires_at = body["expires_at"].as_str().expect("the expiry is text");
    let expires_at = OffsetDateTime::parse(expires_at, &Rfc3339).expect("RFC 3339");
    assert_eq!(expires_at, fixed_now() + Duration::hours(8));

    let rows = server
        .database
        .text_rows(
            "SELECT token_hash, diagram_id, session_id FROM embed_tokens",
            &[],
        )
        .await;
    let expected_row = [
        session_token_hash(token),
        LIBRARY_ID.to_owned(),
        session_token_hash(&server.member_token),
    ];
    assert_eq!(rows.len(), 1);
    assert!(rows[0] == expected_row, "the row has the hashes");
    for (table_name, table_rows) in server.database.contents().await {
        assert!(
            table_rows.iter().all(|row| !row.contains(token)),
            "{table_name} has the token itself"
        );
    }
}

// AC: SH-05.4
#[tokio::test]
async fn sh_05_4_nobody_gets_a_token_without_a_session_or_a_level() {
    let server = SharingServer::start("embed-tokens-refused").await;
    let library_path = embed_tokens_path(LIBRARY_ID);
    let signed_out = server.send(Method::POST, &library_path, None, None).await;
    assert_unauthenticated(&signed_out, "signed out");

    let member_token = Some(server.member_token.as_str());
    let missing_path = embed_tokens_path(MISSING_DIAGRAM_ID);
    let missing = server
        .send(Method::POST, &missing_path, None, member_token)
        .await;
    assert_eq!(missing.status, StatusCode::NOT_FOUND);
    assert_eq!(missing.error_code(), "not_found");
    for visibility in ["private", "public"] {
        server.set_visibility(visibility).await;
        let without_level = server
            .send(Method::POST, &library_path, None, member_token)
            .await;
        assert!(without_level == missing, "{visibility}: as an unknown id");
    }
    assert_eq!(stored_token_count(&server).await, 0);
}

// AC: SH-05.4
#[tokio::test]
async fn sh_05_4_a_session_that_ended_during_the_request_leaves_no_token() {
    let server = start_with_viewer("ended-session").await;
    let new_token = NewEmbedToken {
        token_hash: "some-hash".to_owned(),
        diagram_id: LIBRARY_ID.to_owned(),
        session_token_hash: "no-session-has-this-hash".to_owned(),
        created_at: fixed_now(),
        expires_at: fixed_now() + EMBED_TOKEN_LIFETIME,
    };
    let level_check = LevelCheck::new(MEMBER_USER_ID, AccessLevel::View);
    let refused = server
        .state()
        .embed_tokens
        .store_token(level_check, new_token, EMBED_TOKENS_PER_SESSION)
        .await;
    assert!(matches!(refused, Err(AppError::Unauthenticated)));
    assert_eq!(stored_token_count(&server).await, 0);
}

// AC: SH-05.5
#[tokio::test]
async fn sh_05_5_a_token_reads_its_private_diagram_as_a_share_id_reads_a_public_one() {
    let server = start_with_viewer("reads").await;
    let token = member_embed_token(&server).await;
    let embedded = read_embedded(&server, LIBRARY_ID, Some(&token)).await;
    assert_eq!(embedded.status, StatusCode::OK);
    assert_eq!(embedded.header(ETAG), Some("W/\"1\""));
    assert_eq!(embedded.header(CACHE_CONTROL), Some("private, no-cache"));
    assert!(embedded.header(SET_COOKIE).is_none());

    let request = |if_none_match: &str| {
        Request::get(format!("/api/embedded-diagrams/{LIBRARY_ID}"))
            .header(AUTHORIZATION, format!("Bearer {token}"))
            .header(IF_NONE_MATCH, if_none_match)
            .body(Body::empty())
            .expect("the request is valid")
    };
    let held = server.send_request(request("W/\"1\"")).await;
    assert_eq!(held.status, StatusCode::NOT_MODIFIED);
    assert!(held.body.is_empty());
    assert_eq!(held.header(CACHE_CONTROL), Some("private, no-cache"));

    let share_id = server.make_public().await;
    let shared = server.read_shared(&share_id).await;
    assert!(embedded.body == shared.body, "the same body");

    let renamed = LIBRARY_DOCUMENT.replacen("Library", "Archive", 1);
    assert_ne!(renamed, LIBRARY_DOCUMENT);
    server.save(1, &renamed).await;
    let newer = server.send_request(request("W/\"1\"")).await;
    assert_eq!(newer.status, StatusCode::OK);
    assert_eq!(newer.json()["revision"], 2);
}

// AC: SH-05.5
#[tokio::test]
async fn sh_05_5_without_a_working_token_every_diagram_answers_401() {
    let server = start_with_viewer("no-token").await;
    let token = member_embed_token(&server).await;
    let first_answer = read_embedded(&server, LIBRARY_ID, None).await;
    assert_unauthenticated(&first_answer, "no token");
    let bad_tokens = [
        None,
        Some(String::new()),
        Some("abc".to_owned()),
        Some("0".repeat(64)),
        Some(session_token_hash(&token)),
        Some(server.member_token.clone()),
        Some(format!("{token}0")),
    ];
    for diagram_id in [LIBRARY_ID, MISSING_DIAGRAM_ID, "%FF"] {
        for (index, bad_token) in bad_tokens.iter().enumerate() {
            let answer = read_embedded(&server, diagram_id, bad_token.as_deref()).await;
            assert!(answer == first_answer, "{diagram_id} with token {index}");
        }
    }
    // The session cookie alone opens nothing, not even for the owner.
    for session_token in [&server.member_token, &server.owner_token] {
        let path = format!("/api/embedded-diagrams/{LIBRARY_ID}");
        let answer = server
            .send(Method::GET, &path, None, Some(session_token))
            .await;
        assert!(answer == first_answer, "a session is no token");
    }
}

// AC: SH-05.5
#[tokio::test]
async fn sh_05_5_a_token_finds_no_other_diagram() {
    let server = start_with_viewer("other-diagram").await;
    let other_document = LIBRARY_DOCUMENT.replace(LIBRARY_ID, OTHER_DIAGRAM_ID);
    let created = server
        .send(
            Method::POST,
            "/api/diagrams",
            Some(&other_document),
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    grant_view(&server, OTHER_DIAGRAM_ID).await;

    let token = member_embed_token(&server).await;
    let missing = read_embedded(&server, MISSING_DIAGRAM_ID, Some(&token)).await;
    assert_eq!(missing.status, StatusCode::NOT_FOUND);
    assert_eq!(missing.error_code(), "not_found");
    for diagram_id in [OTHER_DIAGRAM_ID, "abc", "%FF", "%00"] {
        let answer = read_embedded(&server, diagram_id, Some(&token)).await;
        assert!(answer == missing, "{diagram_id} answers as an unknown id");
    }
    let other_token = issue_embed_token(&server, OTHER_DIAGRAM_ID, &server.member_token).await;
    let other = read_embedded(&server, OTHER_DIAGRAM_ID, Some(&other_token)).await;
    assert_eq!(other.status, StatusCode::OK);
}

// AC: SH-05.5
#[tokio::test]
async fn sh_05_5_every_other_route_that_needs_a_user_answers_401_to_a_token() {
    // The owner's token, for a diagram in a team of theirs, so a session would open every route.
    let team_server = TeamServer::start("embed-token-routes").await;
    team_server.move_library_into_team().await;
    let server = &team_server.server;
    let token = issue_embed_token(server, LIBRARY_ID, &server.owner_token).await;

    let mut requests: Vec<(Method, String)> = Vec::new();
    for rule in ROUTE_RULES {
        let path = format!("/api{DIAGRAM_PATH}{}", rule.path);
        requests.push((rule.method.clone(), path));
    }
    for rule in TEAM_ROUTE_RULES {
        let path = format!("/api{TEAM_PATH}{}", rule.path);
        requests.push((rule.method.clone(), path));
    }
    for rule in INSTANCE_ROUTE_RULES {
        if rule.row != InstanceRightsRow::Anyone {
            let path = format!("/api{INSTANCE_PATH}{}", rule.path);
            requests.push((rule.method.clone(), path));
        }
    }
    let other_routes = [
        ("GET", "/api/diagrams"),
        ("POST", "/api/diagrams"),
        ("PATCH", "/api/account"),
        ("DELETE", "/api/account"),
        ("POST", "/api/account/password"),
    ];
    for (method, path) in SIGNED_IN_API_ROUTES.into_iter().chain(other_routes) {
        let method = method.parse().expect("the method is valid");
        requests.push((method, path.to_owned()));
    }

    let contents_before = server.database.contents().await;
    for (method, path) in requests {
        let path = path
            .replace("{diagram_id}", LIBRARY_ID)
            .replace("{team_id}", &team_server.team_id)
            .replace("{user_id}", MEMBER_USER_ID)
            .replace("{version_id}", "some-version")
            .replace("{thread_id}", "some-thread")
            .replace("{message_id}", "some-message")
            .replace("{group_id}", "some-group")
            .replace("{folder_id}", "some-folder")
            .replace("{invitation_id}", "some-invitation")
            .replace("{token_id}", "some-token");
        assert!(!path.contains('{'), "fill in every id of {path}");
        // Neither where the token belongs nor in the place of a session's.
        for (header_name, header_value) in [
            (AUTHORIZATION, format!("Bearer {token}")),
            (COOKIE, format!("dbtablesketch_session={token}")),
        ] {
            let case = format!("{method} {path} with {header_name}");
            let request = Request::builder()
                .method(method.clone())
                .uri(&path)
                .header(header_name, header_value)
                .header(CONTENT_TYPE, "application/json")
                .body(Body::from("{}"))
                .expect("the request is valid");
            assert_unauthenticated(&server.send_request(request).await, &case);
        }
    }
    assert!(
        server.database.contents().await == contents_before,
        "no request changed a table"
    );
    assert_eq!(library_status(server, &token).await, StatusCode::OK);
}

// AC: SH-05.6
#[tokio::test]
async fn sh_05_6_a_token_works_for_8_hours() {
    let server = start_with_viewer("8-hours").await;
    let token = member_embed_token(&server).await;
    server
        .clock
        .set(fixed_now() + Duration::hours(8) - Duration::seconds(1));
    assert_eq!(library_status(&server, &token).await, StatusCode::OK);
    server.clock.set(fixed_now() + Duration::hours(8));
    let expired = read_embedded(&server, LIBRARY_ID, Some(&token)).await;
    assert_unauthenticated(&expired, "after 8 hours");
    // The session goes on, and gives a new one.
    let next_token = member_embed_token(&server).await;
    assert_eq!(library_status(&server, &next_token).await, StatusCode::OK);
}

// AC: SH-05.6
#[tokio::test]
async fn sh_05_6_a_token_ends_with_an_expired_session_and_never_renews_it() {
    let server = start_with_viewer("expired-session").await;
    let token = member_embed_token(&server).await;
    let session_hash = session_token_hash(&server.member_token);
    let expires_at = (fixed_now() + Duration::hours(1))
        .format(&Rfc3339)
        .expect("the time is written");
    server
        .database
        .execute(
            "UPDATE sessions SET last_used_at = '2026-01-01T00:00:00Z', expires_at = ? \
             WHERE token_hash = ?",
            &[&expires_at, &session_hash],
        )
        .await;
    let sessions_before = server.database.contents().await["sessions"].clone();
    // Long after the last renewal, when a use of the session itself would renew it.
    assert_eq!(library_status(&server, &token).await, StatusCode::OK);
    server.clock.set(fixed_now() + Duration::hours(1));
    let ended = read_embedded(&server, LIBRARY_ID, Some(&token)).await;
    assert_unauthenticated(&ended, "the session has expired");
    assert!(
        server.database.contents().await["sessions"] == sessions_before,
        "a token leaves the session as it is"
    );
}

// AC: SH-05.6
#[tokio::test]
async fn sh_05_6_signing_out_ends_the_tokens_of_that_session_only() {
    let server = start_with_viewer("sign-out").await;
    let second_browser = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    let second_session = session_token(&second_browser);
    let token = member_embed_token(&server).await;
    let second_token = issue_embed_token(&server, LIBRARY_ID, &second_session).await;
    let owner_embed_token = issue_embed_token(&server, LIBRARY_ID, &server.owner_token).await;

    let signed_out = server
        .send(
            Method::POST,
            "/api/auth/sign-out",
            None,
            Some(&server.member_token),
        )
        .await;
    assert_eq!(signed_out.status, StatusCode::NO_CONTENT);
    let ended = read_embedded(&server, LIBRARY_ID, Some(&token)).await;
    assert_unauthenticated(&ended, "signed out");
    assert_eq!(library_status(&server, &second_token).await, StatusCode::OK);

    let everywhere = server
        .send(
            Method::POST,
            "/api/auth/sign-out-everywhere",
            None,
            Some(&second_session),
        )
        .await;
    assert_eq!(everywhere.status, StatusCode::NO_CONTENT);
    let ended = read_embedded(&server, LIBRARY_ID, Some(&second_token)).await;
    assert_unauthenticated(&ended, "signed out everywhere");
    assert_eq!(
        library_status(&server, &owner_embed_token).await,
        StatusCode::OK,
        "another person's token"
    );
}

// AC: SH-05.6
#[tokio::test]
async fn sh_05_6_a_new_password_ends_the_tokens_of_the_sessions_it_ends() {
    let server = start_with_viewer("new-password").await;
    let second_browser = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    let second_session = session_token(&second_browser);
    let token = member_embed_token(&server).await;
    let second_token = issue_embed_token(&server, LIBRARY_ID, &second_session).await;
    let body = json!({
        "current_password": valid_password(),
        "new_password": new_password(),
    })
    .to_string();
    let changed = server
        .send(
            Method::POST,
            "/api/account/password",
            Some(&body),
            Some(&server.member_token),
        )
        .await;
    assert_eq!(changed.status, StatusCode::NO_CONTENT);
    assert_eq!(
        library_status(&server, &token).await,
        StatusCode::OK,
        "the session that changed it goes on"
    );
    let ended = read_embedded(&server, LIBRARY_ID, Some(&second_token)).await;
    assert_unauthenticated(&ended, "the other session has ended");
}

// AC: SH-05.6
#[tokio::test]
async fn sh_05_6_suspending_ends_the_tokens() {
    let server = start_with_viewer("suspended").await;
    let token = member_embed_token(&server).await;
    let suspended =
        send_suspension(&server, Method::PUT, MEMBER_USER_ID, &server.owner_token).await;
    assert_eq!(suspended.status, StatusCode::NO_CONTENT);
    let ended = read_embedded(&server, LIBRARY_ID, Some(&token)).await;
    assert_unauthenticated(&ended, "suspended");
    let unsuspended =
        send_suspension(&server, Method::DELETE, MEMBER_USER_ID, &server.owner_token).await;
    assert_eq!(unsuspended.status, StatusCode::NO_CONTENT);
    let still_ended = read_embedded(&server, LIBRARY_ID, Some(&token)).await;
    assert_unauthenticated(&still_ended, "an ended token stays ended");
}

// AC: SH-05.6
#[tokio::test]
async fn sh_05_6_a_suspended_person_reads_nothing_even_while_a_session_is_left() {
    let server = start_with_viewer("suspended-session").await;
    let token = member_embed_token(&server).await;
    server
        .database
        .execute(
            "UPDATE users SET suspended_at = '2026-12-13T09:30:00Z' WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    let ended = read_embedded(&server, LIBRARY_ID, Some(&token)).await;
    assert_unauthenticated(&ended, "suspended");
}

// AC: SH-05.6
#[tokio::test]
async fn sh_05_6_a_token_answers_as_for_an_unknown_id_once_the_person_has_no_access() {
    let server = start_with_viewer("no-access").await;
    let token = member_embed_token(&server).await;
    let missing = read_embedded(&server, MISSING_DIAGRAM_ID, Some(&token)).await;
    let grant_path = format!("/api/diagrams/{LIBRARY_ID}/access/users/{MEMBER_USER_ID}");
    let removed = server
        .send(Method::DELETE, &grant_path, None, Some(&server.owner_token))
        .await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);

    let without_access = read_embedded(&server, LIBRARY_ID, Some(&token)).await;
    assert_eq!(without_access.status, StatusCode::NOT_FOUND);
    assert!(without_access == missing, "as an unknown id");
    server.make_public().await;
    let while_public = read_embedded(&server, LIBRARY_ID, Some(&token)).await;
    assert!(while_public == missing, "a public link gives no level");
    assert_eq!(
        session_status(&server, &server.member_token).await,
        StatusCode::OK,
        "the session goes on"
    );
}

// AC: SH-05.6
#[tokio::test]
async fn sh_05_6_a_new_token_clears_the_expired_ones_and_keeps_20_for_a_session_and_diagram() {
    let server = start_with_viewer("clean-up").await;
    let expired_token = issue_embed_token(&server, LIBRARY_ID, &server.owner_token).await;
    let later = fixed_now() + EMBED_TOKEN_LIFETIME;
    server.clock.set(later - Duration::hours(1));
    let owner_embed_token = issue_embed_token(&server, LIBRARY_ID, &server.owner_token).await;
    assert_eq!(stored_token_count(&server).await, 2);

    let mut member_tokens = Vec::new();
    for number in 0..=EMBED_TOKENS_PER_SESSION {
        server.clock.set(later + Duration::seconds(number));
        member_tokens.push(member_embed_token(&server).await);
    }
    // The expired one is gone, and so is the oldest of the member's 21.
    assert_eq!(
        stored_token_count(&server).await,
        1 + EMBED_TOKENS_PER_SESSION
    );
    for ended_token in [&expired_token, &member_tokens[0]] {
        let ended = read_embedded(&server, LIBRARY_ID, Some(ended_token)).await;
        assert_unauthenticated(&ended, "a token that was cleared away");
    }
    for working_token in member_tokens[1..].iter().chain([&owner_embed_token]) {
        assert_eq!(library_status(&server, working_token).await, StatusCode::OK);
    }
}
