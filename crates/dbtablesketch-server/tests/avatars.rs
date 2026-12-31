//! The photo of an account (AC-07) over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set): what the server takes, who reads it and what takes it away.

mod common;

use std::sync::Arc;

use axum::http::header::{
    CACHE_CONTROL, CONTENT_TYPE, HeaderName, RETRY_AFTER, X_CONTENT_TYPE_OPTIONS,
};
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::avatars::change_limit::{
    AVATAR_CHANGES_PER_ACCOUNT, AvatarChangeLimit,
};
use dbtablesketch_server::features::avatars::routes::AVATAR_BODY_LIMIT_BYTES;
use dbtablesketch_server::state::AppState;
use serde_json::json;
use time::Duration;

use common::audit_log::{event_by, stored_events};
use common::avatar_steps::{
    ACCOUNT_AVATAR_PATH, jpeg_of, read_photo, set_photo, small_photo, upload_request,
};
use common::fixed_now;
use common::invitation_steps::assert_error;
use common::sharing_server::{Answer, MEMBER_EMAIL, SharingServer, answer_of, request_for};
use common::team_server::MEMBER_USER_ID;
use common::user_requests::{USERS_PATH, delete_own_account, owner_user_id};

/// An id no photo has.
const UNKNOWN_AVATAR_ID: &str = "00000000000000000000000000000000";

fn user_avatar_path(user_id: &str) -> String {
    format!("{USERS_PATH}/{user_id}/avatar")
}

async fn photo_count(server: &SharingServer) -> i64 {
    server
        .database
        .count("SELECT COUNT(*) FROM user_avatars", &[])
        .await
}

async fn delete_own_photo(server: &SharingServer, session_token: Option<&str>) -> Answer {
    server
        .send(Method::DELETE, ACCOUNT_AVATAR_PATH, None, session_token)
        .await
}

async fn remove_photo_of(server: &SharingServer, user_id: &str, session_token: &str) -> Answer {
    let path = user_avatar_path(user_id);
    server
        .send(Method::DELETE, &path, None, Some(session_token))
        .await
}

// AC: AC-07.4
#[tokio::test]
async fn ac_07_4_a_new_photo_replaces_the_one_before_and_removing_it_leaves_none() {
    let server = SharingServer::start("photo-replaced").await;
    let owner_photo_id = set_photo(&server, small_photo(9), &server.owner_token).await;
    let first_id = set_photo(&server, small_photo(1), &server.member_token).await;
    let second_id = set_photo(&server, small_photo(2), &server.member_token).await;
    assert_ne!(first_id, second_id);
    assert_eq!(photo_count(&server).await, 2, "one for each person");

    let reader = Some(server.owner_token.as_str());
    let replaced = read_photo(&server, &first_id, reader).await;
    assert_error(&replaced, StatusCode::NOT_FOUND, "not_found", "replaced");
    let current = read_photo(&server, &second_id, reader).await;
    assert_eq!(current.status, StatusCode::OK);
    assert!(
        current.body == small_photo(2),
        "the bytes as they were sent"
    );

    for case in ["removed", "removed again"] {
        let removed = delete_own_photo(&server, Some(&server.member_token)).await;
        assert_eq!(removed.status, StatusCode::NO_CONTENT, "{case}");
        let gone = read_photo(&server, &second_id, reader).await;
        assert_error(&gone, StatusCode::NOT_FOUND, "not_found", case);
    }
    let others = read_photo(&server, &owner_photo_id, reader).await;
    assert_eq!(others.status, StatusCode::OK, "somebody else's stays");
}

// AC: AC-07.4
#[tokio::test]
async fn ac_07_4_what_is_no_small_jpeg_is_refused_and_the_stored_photo_stays() {
    let server = SharingServer::start("photo-refused").await;
    let token = Some(server.member_token.as_str());
    let avatar_id = set_photo(&server, small_photo(1), &server.member_token).await;
    let too_large = jpeg_of(256, 256, AVATAR_BODY_LIMIT_BYTES + 1, 1);
    let mut cut_short = small_photo(1);
    cut_short.truncate(1_000);
    let jpeg = Some("image/jpeg");
    let unsupported = (StatusCode::UNSUPPORTED_MEDIA_TYPE, "unsupported_media_type");
    let invalid = (StatusCode::UNPROCESSABLE_ENTITY, "invalid_fields");
    for (case, content_type, image, (status, code)) in [
        ("a PNG", Some("image/png"), small_photo(2), unsupported),
        (
            "an SVG",
            Some("image/svg+xml"),
            b"<svg/>".to_vec(),
            unsupported,
        ),
        ("no content type", None, small_photo(2), unsupported),
        (
            "one byte too many",
            jpeg,
            too_large,
            (StatusCode::PAYLOAD_TOO_LARGE, "body_too_large"),
        ),
        ("nothing", jpeg, Vec::new(), invalid),
        ("a page", jpeg, b"<script></script>".to_vec(), invalid),
        ("cut short", jpeg, cut_short, invalid),
        ("too wide", jpeg, jpeg_of(257, 256, 2_000, 2), invalid),
        ("too low", jpeg, jpeg_of(256, 255, 2_000, 2), invalid),
    ] {
        let answer = server
            .send_request(upload_request(content_type, image, token))
            .await;
        assert_error(&answer, status, code, case);
    }
    let kept = read_photo(&server, &avatar_id, token).await;
    assert!(kept.body == small_photo(1), "the stored photo stays");
}

// AC: AC-07.4
#[tokio::test]
async fn ac_07_4_a_photo_of_64_kib_is_taken() {
    let server = SharingServer::start("photo-largest").await;
    assert_eq!(AVATAR_BODY_LIMIT_BYTES, 64 * 1024);
    let largest = jpeg_of(256, 256, AVATAR_BODY_LIMIT_BYTES, 1);
    let avatar_id = set_photo(&server, largest.clone(), &server.member_token).await;
    let answer = read_photo(&server, &avatar_id, Some(&server.member_token)).await;
    assert!(answer.body == largest);
}

// AC: AC-07.4, AC-07.5
#[tokio::test]
async fn ac_07_4_every_request_about_a_photo_needs_a_session() {
    let server = SharingServer::start("photo-session").await;
    let avatar_id = set_photo(&server, small_photo(1), &server.member_token).await;
    let upload = upload_request(Some("image/jpeg"), small_photo(2), None);
    for (case, answer) in [
        ("setting", server.send_request(upload).await),
        ("removing", delete_own_photo(&server, None).await),
        ("reading", read_photo(&server, &avatar_id, None).await),
    ] {
        assert_error(&answer, StatusCode::UNAUTHORIZED, "unauthenticated", case);
    }
    assert_eq!(photo_count(&server).await, 1);
}

// AC: AC-07.4
#[tokio::test]
async fn ac_07_4_setting_and_removing_a_photo_share_one_limit_for_each_account() {
    let server = SharingServer::start("photo-limit").await;
    // One limit for every request, as one running server has.
    let avatar_change_limit = Arc::new(AvatarChangeLimit::default());
    let state = || AppState {
        avatar_change_limit: avatar_change_limit.clone(),
        ..server.state()
    };
    let upload = |session_token: &str| {
        upload_request(Some("image/jpeg"), small_photo(1), Some(session_token))
    };
    let removal = || {
        request_for(
            Method::DELETE,
            ACCOUNT_AVATAR_PATH,
            None,
            Some(&server.member_token),
        )
    };
    // What is refused for itself does not count.
    let refused = upload_request(Some("image/jpeg"), Vec::new(), Some(&server.member_token));
    let answer = answer_of(state(), refused).await;
    assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY);
    let removed = answer_of(state(), removal()).await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    for _ in 1..AVATAR_CHANGES_PER_ACCOUNT {
        let answer = answer_of(state(), upload(&server.member_token)).await;
        assert_eq!(answer.status, StatusCode::OK);
    }

    server.clock.set(fixed_now() + Duration::minutes(20));
    for (case, request) in [
        ("setting", upload(&server.member_token)),
        ("removing", removal()),
    ] {
        let answer = answer_of(state(), request).await;
        let code = "too_many_avatar_changes";
        assert_error(&answer, StatusCode::TOO_MANY_REQUESTS, code, case);
        assert_eq!(answer.header(RETRY_AFTER), Some("2400"), "{case}");
    }
    assert_eq!(photo_count(&server).await, 1, "the photo stays");
    let others = answer_of(state(), upload(&server.owner_token)).await;
    assert_eq!(others.status, StatusCode::OK, "somebody else's limit");

    server.clock.set(fixed_now() + Duration::hours(1));
    let later = answer_of(state(), removal()).await;
    assert_eq!(later.status, StatusCode::NO_CONTENT);
}

// AC: AC-07.5
#[tokio::test]
async fn ac_07_5_a_photo_is_a_jpeg_the_browser_keeps_for_a_year_and_nobody_else() {
    let server = SharingServer::start("photo-headers").await;
    let avatar_id = set_photo(&server, small_photo(1), &server.member_token).await;
    // The owner shares nothing with the member: the id alone opens it.
    let answer = read_photo(&server, &avatar_id, Some(&server.owner_token)).await;
    assert_eq!(answer.status, StatusCode::OK);
    let expected_headers: [(HeaderName, &str); 3] = [
        (CONTENT_TYPE, "image/jpeg"),
        (CACHE_CONTROL, "private, max-age=31536000, immutable"),
        (X_CONTENT_TYPE_OPTIONS, "nosniff"),
    ];
    for (name, value) in expected_headers {
        assert_eq!(answer.header(&name), Some(value), "{name}");
    }
}

// AC: AC-07.5
#[tokio::test]
async fn ac_07_5_every_id_that_opens_nothing_answers_the_same_404() {
    let server = SharingServer::start("photo-unknown").await;
    let avatar_id = set_photo(&server, small_photo(1), &server.member_token).await;
    let token = Some(server.member_token.as_str());
    let unknown = read_photo(&server, UNKNOWN_AVATAR_ID, token).await;
    assert_error(&unknown, StatusCode::NOT_FOUND, "not_found", "unknown");
    assert_eq!(unknown.header(CACHE_CONTROL), None, "not kept for a year");
    for wrong_id in [&avatar_id.to_uppercase(), "abc", "%FF", MEMBER_USER_ID] {
        // An id of digits alone has no upper case.
        if wrong_id == avatar_id {
            continue;
        }
        let answer = read_photo(&server, wrong_id, token).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{wrong_id}");
        assert!(answer.body == unknown.body, "{wrong_id}: another body");
    }
}

// AC: AC-07.7
#[tokio::test]
async fn ac_07_7_deleting_the_account_deletes_the_photo() {
    let server = SharingServer::start("photo-account").await;
    let owner_photo_id = set_photo(&server, small_photo(1), &server.owner_token).await;
    let avatar_id = set_photo(&server, small_photo(2), &server.member_token).await;
    let deleted = delete_own_account(&server, MEMBER_EMAIL, &server.member_token).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);

    let reader = Some(server.owner_token.as_str());
    let gone = read_photo(&server, &avatar_id, reader).await;
    assert_error(&gone, StatusCode::NOT_FOUND, "not_found", "the member's");
    let kept = read_photo(&server, &owner_photo_id, reader).await;
    assert_eq!(kept.status, StatusCode::OK, "the owner's");
    assert_eq!(photo_count(&server).await, 1);
}

// AC: AC-07.7
#[tokio::test]
async fn ac_07_7_deleting_somebody_elses_account_deletes_their_photo() {
    let server = SharingServer::start("photo-account-by-admin").await;
    set_photo(&server, small_photo(1), &server.member_token).await;
    let deleted = server
        .send(
            Method::DELETE,
            &format!("{USERS_PATH}/{MEMBER_USER_ID}"),
            Some(&json!({ "confirmation": MEMBER_EMAIL }).to_string()),
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(photo_count(&server).await, 0);
}

// AC: AC-07.7
#[tokio::test]
async fn ac_07_7_an_admin_removes_a_photo_and_the_log_says_so_once() {
    let server = SharingServer::start("photo-by-admin").await;
    let owner_photo_id = set_photo(&server, small_photo(1), &server.owner_token).await;
    let avatar_id = set_photo(&server, small_photo(2), &server.member_token).await;
    assert_eq!(
        stored_events(&server.database).await,
        [],
        "one's own photo is no event"
    );
    for case in ["with a photo", "without one"] {
        let removed = remove_photo_of(&server, MEMBER_USER_ID, &server.owner_token).await;
        assert_eq!(removed.status, StatusCode::NO_CONTENT, "{case}");
        let admin_user_id = owner_user_id(&server).await;
        let kind = AuditKind::AccountPhotoRemoved;
        assert_eq!(
            stored_events(&server.database).await,
            [event_by(
                &admin_user_id,
                kind,
                "",
                MEMBER_USER_ID,
                json!({})
            )],
            "{case}"
        );
    }
    let reader = Some(server.member_token.as_str());
    let gone = read_photo(&server, &avatar_id, reader).await;
    assert_error(&gone, StatusCode::NOT_FOUND, "not_found", "the member's");
    let kept = read_photo(&server, &owner_photo_id, reader).await;
    assert_eq!(kept.status, StatusCode::OK, "the admin's own");

    let nobody = remove_photo_of(&server, "nobody", &server.owner_token).await;
    assert_error(&nobody, StatusCode::NOT_FOUND, "not_found", "no account");
}

// AC: AC-07.7
#[tokio::test]
async fn ac_07_7_nobody_sets_another_persons_photo_and_only_an_admin_removes_it() {
    let server = SharingServer::start("photo-of-others").await;
    let owner_photo_id = set_photo(&server, small_photo(1), &server.owner_token).await;
    let owner_id = owner_user_id(&server).await;
    let refused = remove_photo_of(&server, &owner_id, &server.member_token).await;
    assert_error(&refused, StatusCode::FORBIDDEN, "forbidden", "a member");

    for (session_token, user_id) in [
        (&server.owner_token, MEMBER_USER_ID),
        (&server.member_token, owner_id.as_str()),
    ] {
        let mut request = upload_request(Some("image/jpeg"), small_photo(3), Some(session_token));
        *request.uri_mut() = user_avatar_path(user_id)
            .parse()
            .expect("the path is valid");
        let answer = server.send_request(request).await;
        assert_eq!(answer.status, StatusCode::METHOD_NOT_ALLOWED);
    }
    assert_eq!(photo_count(&server).await, 1);
    let kept = read_photo(&server, &owner_photo_id, Some(&server.member_token)).await;
    assert!(kept.body == small_photo(1));
}
