//! Who can be mentioned in a discussion, by whom, and what is stored of it (DS-09.2, DS-09.3), over
//! the real router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is
//! set). No assertion message prints a text, a name or an id.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use serde_json::{Value, json};

use common::discussion_steps::{
    add_message, change_message, delete_message, discussion_count, discussions_path, grant_member,
    has_answered, has_started, is_stored_anywhere, mention_of, numbered_id, owner_user_id,
    read_discussions, start_discussing, start_thread,
};
use common::sharing_server::{Answer, LIBRARY_ID, MEMBER_EMAIL, OWNER_NAME, SharingServer};
use common::team_server::{MEMBER_USER_ID, TeamServer};
use common::valid_password;

const MEMBER_NAME: &str = "Grace Hopper";
const COLLEAGUE_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";
const GUEST_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000004";
const GROUP_PERSON_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000005";
const OUTSIDER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000006";
const SUSPENDED_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000007";

/// An account id nobody has.
const MISSING_USER_ID: &str = "0193b8a0-0000-7000-8000-0000000000ff";

async fn ask_for_people(server: &SharingServer, session_token: &str) -> Answer {
    let path = format!("{}/people", discussions_path(LIBRARY_ID));
    server
        .send(Method::GET, &path, None, Some(session_token))
        .await
}

/// The ids of those whom the person of this session may mention, in the order of the answer.
async fn mentionable_ids(server: &SharingServer, session_token: &str) -> Vec<String> {
    let answer = ask_for_people(server, session_token).await;
    assert_eq!(answer.status, StatusCode::OK);
    let people = answer.json();
    people
        .as_array()
        .expect("a list")
        .iter()
        .map(|person| person["id"].as_str().expect("an id").to_owned())
        .collect()
}

/// The library in a team: its owner, a colleague with a grant, somebody with a level by a group, a
/// guest, a suspended colleague with a grant, and a member without any level.
async fn start_team(test_name: &str) -> TeamServer {
    let team_server = TeamServer::start(&format!("mentions-{test_name}")).await;
    team_server.move_library_into_team().await;
    for (user_id, email, name) in [
        (COLLEAGUE_USER_ID, "colleague@example.com", "bea"),
        (GROUP_PERSON_USER_ID, "group@example.com", "Cleo"),
        (OUTSIDER_USER_ID, "outsider@example.com", "Dan"),
        (SUSPENDED_USER_ID, "suspended@example.com", "Eva"),
    ] {
        team_server.add_person(user_id, email, "member").await;
        rename(&team_server, user_id, name).await;
    }
    team_server
        .add_guest(GUEST_USER_ID, "guest@example.com", "view")
        .await;
    rename(&team_server, GUEST_USER_ID, "Finn").await;
    for user_id in [COLLEAGUE_USER_ID, SUSPENDED_USER_ID] {
        let granted = team_server
            .owner_grants(&format!("users/{user_id}"), "view")
            .await;
        assert_eq!(granted.status, StatusCode::OK);
    }
    team_server
        .change(
            "UPDATE users SET suspended_at = '2026-12-13T09:30:00Z' WHERE id = ?",
            &[SUSPENDED_USER_ID],
        )
        .await;
    let group_id = team_server.create_group("Reviewers", None).await;
    team_server
        .join_group(&group_id, GROUP_PERSON_USER_ID)
        .await;
    let granted = team_server
        .owner_grants(&format!("groups/{group_id}"), "view")
        .await;
    assert_eq!(granted.status, StatusCode::OK);
    team_server
}

async fn rename(team_server: &TeamServer, user_id: &str, name: &str) {
    team_server
        .change("UPDATE users SET name = ? WHERE id = ?", &[name, user_id])
        .await;
}

fn assert_not_allowed(answer: &Answer, case: &str) {
    assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{case}");
    assert_eq!(answer.error_code(), "mention_not_allowed", "{case}");
}

/// The messages of a thread of the library as this person reads them.
async fn messages_of(server: &SharingServer, session_token: &str, thread_id: &str) -> Vec<Value> {
    let thread = read_discussions(server, session_token, &format!("/{thread_id}")).await;
    thread["messages"].as_array().expect("a list").clone()
}

// AC: DS-09.2
#[tokio::test]
async fn ds_09_2_a_person_of_the_team_is_offered_everybody_who_can_open_the_diagram() {
    let team_server = start_team("people-of-team").await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.grant_to_member(LIBRARY_ID, "comment").await;
    let server = &team_server.server;

    // By name, whatever its case, with nothing but the id, the name and the photo's id.
    let answer = ask_for_people(server, &server.member_token).await;
    assert_eq!(answer.status, StatusCode::OK);
    let expected = json!([
        { "id": team_server.owner_user_id, "name": OWNER_NAME, "avatar_id": null },
        { "id": COLLEAGUE_USER_ID, "name": "bea", "avatar_id": null },
        { "id": GROUP_PERSON_USER_ID, "name": "Cleo", "avatar_id": null },
        { "id": GUEST_USER_ID, "name": "Finn", "avatar_id": null },
    ]);
    assert!(answer.json() == expected, "what the member is offered");
    assert_eq!(
        mentionable_ids(server, &server.owner_token).await,
        [
            COLLEAGUE_USER_ID,
            GROUP_PERSON_USER_ID,
            GUEST_USER_ID,
            MEMBER_USER_ID
        ]
    );

    // A grant to Everyone reaches the whole team, and the guest is there already.
    let everyone_id = team_server.everyone_group_id().await;
    let granted = team_server
        .owner_grants(&format!("groups/{everyone_id}"), "view")
        .await;
    assert_eq!(granted.status, StatusCode::OK);
    let offered_ids = mentionable_ids(server, &server.member_token).await;
    assert_eq!(offered_ids.len(), 5);
    assert!(offered_ids.contains(&OUTSIDER_USER_ID.to_owned()));
}

// AC: DS-09.2
#[tokio::test]
async fn ds_09_2_a_guest_is_offered_only_who_has_written_and_can_open_the_diagram() {
    let team_server = start_team("people-of-guest").await;
    team_server.grant_to_member(LIBRARY_ID, "comment").await;
    let server = &team_server.server;
    assert!(
        mentionable_ids(server, &server.member_token)
            .await
            .is_empty()
    );

    let thread_id = numbered_id(0x10);
    has_started(
        server,
        &server.member_token,
        &thread_id,
        &numbered_id(0x11),
        "Mine",
    )
    .await;
    assert!(
        mentionable_ids(server, &server.member_token)
            .await
            .is_empty()
    );
    for (number, user_id) in [(0x12, COLLEAGUE_USER_ID), (0x13, GROUP_PERSON_USER_ID)] {
        let message_id = numbered_id(number);
        has_answered(
            server,
            &server.owner_token,
            &thread_id,
            &message_id,
            "Theirs",
        )
        .await;
        team_server
            .change(
                "UPDATE discussion_messages SET author_user_id = ? WHERE id = ?",
                &[user_id, &message_id],
            )
            .await;
    }
    assert_eq!(
        mentionable_ids(server, &server.member_token).await,
        [COLLEAGUE_USER_ID, GROUP_PERSON_USER_ID]
    );

    // Whoever lost their level is offered to nobody, also when they have written.
    let taken = team_server
        .owner_sends(
            Method::DELETE,
            &common::team_server::grant_path(&format!("users/{COLLEAGUE_USER_ID}")),
            None,
        )
        .await;
    assert_eq!(taken.status, StatusCode::NO_CONTENT);
    assert_eq!(
        mentionable_ids(server, &server.member_token).await,
        [GROUP_PERSON_USER_ID]
    );
}

// AC: DS-09.2
#[tokio::test]
async fn ds_09_2_on_a_personal_diagram_the_owner_is_offered_everybody_and_view_is_too_low() {
    let server = SharingServer::start("mentions-personal").await;
    assert!(
        mentionable_ids(&server, &server.owner_token)
            .await
            .is_empty()
    );
    let without_level = ask_for_people(&server, &server.member_token).await;
    assert_eq!(without_level.status, StatusCode::NOT_FOUND);

    grant_member(&server, LIBRARY_ID, AccessLevel::View).await;
    assert_eq!(
        mentionable_ids(&server, &server.owner_token).await,
        [MEMBER_USER_ID]
    );
    let with_view = ask_for_people(&server, &server.member_token).await;
    assert_eq!(with_view.status, StatusCode::FORBIDDEN);
    assert_eq!(with_view.error_code(), "forbidden");
}

// AC: DS-09.3
#[tokio::test]
async fn ds_09_3_whoever_is_not_offered_is_refused_with_one_body_and_nothing_is_stored() {
    let team_server = start_team("refused").await;
    team_server.grant_to_member(LIBRARY_ID, "comment").await;
    let server = &team_server.server;
    let member_token = &server.member_token;
    let (thread_id, first_id) = (numbered_id(0x10), numbered_id(0x11));
    has_started(server, member_token, &thread_id, &first_id, "First").await;
    has_answered(
        server,
        &server.owner_token,
        &thread_id,
        &numbered_id(0x12),
        "Second",
    )
    .await;
    let contents_before = server.database.contents().await;

    let mut refusals = Vec::new();
    for (case, user_id) in [
        ("a member the guest is not offered", COLLEAGUE_USER_ID),
        ("a person without access", OUTSIDER_USER_ID),
        ("an id that does not exist", MISSING_USER_ID),
        ("a suspended person", SUSPENDED_USER_ID),
        ("the person themself", MEMBER_USER_ID),
    ] {
        // Beside somebody who may be mentioned.
        let text = format!(
            "{} {}",
            mention_of(&team_server.owner_user_id),
            mention_of(user_id)
        );
        let (new_thread_id, new_id) = (numbered_id(0x20), numbered_id(0x21));
        let whole_diagram = json!({ "kind": "diagram" });
        for answer in [
            start_thread(
                server,
                member_token,
                &new_thread_id,
                &new_id,
                &whole_diagram,
                &text,
            )
            .await,
            add_message(server, member_token, &thread_id, &new_id, &text).await,
            change_message(server, member_token, &thread_id, &first_id, &text).await,
        ] {
            assert_not_allowed(&answer, case);
            refusals.push((case, answer));
        }
    }
    for (case, refusal) in &refusals {
        assert!(*refusal == refusals[0].1, "{case}: another answer");
    }
    assert!(server.database.contents().await == contents_before);

    // The team's owner may mention the colleague, and still neither of the others.
    for (number, user_id, expected_status) in [
        (0x30, COLLEAGUE_USER_ID, StatusCode::CREATED),
        (0x31, OUTSIDER_USER_ID, StatusCode::UNPROCESSABLE_ENTITY),
        (0x32, MISSING_USER_ID, StatusCode::UNPROCESSABLE_ENTITY),
    ] {
        let answer = add_message(
            server,
            &server.owner_token,
            &thread_id,
            &numbered_id(number),
            &mention_of(user_id),
        )
        .await;
        assert_eq!(answer.status, expected_status);
    }
}

// AC: DS-09.3
#[tokio::test]
async fn ds_09_3_a_message_answers_whom_it_mentions_with_the_names_they_have_now() {
    let server = start_discussing("mentions-answered", AccessLevel::Comment).await;
    let owner_id = owner_user_id(&server).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let (thread_id, first_id, answer_id) =
        (numbered_id(0x10), numbered_id(0x11), numbered_id(0x12));
    let text = format!("Look, {0}. {0}!", mention_of(MEMBER_USER_ID));
    let whole_diagram = json!({ "kind": "diagram" });
    let started = start_thread(
        &server,
        owner_token,
        &thread_id,
        &first_id,
        &whole_diagram,
        &text,
    )
    .await;
    assert_eq!(started.status, StatusCode::CREATED);
    let member = json!([{ "id": MEMBER_USER_ID, "name": MEMBER_NAME, "avatar_id": null }]);
    let owner = json!([{ "id": owner_id, "name": OWNER_NAME, "avatar_id": null }]);
    let first_message = started.json()["messages"][0].clone();
    assert!(first_message["text"] == json!(text), "the text as typed");
    assert!(first_message["mentions"] == member, "once");
    let answered = add_message(
        &server,
        member_token,
        &thread_id,
        &answer_id,
        &mention_of(&owner_id),
    )
    .await;
    assert!(answered.json()["mentions"] == owner, "the answer");

    server
        .database
        .execute(
            "UPDATE users SET name = 'Grace B. Hopper' WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    let renamed = json!([{ "id": MEMBER_USER_ID, "name": "Grace B. Hopper", "avatar_id": null }]);
    let messages = messages_of(&server, owner_token, &thread_id).await;
    assert!(messages[0]["mentions"] == renamed, "after a rename");
    assert!(messages[1]["mentions"] == owner, "each has its own");
    let list = read_discussions(&server, owner_token, "").await;
    assert!(list["threads"][0]["first_message_mentions"] == renamed);

    // Without its text a first message mentions nobody.
    let deleted = delete_message(&server, owner_token, &thread_id, &first_id).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let messages = messages_of(&server, owner_token, &thread_id).await;
    assert_eq!(messages[0]["mentions"], json!([]));
    let list = read_discussions(&server, owner_token, "").await;
    assert_eq!(list["threads"][0]["first_message_mentions"], json!([]));
}

// AC: DS-09.3
#[tokio::test]
async fn ds_09_3_the_list_cuts_no_mention_in_two_and_names_only_who_is_in_the_beginning() {
    let server = start_discussing("mentions-list", AccessLevel::Comment).await;
    let owner_token = &server.owner_token;
    let mention = mention_of(MEMBER_USER_ID);
    let whole = format!("{}{mention} and more", "a".repeat(300 - mention.len()));
    let cut = format!("{}{mention} and more", "b".repeat(290));
    for (number, text) in [(0x10, &whole), (0x20, &cut)] {
        let (thread_id, message_id) = (numbered_id(number), numbered_id(number + 1));
        has_started(&server, owner_token, &thread_id, &message_id, text).await;
    }
    let list = read_discussions(&server, owner_token, "").await;
    let (newest, oldest) = (&list["threads"][0], &list["threads"][1]);
    assert!(newest["first_message_beginning"] == "b".repeat(290));
    assert_eq!(newest["first_message_mentions"], json!([]));
    assert!(oldest["first_message_beginning"] == whole[..300]);
    let member = json!([{ "id": MEMBER_USER_ID, "name": MEMBER_NAME, "avatar_id": null }]);
    assert!(oldest["first_message_mentions"] == member);
}

// AC: DS-09.3
#[tokio::test]
async fn ds_09_3_a_changed_message_is_judged_only_for_whom_it_newly_mentions() {
    let team_server = start_team("changed").await;
    let server = &team_server.server;
    let owner_token = &server.owner_token;
    let (thread_id, message_id) = (numbered_id(0x10), numbered_id(0x11));
    let colleague = mention_of(COLLEAGUE_USER_ID);
    has_started(server, owner_token, &thread_id, &message_id, &colleague).await;
    let taken = team_server
        .owner_sends(
            Method::DELETE,
            &common::team_server::grant_path(&format!("users/{COLLEAGUE_USER_ID}")),
            None,
        )
        .await;
    assert_eq!(taken.status, StatusCode::NO_CONTENT);

    // The colleague cannot open the diagram any more, and the message can still be changed.
    let text = format!("{colleague} and {}", mention_of(GUEST_USER_ID));
    let changed = change_message(server, owner_token, &thread_id, &message_id, &text).await;
    assert_eq!(changed.status, StatusCode::OK);
    let mentioned_ids: Vec<_> = changed.json()["mentions"]
        .as_array()
        .expect("a list")
        .iter()
        .map(|person| person["id"].clone())
        .collect();
    assert_eq!(mentioned_ids, [COLLEAGUE_USER_ID, GUEST_USER_ID]);

    // Taken out, they are newly mentioned by the next text that has them.
    let without = change_message(server, owner_token, &thread_id, &message_id, "Nobody").await;
    assert_eq!(without.json()["mentions"], json!([]));
    let count_before = discussion_count(server).await;
    let again = change_message(server, owner_token, &thread_id, &message_id, &colleague).await;
    assert_not_allowed(&again, "mentioned again");
    assert_eq!(discussion_count(server).await, count_before);
    let messages = messages_of(server, owner_token, &thread_id).await;
    assert_eq!(messages[0]["text"], "Nobody");
}

// AC: DS-09.3
#[tokio::test]
async fn ds_09_3_a_message_sent_again_answers_also_when_the_person_lost_their_access() {
    let team_server = start_team("sent-again").await;
    let server = &team_server.server;
    let owner_token = &server.owner_token;
    let (thread_id, answer_id) = (numbered_id(0x10), numbered_id(0x12));
    has_started(server, owner_token, &thread_id, &numbered_id(0x11), "First").await;
    let text = mention_of(GUEST_USER_ID);
    let answered = add_message(server, owner_token, &thread_id, &answer_id, &text).await;
    assert_eq!(answered.status, StatusCode::CREATED);
    team_server
        .change(
            "DELETE FROM diagram_user_grants WHERE user_id = ?",
            &[GUEST_USER_ID],
        )
        .await;
    let contents_before = server.database.contents().await;
    let sent_again = add_message(server, owner_token, &thread_id, &answer_id, &text).await;
    assert!(sent_again == answered, "the same answer");
    assert!(server.database.contents().await == contents_before);
}

// AC: DS-09.3
#[tokio::test]
async fn ds_09_3_a_deleted_account_leaves_its_id_in_no_text() {
    let server = start_discussing("mentions-deleted", AccessLevel::Comment).await;
    let owner_token = &server.owner_token;
    let thread_id = numbered_id(0x10);
    let text = format!("Look, {}!", mention_of(MEMBER_USER_ID));
    has_started(&server, owner_token, &thread_id, &numbered_id(0x11), &text).await;
    let count_before = discussion_count(&server).await;

    let body = json!({ "confirmation": MEMBER_EMAIL, "password": valid_password() }).to_string();
    let deleted = server
        .send(
            Method::DELETE,
            "/api/account",
            Some(&body),
            Some(&server.member_token),
        )
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);

    let messages = messages_of(&server, owner_token, &thread_id).await;
    assert_eq!(messages[0]["text"], "Look, @{deleted}!");
    assert_eq!(messages[0]["edited_at"], Value::Null);
    assert_eq!(messages[0]["mentions"], json!([]));
    assert_eq!(discussion_count(&server).await, count_before);
    assert!(!is_stored_anywhere(&server.database, &mention_of(MEMBER_USER_ID)).await);
}
