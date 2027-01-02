//! A photo's id beside each name that the app shows an avatar for (the server's half of AC-07.6), over the
//! real router, real sockets and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use std::time::{Duration, Instant};

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use serde_json::{Value, json};

use common::avatar_steps::{ACCOUNT_AVATAR_PATH, set_photo, small_photo, upload_request};
use common::discussion_steps::{
    discussions_path, has_answered, has_started, mention_of, numbered_id, owner_user_id,
    read_discussions, start_discussing, start_pinned,
};
use common::live_client::{LiveClient, LiveServer};
use common::proposal_steps::{declined, read_proposals, send_decline};
use common::sharing_server::{LIBRARY_ID, MEMBER_EMAIL, SharingServer, diagram_path};
use common::team_server::{MEMBER_USER_ID, TeamServer};
use common::user_requests::{USERS_PATH, sign_in};
use common::v1_proposals::add_proposal_sent_by;
use common::valid_password;

const GUEST_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000005";
const GUEST_PHOTO_ID: &str = "0123456789abcdef0123456789abcdef";

/// How soon the others in a live diagram see a new photo (AC-07.6).
const LONGEST_UNTIL_TOLD: Duration = Duration::from_secs(5);

async fn read(server: &SharingServer, path: &str, session_token: &str) -> Value {
    let answer = server
        .send(Method::GET, path, None, Some(session_token))
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{path}");
    answer.json()
}

/// The photo's id beside the person with this id in a list of people. The field is there without a photo
/// too.
fn photo_id_in(people: &Value, id_field: &str, user_id: &str) -> Value {
    let people = people.as_array().expect("a list of people");
    let person = people.iter().find(|person| person[id_field] == user_id);
    let person = person.expect("the person is in the list");
    person.get("avatar_id").expect("the field is there").clone()
}

// AC: AC-07.6
#[tokio::test]
async fn ac_07_6_the_signed_in_person_is_told_their_own_photo() {
    let server = SharingServer::start("photo-own").await;
    let token = server.member_token.as_str();
    let own_paths = ["/api/auth/session", "/api/account"];
    for path in own_paths {
        let user = read(&server, path, token).await["user"].clone();
        assert_eq!(user.get("avatar_id"), Some(&Value::Null), "{path}");
    }

    let avatar_id = set_photo(&server, small_photo(1), token).await;
    for path in own_paths {
        let user = read(&server, path, token).await["user"].clone();
        assert_eq!(user["avatar_id"], avatar_id, "{path}");
    }
    let signed_in = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    assert_eq!(signed_in.json()["user"]["avatar_id"], avatar_id, "sign-in");
    let new_name = json!({ "name": "Grace B. Hopper" }).to_string();
    let renamed = server
        .send(Method::PATCH, "/api/account", Some(&new_name), Some(token))
        .await;
    assert_eq!(renamed.status, StatusCode::OK);
    assert_eq!(renamed.json()["user"]["avatar_id"], avatar_id, "a new name");

    let owner = read(&server, "/api/auth/session", &server.owner_token).await;
    assert_eq!(owner["user"]["avatar_id"], Value::Null, "somebody else");
}

// AC: AC-07.6
#[tokio::test]
async fn ac_07_6_members_the_access_list_and_the_users_page_tell_each_photo() {
    let team_server = TeamServer::start("photos").await;
    let server = &team_server.server;
    team_server.move_library_into_team().await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.grant_to_member(LIBRARY_ID, "edit").await;
    team_server
        .add_guest(GUEST_USER_ID, "guest@example.com", "comment")
        .await;
    let member_photo_id = set_photo(server, small_photo(1), &server.member_token).await;
    // The guest never signs in here, so theirs goes straight in the table.
    team_server
        .change(
            "INSERT INTO user_avatars (user_id, avatar_id, image) \
             SELECT ?, ?, image FROM user_avatars WHERE user_id = ?",
            &[GUEST_USER_ID, GUEST_PHOTO_ID, MEMBER_USER_ID],
        )
        .await;

    let owner_id = team_server.owner_user_id.as_str();
    let owner_token = server.owner_token.as_str();
    let member = (MEMBER_USER_ID, json!(member_photo_id));
    let guest = (GUEST_USER_ID, json!(GUEST_PHOTO_ID));
    let owner = (owner_id, Value::Null);
    let members = read(server, &team_server.team_path("/members"), owner_token).await;
    for (user_id, expected) in [&member, &owner] {
        assert_eq!(photo_id_in(&members, "user_id", user_id), *expected);
    }
    let access_list = read(server, &format!("{}/access", diagram_path()), owner_token).await;
    for (list, (user_id, expected)) in [
        ("people", &member),
        ("people", &guest),
        ("managers", &owner),
    ] {
        let told = photo_id_in(&access_list[list], "user_id", user_id);
        assert_eq!(told, *expected, "{list}");
    }
    let users = read(server, USERS_PATH, owner_token).await;
    for (user_id, expected) in [&member, &guest, &owner] {
        assert_eq!(photo_id_in(&users["users"], "id", user_id), *expected);
    }
}

// AC: AC-07.6
#[tokio::test]
async fn ac_07_6_a_discussion_tells_the_photo_each_person_has_now() {
    let server = start_discussing("photos", AccessLevel::Comment).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let owner_id = owner_user_id(&server).await;
    let (thread_id, first_id, answer_id) = (numbered_id(1), numbered_id(2), numbered_id(3));
    let text = format!("Why, {}?", mention_of(MEMBER_USER_ID));
    has_started(&server, owner_token, &thread_id, &first_id, &text).await;
    has_answered(&server, member_token, &thread_id, &answer_id, "Because.").await;
    let resolved = server
        .send(
            Method::PUT,
            &format!("{}/{thread_id}/status", discussions_path(LIBRARY_ID)),
            Some(&json!({ "status": "resolved" }).to_string()),
            Some(member_token),
        )
        .await;
    assert_eq!(resolved.status, StatusCode::OK);
    let resolver = resolved.json()["resolved_by"].clone();
    assert_eq!(resolver.get("avatar_id"), Some(&Value::Null));

    for fill in [1, 2] {
        let avatar_id = set_photo(&server, small_photo(fill), member_token).await;
        let thread = read_discussions(&server, owner_token, &format!("/{thread_id}")).await;
        let list = read_discussions(&server, owner_token, "?status=resolved").await;
        let people = read_discussions(&server, owner_token, "/people").await;
        let listed = &list["threads"][0];
        for (case, told) in [
            ("the author", &thread["messages"][1]["author"]),
            ("a mention", &thread["messages"][0]["mentions"][0]),
            ("who resolved it", &thread["resolved_by"]),
            ("the newest author", &listed["newest_message"]["author"]),
            (
                "a mention in the list",
                &listed["first_message_mentions"][0],
            ),
            ("whom one may mention", &people[0]),
        ] {
            assert_eq!(told["id"], MEMBER_USER_ID, "{case}");
            assert_eq!(told["avatar_id"], avatar_id, "{case}");
        }
        for person in [&thread["started_by"], &thread["messages"][0]["author"]] {
            assert_eq!(person["id"], owner_id);
            assert_eq!(person.get("avatar_id"), Some(&Value::Null));
        }
    }
}

// AC: AC-07.6
#[tokio::test]
async fn ac_07_6_a_pin_tells_the_photo_of_who_started_its_thread() {
    let server = start_discussing("photos-of-pins", AccessLevel::Comment).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let avatar_id = set_photo(&server, small_photo(1), member_token).await;
    for (session_token, first_number) in [(member_token, 1), (owner_token, 3)] {
        let (thread_id, message_id) = (numbered_id(first_number), numbered_id(first_number + 1));
        let anchor = json!({ "kind": "diagram" });
        let pin = json!({ "x": 10.0, "y": 20.0 });
        let started = start_pinned(
            &server,
            session_token,
            &thread_id,
            &message_id,
            &anchor,
            &pin,
        )
        .await;
        assert_eq!(started.status, StatusCode::CREATED);
    }
    let summary = read_discussions(&server, member_token, "/summary").await;
    let threads = summary["canvas_threads"].as_array().expect("a list");
    let photo_ids: Vec<_> = threads
        .iter()
        .map(|thread| thread["started_by"].get("avatar_id"))
        .collect();
    assert_eq!(photo_ids, [Some(&json!(avatar_id)), Some(&Value::Null)]);
}

// AC: AC-07.6
#[tokio::test]
async fn ac_07_6_a_proposal_tells_the_photos_of_who_sent_it_and_who_decided() {
    let server = start_discussing("photo-proposals", AccessLevel::Edit).await;
    let owner_token = server.owner_token.as_str();
    let member_photo_id = set_photo(&server, small_photo(1), &server.member_token).await;
    let owner_photo_id = set_photo(&server, small_photo(2), owner_token).await;
    let proposal_id = numbered_id(1);
    add_proposal_sent_by(&server, &proposal_id, MEMBER_USER_ID).await;
    let open = read_proposals(&server, owner_token, "").await;
    let sender = &open["proposals"][0]["sent_by"];
    assert_eq!(sender["avatar_id"], member_photo_id);

    let answer = declined(&server, owner_token, &proposal_id, "Not now.").await;
    let read_again = read_proposals(&server, owner_token, &format!("/{proposal_id}")).await;
    for proposal in [answer, read_again] {
        assert_eq!(proposal["sent_by"]["avatar_id"], member_photo_id);
        assert_eq!(proposal["closed_by"]["avatar_id"], owner_photo_id);
    }
    let late = send_decline(&server, &server.member_token, &proposal_id, &json!({})).await;
    assert_eq!(late.status, StatusCode::CONFLICT);
    let decider = &late.json()["error"]["closed_by"];
    assert_eq!(decider["avatar_id"], owner_photo_id);
}

/// Waits until the client is told that the member has this photo, and checks that it was soon.
async fn assert_told_soon(client: &mut LiveClient, avatar_id: &Value, case: &str) {
    let started_at = Instant::now();
    let mut is_told = false;
    while !is_told {
        let message = client.receive_any().await;
        assert_eq!(message["type"], "presence", "{case}: {message}");
        let people = message["people"].as_array().expect("a list");
        is_told = people.iter().any(|person| {
            person["user_id"] == MEMBER_USER_ID && person.get("avatar_id") == Some(avatar_id)
        });
    }
    assert!(started_at.elapsed() < LONGEST_UNTIL_TOLD, "{case}");
}

/// Sets the member's photo on the server that people are connected to, and answers its id.
async fn member_sets_photo(live: &LiveServer, fill: u8) -> Value {
    let token = Some(live.server.member_token.as_str());
    let request = upload_request(Some("image/jpeg"), small_photo(fill), token);
    let answer = live.send_request(request).await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()["avatar_id"].clone()
}

async fn removes_photo(live: &LiveServer, path: &str, session_token: &str) {
    let removed = live.send(Method::DELETE, path, None, session_token).await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT, "{path}");
}

// AC: AC-07.6
#[tokio::test]
async fn ac_07_6_a_live_diagram_is_told_a_new_and_a_removed_photo_of_a_guest_soon() {
    let live = LiveServer::start("photos").await;
    live.grant(Some("view")).await;
    let (owner_token, member_token) = (&live.server.owner_token, &live.server.member_token);
    let _member = live.member_joins(1).await;
    let (mut owner, joined) = live.join(owner_token, 1).await;
    let people = &joined["people"];
    assert_eq!(people[0]["is_guest"], true);
    assert_eq!(photo_id_in(people, "user_id", MEMBER_USER_ID), Value::Null);

    for fill in [1, 2] {
        let avatar_id = member_sets_photo(&live, fill).await;
        assert_told_soon(&mut owner, &avatar_id, "a new photo").await;
    }
    removes_photo(&live, ACCOUNT_AVATAR_PATH, member_token).await;
    assert_told_soon(&mut owner, &Value::Null, "removed by the person").await;

    let avatar_id = member_sets_photo(&live, 3).await;
    assert_told_soon(&mut owner, &avatar_id, "a photo again").await;
    let (_later_tab, joined) = live.join(owner_token, 1).await;
    let told = photo_id_in(&joined["people"], "user_id", MEMBER_USER_ID);
    assert_eq!(told, avatar_id, "who comes later");
    let path = format!("{USERS_PATH}/{MEMBER_USER_ID}/avatar");
    removes_photo(&live, &path, owner_token).await;
    assert_told_soon(&mut owner, &Value::Null, "removed by an admin").await;
}
