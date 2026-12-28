//! Who may change and delete what in discussions, and every route of them with every level (DS-01.6,
//! DS-06.1 to DS-06.4), over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a text, a name or an id.

mod common;

use std::time::Duration;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::{AccessLevel, LEVEL_TOO_LOW_MESSAGE};
use dbtablesketch_server::features::access::route_rules::{ROUTE_RULES, RightsRow, RouteRule};
use dbtablesketch_server::features::diagrams::service::DIAGRAM_NOT_FOUND_MESSAGE;
use dbtablesketch_server::features::discussions::message_text::MESSAGE_TEXT_MAX_CHARACTERS;
use dbtablesketch_server::features::discussions::service::{
    MESSAGE_NOT_FOUND_MESSAGE, NOT_THE_AUTHOR_MESSAGE, THREAD_NOT_FOUND_MESSAGE,
};
use serde_json::{Value, json};
use time::format_description::well_known::Rfc3339;

use common::diagram_requests::{MISSING_DIAGRAM_ID, RouteServer, example_request};
use common::discussion_steps::{
    add_message, change_message, delete_message, delete_thread, discussion_count, has_answered,
    has_started, is_stored_anywhere, message_path, numbered_id, read_discussions, start_discussing,
};
use common::fixed_now;
use common::sharing_server::{Answer, LIBRARY_ID};

fn discussion_rules() -> Vec<&'static RouteRule> {
    let rules: Vec<_> = ROUTE_RULES
        .iter()
        .filter(|rule| rule.path.starts_with("/discussions"))
        .collect();
    assert!(!rules.is_empty());
    rules
}

fn case_name(rule: &RouteRule, who: &str) -> String {
    format!("{} {} ({:?}), {who}", rule.method, rule.path, rule.row)
}

fn error_body(code: &str, message: &str) -> Value {
    json!({ "error": { "code": code, "message": message } })
}

fn assert_error(answer: &Answer, status: StatusCode, code: &str, message: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.json(), error_body(code, message), "{case}");
}

// AC: DS-06.1
#[tokio::test]
async fn ds_06_1_without_a_session_or_a_level_no_discussion_route_tells_anything() {
    let route_server = RouteServer::start_private("discussions-none").await;
    let database = &route_server.server.database;
    let contents_before = database.contents().await;
    for rule in discussion_rules() {
        let case = case_name(rule, "no level");
        let answer = route_server.member_sends(rule, LIBRARY_ID).await;
        assert_error(
            &answer,
            StatusCode::NOT_FOUND,
            "not_found",
            DIAGRAM_NOT_FOUND_MESSAGE,
            &case,
        );
        // Status, headers and every byte of the body.
        let missing_answer = route_server.member_sends(rule, MISSING_DIAGRAM_ID).await;
        assert!(answer == missing_answer, "{case}: an unknown diagram");

        let signed_out = route_server.send(rule, LIBRARY_ID, "no-session").await;
        let case = case_name(rule, "no session");
        assert_eq!(signed_out.status, StatusCode::UNAUTHORIZED, "{case}");
        assert_eq!(signed_out.error_code(), "unauthenticated", "{case}");
    }
    assert!(database.contents().await == contents_before);
}

// AC: DS-06.1
#[tokio::test]
async fn ds_06_1_with_view_a_person_reads_and_marks_and_writes_nothing() {
    let route_server = RouteServer::start_private("discussions-view").await;
    route_server.grant(AccessLevel::View).await;
    let database = &route_server.server.database;
    let (reading_rules, writing_rules): (Vec<_>, Vec<_>) = discussion_rules()
        .into_iter()
        .partition(|rule| rule.row == RightsRow::Open);
    // The first look and the marks are stored, and they are the reader's own.
    for rule in reading_rules {
        let answer = route_server.member_sends(rule, LIBRARY_ID).await;
        let expected_status = example_request(rule, LIBRARY_ID).allowed_status;
        assert_eq!(
            answer.status,
            expected_status,
            "{}",
            case_name(rule, "view")
        );
    }
    let contents_before = database.contents().await;
    for rule in writing_rules {
        let case = case_name(rule, "view");
        let answer = route_server.member_sends(rule, LIBRARY_ID).await;
        assert_error(
            &answer,
            StatusCode::FORBIDDEN,
            "forbidden",
            LEVEL_TOO_LOW_MESSAGE,
            &case,
        );
    }
    assert!(database.contents().await == contents_before);
}

// AC: DS-06.2
#[tokio::test]
async fn ds_06_2_with_comment_a_member_and_a_guest_take_part_and_change_no_document() {
    for is_member in [true, false] {
        let who = if is_member { "a member" } else { "a guest" };
        // One server for all: the table deletes one's own message, then one's own thread, after
        // everything else of a discussion.
        let route_server = RouteServer::start_private("discussions-comment").await;
        if is_member {
            route_server.join_team().await;
        }
        route_server.grant(AccessLevel::Comment).await;
        let database = &route_server.server.database;
        for rule in discussion_rules() {
            if rule.row.needed_level() > AccessLevel::Comment {
                continue;
            }
            let answer = route_server.member_sends(rule, LIBRARY_ID).await;
            let expected_status = example_request(rule, LIBRARY_ID).allowed_status;
            assert_eq!(answer.status, expected_status, "{}", case_name(rule, who));
        }
        let contents_before = database.contents().await;
        // Whatever changes the document, and what somebody else wrote.
        for rule in ROUTE_RULES {
            if rule.row != RightsRow::Change {
                continue;
            }
            let answer = route_server.member_sends(rule, LIBRARY_ID).await;
            assert_eq!(
                answer.status,
                StatusCode::FORBIDDEN,
                "{}",
                case_name(rule, who)
            );
        }
        assert!(database.contents().await == contents_before, "{who}");
    }
}

// AC: DS-01.6
#[tokio::test]
async fn ds_01_6_a_changed_message_tells_when_and_its_earlier_text_is_in_no_table() {
    let server = start_discussing("changed", AccessLevel::Comment).await;
    let member_token = &server.member_token;
    let (thread_id, message_id) = (numbered_id(1), numbered_id(2));
    has_started(
        &server,
        member_token,
        &thread_id,
        &message_id,
        "Typed first",
    )
    .await;
    let thread_path = format!("/{thread_id}");
    let mut expected_message =
        read_discussions(&server, member_token, &thread_path).await["messages"][0].clone();
    assert_eq!(expected_message["edited_at"], Value::Null);
    let count_before = discussion_count(&server).await;

    let changed_at = fixed_now() + time::Duration::minutes(5);
    server.clock.set(changed_at);
    let new_text = "Typed second, \u{1f469}\u{200d}\u{1f4bb}";
    let changed = change_message(&server, member_token, &thread_id, &message_id, new_text).await;
    assert_eq!(changed.status, StatusCode::OK);
    expected_message["text"] = json!(new_text);
    expected_message["edited_at"] = json!(changed_at.format(&Rfc3339).expect("a time"));
    assert!(changed.json() == expected_message, "the answer");
    for session_token in [member_token, &server.owner_token] {
        let thread = read_discussions(&server, session_token, &thread_path).await;
        assert!(
            thread["messages"] == json!([expected_message]),
            "the thread"
        );
    }
    assert!(!is_stored_anywhere(&server.database, "Typed first").await);
    assert_eq!(discussion_count(&server).await, count_before + 1);

    // The same text again, later.
    server.clock.set(changed_at + time::Duration::minutes(5));
    let contents_before = server.database.contents().await;
    let same = change_message(&server, member_token, &thread_id, &message_id, new_text).await;
    assert!(same == changed, "the same answer");
    assert!(server.database.contents().await == contents_before);
}

// AC: DS-01.6, DS-10.4
#[tokio::test]
async fn ds_01_6_a_refused_text_and_a_missing_message_change_nothing() {
    let server = start_discussing("change-refused", AccessLevel::Edit).await;
    let member_token = &server.member_token;
    let (thread_id, message_id) = (numbered_id(1), numbered_id(2));
    let (other_thread_id, other_message_id) = (numbered_id(3), numbered_id(4));
    for (thread_id, message_id) in [
        (&thread_id, &message_id),
        (&other_thread_id, &other_message_id),
    ] {
        has_started(&server, member_token, thread_id, message_id, "Hello").await;
    }
    let contents_before = server.database.contents().await;
    let too_long_text = "\u{1f600}".repeat(MESSAGE_TEXT_MAX_CHARACTERS + 1);
    for (text, code) in [
        (" \n", "text_required"),
        (&too_long_text, "text_too_long"),
        ("before\0after", "text_invalid"),
    ] {
        let answer = change_message(&server, member_token, &thread_id, &message_id, text).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{code}");
        assert_eq!(answer.json()["error"]["fields"]["text"]["code"], code);
    }
    let far_too_long_text = "a".repeat(200_000);
    let answer = change_message(
        &server,
        member_token,
        &thread_id,
        &message_id,
        &far_too_long_text,
    )
    .await;
    assert_eq!(answer.status, StatusCode::PAYLOAD_TOO_LARGE);
    let path = message_path(&thread_id, &message_id);
    let answer = server
        .send(Method::PUT, &path, Some("not JSON"), Some(member_token))
        .await;
    assert_eq!(answer.status, StatusCode::BAD_REQUEST);

    let unknown_id = numbered_id(9);
    for (thread_id, message_id, message, case) in [
        (
            unknown_id.as_str(),
            message_id.as_str(),
            THREAD_NOT_FOUND_MESSAGE,
            "an unknown thread",
        ),
        ("%00", &message_id, THREAD_NOT_FOUND_MESSAGE, "no thread id"),
        (
            &thread_id,
            &unknown_id,
            MESSAGE_NOT_FOUND_MESSAGE,
            "an unknown message",
        ),
        (
            &thread_id,
            "%00",
            MESSAGE_NOT_FOUND_MESSAGE,
            "no message id",
        ),
        (
            &thread_id,
            &other_message_id,
            MESSAGE_NOT_FOUND_MESSAGE,
            "a message of another thread",
        ),
    ] {
        let changed = change_message(&server, member_token, thread_id, message_id, "New").await;
        let deleted = delete_message(&server, member_token, thread_id, message_id).await;
        for answer in [changed, deleted] {
            assert_error(&answer, StatusCode::NOT_FOUND, "not_found", message, case);
        }
    }
    for thread_id in [unknown_id.as_str(), "%00"] {
        let answer = delete_thread(&server, member_token, thread_id).await;
        assert_error(
            &answer,
            StatusCode::NOT_FOUND,
            "not_found",
            THREAD_NOT_FOUND_MESSAGE,
            "deleting a thread",
        );
    }
    assert!(server.database.contents().await == contents_before);
}

// AC: DS-06.3
#[tokio::test]
async fn ds_06_3_nobody_changes_what_another_person_wrote_and_edit_deletes_it() {
    for level in [AccessLevel::Comment, AccessLevel::Edit, AccessLevel::Admin] {
        let case = level.as_str();
        let server = start_discussing("others-message", level).await;
        let (owner_token, member_token) = (&server.owner_token, &server.member_token);
        let (thread_id, first_id, answer_id) = (numbered_id(1), numbered_id(2), numbered_id(3));
        has_started(&server, owner_token, &thread_id, &first_id, "First").await;
        has_answered(&server, owner_token, &thread_id, &answer_id, "Second").await;
        let contents_before = server.database.contents().await;

        for message_id in [&first_id, &answer_id] {
            let changed =
                change_message(&server, member_token, &thread_id, message_id, "Mine").await;
            assert_error(
                &changed,
                StatusCode::FORBIDDEN,
                "forbidden",
                NOT_THE_AUTHOR_MESSAGE,
                case,
            );
        }
        assert!(
            server.database.contents().await == contents_before,
            "{case}"
        );

        let deleted = delete_message(&server, member_token, &thread_id, &answer_id).await;
        if level == AccessLevel::Comment {
            assert_error(
                &deleted,
                StatusCode::FORBIDDEN,
                "forbidden",
                LEVEL_TOO_LOW_MESSAGE,
                case,
            );
            assert!(
                server.database.contents().await == contents_before,
                "{case}"
            );
        } else {
            assert_eq!(deleted.status, StatusCode::NO_CONTENT, "{case}");
            assert!(
                !is_stored_anywhere(&server.database, "Second").await,
                "{case}"
            );
        }
    }
}

// AC: DS-06.4
#[tokio::test]
async fn ds_06_4_a_starter_deletes_a_thread_only_while_nobody_else_has_written_in_it() {
    let server = start_discussing("own-thread", AccessLevel::Comment).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let (thread_id, answer_id) = (numbered_id(1), numbered_id(3));
    has_started(&server, member_token, &thread_id, &numbered_id(2), "First").await;
    has_answered(&server, member_token, &thread_id, &numbered_id(4), "Mine").await;
    has_answered(&server, owner_token, &thread_id, &answer_id, "Theirs").await;
    let owners_thread_id = numbered_id(5);
    has_started(
        &server,
        owner_token,
        &owners_thread_id,
        &numbered_id(6),
        "Mine",
    )
    .await;
    let contents_before = server.database.contents().await;
    for (thread_id, case) in [
        (&thread_id, "with an answer of somebody else"),
        (&owners_thread_id, "of somebody else"),
    ] {
        let answer = delete_thread(&server, member_token, thread_id).await;
        assert_error(
            &answer,
            StatusCode::FORBIDDEN,
            "forbidden",
            LEVEL_TOO_LOW_MESSAGE,
            case,
        );
    }
    assert!(server.database.contents().await == contents_before);

    // Without the other person's answer every message is the starter's again.
    let deleted = delete_message(&server, owner_token, &thread_id, &answer_id).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let count_before = discussion_count(&server).await;
    let deleted = delete_thread(&server, member_token, &thread_id).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert!(!is_stored_anywhere(&server.database, &thread_id).await);
    assert_eq!(discussion_count(&server).await, count_before + 1);
    let again = delete_thread(&server, member_token, &thread_id).await;
    assert_eq!(again.status, StatusCode::NOT_FOUND);
}

// AC: DS-06.4
#[tokio::test]
async fn ds_06_4_with_edit_or_admin_anybodys_thread_goes() {
    for level in [AccessLevel::Edit, AccessLevel::Admin] {
        let server = start_discussing("others-thread", level).await;
        let (owner_token, member_token) = (&server.owner_token, &server.member_token);
        let thread_id = numbered_id(1);
        has_started(&server, owner_token, &thread_id, &numbered_id(2), "First").await;
        has_answered(&server, member_token, &thread_id, &numbered_id(3), "Second").await;
        let deleted = delete_thread(&server, member_token, &thread_id).await;
        assert_eq!(deleted.status, StatusCode::NO_CONTENT, "{}", level.as_str());
        assert!(!is_stored_anywhere(&server.database, &thread_id).await);
    }
}

// AC: DS-06.4
#[tokio::test]
async fn ds_06_4_an_answer_at_the_same_moment_is_never_deleted_by_the_starter() {
    for is_answer_first in [true, false] {
        let case = format!("answer first: {is_answer_first}");
        let server = start_discussing("delete-race", AccessLevel::Comment).await;
        let (thread_id, answer_id) = (numbered_id(1), numbered_id(3));
        let member_token = &server.member_token;
        has_started(&server, member_token, &thread_id, &numbered_id(2), "First").await;
        // Another transaction holds the library, so both have started before either can go on. The one
        // that is first starts a moment earlier.
        let holding = server
            .database
            .execute_uncommitted(
                "UPDATE diagrams SET name = name WHERE id = ?",
                &[LIBRARY_ID],
            )
            .await;
        let head_start = Duration::from_millis(100);
        let (answer_delay, delete_delay) = if is_answer_first {
            (Duration::ZERO, head_start)
        } else {
            (head_start, Duration::ZERO)
        };
        let answering = async {
            tokio::time::sleep(answer_delay).await;
            add_message(&server, &server.owner_token, &thread_id, &answer_id, "Wait").await
        };
        let deleting = async {
            tokio::time::sleep(delete_delay).await;
            delete_thread(&server, member_token, &thread_id).await
        };
        let let_go_later = async {
            tokio::time::sleep(Duration::from_millis(400)).await;
            holding.commit().await;
        };
        let (answered, deleted, ()) = tokio::join!(answering, deleting, let_go_later);
        if is_answer_first {
            assert_eq!(answered.status, StatusCode::CREATED, "{case}");
            assert_eq!(deleted.status, StatusCode::FORBIDDEN, "{case}");
            let path = format!("/{thread_id}");
            let thread = read_discussions(&server, member_token, &path).await;
            assert_eq!(thread["messages"].as_array().map(Vec::len), Some(2));
        } else {
            assert_eq!(deleted.status, StatusCode::NO_CONTENT, "{case}");
            assert_eq!(answered.status, StatusCode::NOT_FOUND, "{case}");
            assert!(!is_stored_anywhere(&server.database, &thread_id).await);
        }
    }
}
