//! Starting a discussion and answering in it (DS-01.1 to DS-01.4, DS-04.2, DS-10.4), over the real
//! router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).
//! No assertion message prints a text, a name or an id.

mod common;

use std::collections::BTreeSet;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::diagrams::service::DIAGRAM_NOT_FOUND_MESSAGE;
use dbtablesketch_server::features::discussions::message_text::MESSAGE_TEXT_MAX_CHARACTERS;
use dbtablesketch_server::features::discussions::service::THREAD_NOT_FOUND_MESSAGE;
use futures_util::future::join_all;
use serde_json::{Value, json};
use time::Duration;
use time::format_description::well_known::Rfc3339;

use common::discussion_steps::{
    add_message, change_library, discussions_path, insert_thread, message_body, messages_path,
    numbered_id, start_thread, thread_body,
};
use common::fixed_now;
use common::sharing_server::{Answer, LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_NAME, SharingServer};
use common::team_server::MEMBER_USER_ID;

/// The name of the member, who has comment on the library.
const MEMBER_NAME: &str = "Grace Hopper";

/// A second diagram of the owner.
const OTHER_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000702";

const GROUP_ID: &str = "lending";
const NOTE_ID: &str = "reminder";

/// A server whose member has comment on the owner's library, which has a group and a note, and lacks
/// the table `members`. These three changes are batches after the stored document.
struct DiscussedLibrary {
    server: SharingServer,
    owner_user_id: String,
}

impl DiscussedLibrary {
    async fn start(test_name: &str) -> Self {
        let server = SharingServer::start(&format!("discussions-{test_name}")).await;
        let owner_user_id = server
            .database
            .text("SELECT id FROM users WHERE id <> ?", &[MEMBER_USER_ID])
            .await;
        server
            .database
            .execute(
                "INSERT INTO diagram_user_grants (diagram_id, user_id, level) \
                 VALUES (?, ?, 'comment')",
                &[LIBRARY_ID, MEMBER_USER_ID],
            )
            .await;
        change_library(
            &server,
            &owner_user_id,
            json!([
                { "op": "group.add", "group": { "id": GROUP_ID, "name": "Lending" },
                  "member_ids": ["books"] },
                { "op": "note.add", "note": { "id": NOTE_ID, "content": "Ask about fees" },
                  "position": { "x": 50, "y": 400 } },
                { "op": "table.delete", "id": "members" },
            ]),
        )
        .await;
        Self {
            server,
            owner_user_id,
        }
    }

    async fn member_starts(
        &self,
        thread_id: &str,
        message_id: &str,
        anchor: &Value,
        text: &str,
    ) -> Answer {
        let member_token = &self.server.member_token;
        start_thread(
            &self.server,
            member_token,
            thread_id,
            message_id,
            anchor,
            text,
        )
        .await
    }

    async fn member_answers(&self, thread_id: &str, message_id: &str, text: &str) -> Answer {
        let member_token = &self.server.member_token;
        add_message(&self.server, member_token, thread_id, message_id, text).await
    }

    /// A thread of the member's about the whole diagram.
    async fn with_thread(test_name: &str, thread_id: &str, message_id: &str) -> Self {
        let library = Self::start(test_name).await;
        let started = library
            .member_starts(thread_id, message_id, &whole_diagram(), "First")
            .await;
        assert_eq!(started.status, StatusCode::CREATED);
        library
    }

    /// Everything the diagram's row says about its last change.
    async fn stored_change(&self) -> Vec<Vec<String>> {
        self.server
            .database
            .text_rows(
                "SELECT CAST(revision AS TEXT), updated_at, name FROM diagrams WHERE id = ?",
                &[LIBRARY_ID],
            )
            .await
    }

    async fn discussion_count(&self) -> i64 {
        self.server
            .database
            .count(
                "SELECT discussion_count FROM diagrams WHERE id = ?",
                &[LIBRARY_ID],
            )
            .await
    }

    /// Gives the owner a second diagram, which the member can comment on too.
    async fn add_other_diagram(&self) {
        let created = self
            .server
            .send(
                Method::POST,
                "/api/diagrams",
                Some(&LIBRARY_DOCUMENT.replace(LIBRARY_ID, OTHER_DIAGRAM_ID)),
                Some(&self.server.owner_token),
            )
            .await;
        assert_eq!(created.status, StatusCode::CREATED);
        self.server
            .database
            .execute(
                "INSERT INTO diagram_user_grants (diagram_id, user_id, level) \
                 VALUES (?, ?, 'comment')",
                &[OTHER_DIAGRAM_ID, MEMBER_USER_ID],
            )
            .await;
    }

    /// Resolves the thread as the owner.
    async fn resolve(&self, thread_id: &str) {
        let resolved_count = self
            .server
            .database
            .execute(
                "UPDATE discussion_threads \
                 SET resolved_at = '2026-12-13T09:30:00Z', resolved_by = ? WHERE id = ?",
                &[&self.owner_user_id, thread_id],
            )
            .await;
        assert_eq!(resolved_count, 1);
    }

    async fn is_resolved(&self, thread_id: &str) -> bool {
        self.server
            .database
            .count(
                "SELECT COUNT(*) FROM discussion_threads \
                 WHERE id = ? AND (resolved_at IS NOT NULL OR resolved_by IS NOT NULL)",
                &[thread_id],
            )
            .await
            == 1
    }
}

fn whole_diagram() -> Value {
    json!({ "kind": "diagram" })
}

fn assert_refused(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}

// AC: DS-01.1
#[tokio::test]
async fn ds_01_1_a_thread_starts_on_a_table_a_group_a_note_and_the_whole_diagram() {
    let library = DiscussedLibrary::start("started").await;
    let database = &library.server.database;
    let change_before = library.stored_change().await;
    let now = fixed_now() + Duration::minutes(5);
    library.server.clock.set(now);
    let now = now.format(&Rfc3339).expect("a time is written");
    let anchors = [
        json!({ "kind": "table", "id": "books" }),
        json!({ "kind": "group", "id": GROUP_ID }),
        json!({ "kind": "note", "id": NOTE_ID }),
        whole_diagram(),
    ];
    for (expected_count, anchor) in (1_i64..).zip(&anchors) {
        let number = 0x10 * u64::try_from(expected_count).expect("a small number");
        let (thread_id, message_id) = (numbered_id(number), numbered_id(number + 1));
        let answer = library
            .member_starts(&thread_id, &message_id, anchor, "Why is this here?")
            .await;
        let case = &anchor["kind"];
        assert_eq!(answer.status, StatusCode::CREATED, "{case}");
        let member = json!({ "id": MEMBER_USER_ID, "name": MEMBER_NAME, "avatar_id": null });
        let expected_thread = json!({
            "id": thread_id,
            "anchor": anchor,
            "last_anchor_name": null,
            "pin": null,
            "last_spot": null,
            "status": "open",
            "started_by": member,
            "started_at": now,
            "resolved_by": null,
            "resolved_at": null,
            "messages": [{
                "id": message_id,
                "number": 1,
                "author": member,
                "text": "Why is this here?",
                "created_at": now,
                "edited_at": null,
                "mentions": [],
            }],
        });
        assert!(answer.json() == expected_thread, "{case}: the thread");
        assert_eq!(library.discussion_count().await, expected_count, "{case}");
        let stored_places = database
            .text_rows(
                "SELECT discussion_threads.anchor_kind, \
                 COALESCE(discussion_threads.anchor_id, 'none'), \
                 CAST(discussion_threads.newest_stored_at_count AS TEXT), \
                 CAST(discussion_messages.stored_at_count AS TEXT) FROM discussion_threads \
                 JOIN discussion_messages ON discussion_messages.thread_id = discussion_threads.id \
                 WHERE discussion_threads.id = ? AND discussion_threads.diagram_id = ?",
                &[&thread_id, LIBRARY_ID],
            )
            .await;
        let expected_place = [
            anchor["kind"].as_str().expect("a kind").to_owned(),
            anchor["id"].as_str().unwrap_or("none").to_owned(),
            expected_count.to_string(),
            expected_count.to_string(),
        ];
        assert!(stored_places == [expected_place], "{case}: the stored row");
    }
    assert!(
        library.stored_change().await == change_before,
        "a discussion is no change of the diagram"
    );
}

// AC: DS-01.1
#[tokio::test]
async fn ds_01_1_an_object_the_diagram_lacks_or_of_another_kind_stores_nothing() {
    let library = DiscussedLibrary::start("no-anchor").await;
    let contents_before = library.server.database.contents().await;
    for anchor in [
        json!({ "kind": "table", "id": "nothing" }),
        json!({ "kind": "group", "id": "nothing" }),
        json!({ "kind": "note", "id": "nothing" }),
        // In the stored document, but deleted by a batch after it.
        json!({ "kind": "table", "id": "members" }),
        json!({ "kind": "table", "id": GROUP_ID }),
        json!({ "kind": "table", "id": NOTE_ID }),
        json!({ "kind": "group", "id": "books" }),
        json!({ "kind": "group", "id": NOTE_ID }),
        json!({ "kind": "note", "id": "books" }),
        json!({ "kind": "note", "id": GROUP_ID }),
        // A column is no place for a thread.
        json!({ "kind": "table", "id": "books.id" }),
    ] {
        let answer = library
            .member_starts(&numbered_id(1), &numbered_id(2), &anchor, "Hello")
            .await;
        assert_refused(
            &answer,
            StatusCode::UNPROCESSABLE_ENTITY,
            "anchor_not_found",
            &anchor.to_string(),
        );
    }
    assert!(library.server.database.contents().await == contents_before);
}

// AC: DS-01.1
#[tokio::test]
async fn ds_01_1_a_body_that_is_no_thread_or_has_other_ids_stores_nothing() {
    let library = DiscussedLibrary::start("bodies").await;
    let server = &library.server;
    let contents_before = server.database.contents().await;
    let (thread_id, message_id) = (numbered_id(1), numbered_id(2));
    for body in [
        "not JSON".to_owned(),
        json!({ "message_id": message_id, "anchor": whole_diagram(), "text": "Hello" }).to_string(),
        json!({ "thread_id": thread_id, "message_id": message_id, "text": "Hello" }).to_string(),
        thread_body(
            &thread_id,
            &message_id,
            &json!({ "kind": "column", "id": "books.id" }),
            "Hello",
        ),
        thread_body(
            &thread_id,
            &message_id,
            &json!({ "kind": "table" }),
            "Hello",
        ),
    ] {
        let answer = server
            .send(
                Method::POST,
                &discussions_path(LIBRARY_ID),
                Some(&body),
                Some(&server.member_token),
            )
            .await;
        assert_refused(&answer, StatusCode::BAD_REQUEST, "invalid_json", "a body");
    }
    let upper_case_id = "0193B8A0-0000-7000-8000-0000000000AB";
    let version_four_id = "0193b8a0-0000-4000-8000-0000000000ab";
    for refused_id in ["", "first", "a\0b", upper_case_id, version_four_id] {
        let answer = library
            .member_starts(refused_id, refused_id, &whole_diagram(), "Hello")
            .await;
        assert_refused(
            &answer,
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_fields",
            "both ids",
        );
        let fields = &answer.json()["error"]["fields"];
        assert_eq!(fields["thread_id"]["code"], "id_invalid");
        assert_eq!(fields["message_id"]["code"], "id_invalid");
        assert!(fields.get("text").is_none());
    }
    assert!(server.database.contents().await == contents_before);
}

// AC: DS-01.2
#[tokio::test]
async fn ds_01_2_an_answer_is_stored_once_however_often_it_is_sent() {
    let (thread_id, message_id) = (numbered_id(1), numbered_id(3));
    let library = DiscussedLibrary::with_thread("sent-again", &thread_id, &numbered_id(2)).await;
    let answered = library
        .member_answers(&thread_id, &message_id, "Second")
        .await;
    assert_eq!(answered.status, StatusCode::CREATED);
    let expected_message = json!({
        "id": message_id,
        "number": 2,
        "author": { "id": MEMBER_USER_ID, "name": MEMBER_NAME, "avatar_id": null },
        "text": "Second",
        "created_at": fixed_now().format(&Rfc3339).expect("a time is written"),
        "edited_at": null,
        "mentions": [],
    });
    assert!(answered.json() == expected_message, "the message");
    assert_eq!(library.discussion_count().await, 2);

    let contents_before = library.server.database.contents().await;
    library.server.clock.set(fixed_now() + Duration::minutes(1));
    for _ in 0..2 {
        let sent_again = library
            .member_answers(&thread_id, &message_id, "Second")
            .await;
        assert!(sent_again == answered, "the same answer");
    }
    assert!(library.server.database.contents().await == contents_before);
}

// AC: DS-01.2
#[tokio::test]
async fn ds_01_2_a_thread_sent_again_answers_also_when_its_object_is_gone() {
    let library = DiscussedLibrary::start("thread-again").await;
    let (thread_id, message_id) = (numbered_id(1), numbered_id(2));
    let anchor = json!({ "kind": "table", "id": "books" });
    let started = library
        .member_starts(&thread_id, &message_id, &anchor, "First")
        .await;
    assert_eq!(started.status, StatusCode::CREATED);
    change_library(
        &library.server,
        &library.owner_user_id,
        json!([{ "op": "table.delete", "id": "books" }]),
    )
    .await;
    let contents_before = library.server.database.contents().await;

    let sent_again = library
        .member_starts(&thread_id, &message_id, &anchor, "First")
        .await;
    assert_eq!(sent_again.status, started.status);
    // The same thread, which has the name of its deleted table by now (DS-05.1).
    let mut expected_answer = started.json();
    expected_answer["last_anchor_name"] = json!("books");
    assert!(sent_again.json() == expected_answer, "the same answer");
    let new_one = library
        .member_starts(&numbered_id(3), &numbered_id(4), &anchor, "First")
        .await;
    assert_refused(
        &new_one,
        StatusCode::UNPROCESSABLE_ENTITY,
        "anchor_not_found",
        "a new thread",
    );
    assert!(library.server.database.contents().await == contents_before);
}

// AC: DS-01.2
#[tokio::test]
async fn ds_01_2_an_id_of_another_thread_or_message_is_taken() {
    let (thread_id, first_id, second_id) = (numbered_id(1), numbered_id(2), numbered_id(3));
    let library = DiscussedLibrary::with_thread("taken", &thread_id, &first_id).await;
    let answered = library
        .member_answers(&thread_id, &second_id, "Second")
        .await;
    assert_eq!(answered.status, StatusCode::CREATED);
    let server = &library.server;
    library.add_other_diagram().await;
    let other_thread_id = numbered_id(4);
    insert_thread(
        &server.database,
        &other_thread_id,
        OTHER_DIAGRAM_ID,
        MEMBER_USER_ID,
    )
    .await;
    let contents_before = server.database.contents().await;
    let unused_id = numbered_id(9);
    let (member, owner) = (&server.member_token, &server.owner_token);

    for (session_token, thread_id, message_id, case) in [
        (owner, &thread_id, &first_id, "somebody else's thread"),
        (
            member,
            &thread_id,
            &unused_id,
            "a thread with another message",
        ),
        (member, &unused_id, &first_id, "a message of another thread"),
        (
            member,
            &thread_id,
            &second_id,
            "a message that is not the first",
        ),
        (
            member,
            &other_thread_id,
            &other_thread_id,
            "a thread of another diagram",
        ),
    ] {
        let answer = start_thread(
            server,
            session_token,
            thread_id,
            message_id,
            &whole_diagram(),
            "First",
        )
        .await;
        assert_refused(&answer, StatusCode::CONFLICT, "id_taken", case);
    }
    for (session_token, message_id, case) in [
        (owner, &second_id, "somebody else's message"),
        (member, &other_thread_id, "a message of another diagram"),
    ] {
        let answer = add_message(server, session_token, &thread_id, message_id, "Second").await;
        assert_refused(&answer, StatusCode::CONFLICT, "id_taken", case);
    }
    assert!(server.database.contents().await == contents_before);
}

// AC: DS-01.3
#[tokio::test]
async fn ds_01_3_twenty_answers_at_once_all_stay_in_one_order() {
    const ANSWER_COUNT: u64 = 20;
    let thread_id = numbered_id(1);
    let library = DiscussedLibrary::with_thread("at-once", &thread_id, &numbered_id(2)).await;
    let server = &library.server;
    let answers = join_all((0..ANSWER_COUNT).map(|index| {
        let (session_token, name) = if index % 2 == 0 {
            (&server.owner_token, OWNER_NAME)
        } else {
            (&server.member_token, MEMBER_NAME)
        };
        let thread_id = &thread_id;
        async move {
            let message_id = numbered_id(0x100 + index);
            let text = format!("Answer {index}");
            let answer = add_message(server, session_token, thread_id, &message_id, &text).await;
            (answer, message_id, text, name)
        }
    }))
    .await;

    let mut expected_rows = vec![
        ["1", &numbered_id(2), "First", MEMBER_NAME, "1"]
            .map(str::to_owned)
            .to_vec(),
    ];
    let mut numbers = BTreeSet::new();
    for (answer, message_id, text, name) in answers {
        assert_eq!(answer.status, StatusCode::CREATED);
        let message = answer.json();
        let number = message["number"].as_i64().expect("a number");
        assert!(numbers.insert(number), "the number {number} is given twice");
        assert!(message["author"]["name"] == name, "the author of {number}");
        assert!(message["created_at"].is_string(), "the time of {number}");
        // Each write of this diagram is one message, so its number is the count too.
        expected_rows.push(vec![
            number.to_string(),
            message_id,
            text,
            name.to_owned(),
            number.to_string(),
        ]);
    }
    assert_eq!(numbers, (2..=21).collect::<BTreeSet<i64>>());
    expected_rows.sort_by_key(|row| row[0].parse::<i64>().expect("a number"));
    let stored_rows = server
        .database
        .text_rows(
            "SELECT CAST(discussion_messages.number AS TEXT), discussion_messages.id, \
             discussion_messages.text, users.name, \
             CAST(discussion_messages.stored_at_count AS TEXT) FROM discussion_messages \
             JOIN users ON users.id = discussion_messages.author_user_id \
             WHERE discussion_messages.thread_id = ? ORDER BY discussion_messages.number",
            &[&thread_id],
        )
        .await;
    assert!(stored_rows == expected_rows, "the stored messages");
    assert_eq!(library.discussion_count().await, 21);
}

// AC: DS-01.4
#[tokio::test]
async fn ds_01_4_a_thread_of_another_diagram_is_missing_as_an_unknown_one() {
    let library = DiscussedLibrary::start("other-diagram").await;
    let server = &library.server;
    library.add_other_diagram().await;
    let other_thread_id = numbered_id(1);
    insert_thread(
        &server.database,
        &other_thread_id,
        OTHER_DIAGRAM_ID,
        MEMBER_USER_ID,
    )
    .await;
    let contents_before = server.database.contents().await;
    let expected_body = json!({
        "error": { "code": "not_found", "message": THREAD_NOT_FOUND_MESSAGE }
    });
    for (thread_id, case) in [
        (other_thread_id.as_str(), "of another diagram"),
        (&numbered_id(2), "unknown"),
        ("no-id", "no id"),
        ("%00", "a character no database takes"),
    ] {
        let answer = library
            .member_answers(thread_id, &numbered_id(3), "Hello")
            .await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{case}");
        assert_eq!(answer.json(), expected_body, "{case}");
    }
    assert!(server.database.contents().await == contents_before);
}

// AC: DS-04.2
#[tokio::test]
async fn ds_04_2_an_answer_opens_a_resolved_thread_and_the_same_one_again_does_not() {
    let (thread_id, message_id) = (numbered_id(1), numbered_id(3));
    let library = DiscussedLibrary::with_thread("reopened", &thread_id, &numbered_id(2)).await;
    library.resolve(&thread_id).await;
    assert!(library.is_resolved(&thread_id).await);

    let refused = library.member_answers(&thread_id, &message_id, " ").await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert!(library.is_resolved(&thread_id).await);
    let answered = library
        .member_answers(&thread_id, &message_id, "One more thing")
        .await;
    assert_eq!(answered.status, StatusCode::CREATED);
    assert!(!library.is_resolved(&thread_id).await);
    assert_eq!(library.discussion_count().await, 2);

    library.resolve(&thread_id).await;
    let sent_again = library
        .member_answers(&thread_id, &message_id, "One more thing")
        .await;
    assert!(sent_again == answered, "the same answer");
    assert!(library.is_resolved(&thread_id).await);
}

// AC: DS-10.4
#[tokio::test]
async fn ds_10_4_a_text_that_is_empty_or_too_long_stores_nothing() {
    let thread_id = numbered_id(1);
    let library = DiscussedLibrary::with_thread("refused-texts", &thread_id, &numbered_id(2)).await;
    let contents_before = library.server.database.contents().await;
    let too_long_text = "\u{1f600}".repeat(MESSAGE_TEXT_MAX_CHARACTERS + 1);
    for (text, code) in [
        ("", "text_required"),
        (" \n\t\u{3000}", "text_required"),
        (&too_long_text, "text_too_long"),
        ("before\0after", "text_invalid"),
    ] {
        let answered = library
            .member_answers(&thread_id, &numbered_id(3), text)
            .await;
        let started = library
            .member_starts(&numbered_id(4), &numbered_id(5), &whole_diagram(), text)
            .await;
        for answer in [answered, started] {
            assert_refused(
                &answer,
                StatusCode::UNPROCESSABLE_ENTITY,
                "invalid_fields",
                code,
            );
            let error = answer.json();
            let fields = error["error"]["fields"].as_object().expect("the fields");
            assert_eq!(fields.len(), 1, "{code}");
            assert_eq!(fields["text"]["code"], code);
        }
    }
    let far_too_long_text = "a".repeat(200_000);
    let answer = library
        .member_answers(&thread_id, &numbered_id(3), &far_too_long_text)
        .await;
    assert_refused(
        &answer,
        StatusCode::PAYLOAD_TOO_LARGE,
        "body_too_large",
        "200,000 characters",
    );
    assert!(library.server.database.contents().await == contents_before);
}

// AC: DS-10.4
#[tokio::test]
async fn ds_10_4_a_text_in_any_script_comes_back_as_it_was_sent() {
    let thread_id = numbered_id(1);
    let library = DiscussedLibrary::with_thread("any-script", &thread_id, &numbered_id(2)).await;
    let longest_text = "\u{1f600}".repeat(MESSAGE_TEXT_MAX_CHARACTERS);
    let texts = [
        "  spaces around, two\r\nlines and a \"quote\" \\ '; --  ",
        "\u{986}\u{9ae}\u{9be}\u{9b0} \u{99f}\u{9c7}\u{9ac}\u{9bf}\u{9b2}",
        "\u{202b}\u{645}\u{631}\u{62d}\u{628}\u{627} users.id\u{202c}",
        "\u{1f469}\u{200d}\u{1f4bb} e\u{301} \u{e9} \u{8868}",
        "<b>bold</b> **bold** @[someone]",
        &longest_text,
    ];
    for (number, text) in (0x10..).zip(texts) {
        let message_id = numbered_id(number);
        let answered = library.member_answers(&thread_id, &message_id, text).await;
        assert_eq!(answered.status, StatusCode::CREATED, "text {number}");
        assert!(answered.json()["text"] == text, "text {number} comes back");
        let stored_text = library
            .server
            .database
            .text(
                "SELECT text FROM discussion_messages WHERE id = ?",
                &[&message_id],
            )
            .await;
        assert!(stored_text == text, "text {number} is stored");
    }

    // The longest text there can be, each character written as two escapes.
    let message_id = numbered_id(0x20);
    let escaped_text = "\\ud83d\\ude00".repeat(MESSAGE_TEXT_MAX_CHARACTERS);
    let body = message_body(&message_id, "TEXT").replace("TEXT", &escaped_text);
    let answered = library
        .server
        .send(
            Method::POST,
            &messages_path(LIBRARY_ID, &thread_id),
            Some(&body),
            Some(&library.server.member_token),
        )
        .await;
    assert_eq!(answered.status, StatusCode::CREATED);
    assert!(answered.json()["text"] == longest_text.as_str());
}

// AC: DS-06.1
#[tokio::test]
async fn ds_06_1_starting_and_answering_need_comment() {
    let thread_id = numbered_id(1);
    let library = DiscussedLibrary::with_thread("levels", &thread_id, &numbered_id(2)).await;
    let database = &library.server.database;
    for (sql, status, message) in [
        (
            "UPDATE diagram_user_grants SET level = 'view'",
            StatusCode::FORBIDDEN,
            None,
        ),
        (
            "DELETE FROM diagram_user_grants",
            StatusCode::NOT_FOUND,
            Some(DIAGRAM_NOT_FOUND_MESSAGE),
        ),
    ] {
        database.execute(sql, &[]).await;
        let contents_before = database.contents().await;
        for answer in [
            library
                .member_starts(&numbered_id(3), &numbered_id(4), &whole_diagram(), "Hello")
                .await,
            library
                .member_answers(&thread_id, &numbered_id(4), "Hello")
                .await,
            // Sent again without the level.
            library
                .member_starts(&thread_id, &numbered_id(2), &whole_diagram(), "First")
                .await,
        ] {
            assert_eq!(answer.status, status);
            if let Some(message) = message {
                assert_eq!(answer.json()["error"]["message"], message);
            }
        }
        assert!(database.contents().await == contents_before);
    }
}
