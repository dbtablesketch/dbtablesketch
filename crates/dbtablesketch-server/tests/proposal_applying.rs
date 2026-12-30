//! Applying a proposal (PR-04.1, PR-04.2, VH-07.1, VH-07.2): the version, the batch and the state together or
//! not at all, over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). Two people at the same moment are in `proposal_moment.rs`.

mod common;

use axum::extract::FromRef;
use axum::http::{Method, StatusCode};
use dbtablesketch_core::protocol::TextChange;
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::live::live_diagram::{BatchAnswer, JoinAnswer, LiveEvent};
use dbtablesketch_server::features::live::sent_batch::{SentBatch, SentChange, SentCode};
use dbtablesketch_server::features::live::service::LiveService;
use dbtablesketch_server::features::proposals::proposal_texts::TITLE_MAX_CHARACTERS;
use dbtablesketch_server::features::proposals::routes::MAX_APPLY_BODY_BYTES;
use serde_json::value::RawValue;
use serde_json::{Value, json};
use time::Duration;

use common::discussion_steps::{change_library, grant_member, numbered_id, owner_user_id};
use common::proposal_steps::{
    add_proposal_with_patch, apply_body, declined, digest_on, document_of_review,
    everything_but_sessions, library_proposals_path, read_proposals, review_on, send_apply,
    send_decline, send_reopen, stored_library,
};
use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_NAME, SharingServer, request_for, respaced_library,
};
use common::team_server::MEMBER_USER_ID;
use common::{TestDatabase, TestDatabaseKind, fixed_now, sharing_server};

const TITLE: &str = "Add the ISBN";

/// Adds a column and renames a table.
const PATCH: &str = r#"[
    {"op":"column.add","table_id":"books","column":{"id":"books.isbn","name":"isbn"}},
    {"op":"table.update","id":"members","set":{"name":"readers"}}
]"#;

/// The number of the proposal's id, and of the first batch's.
const PROPOSAL_NUMBER: u64 = 1;
const BATCH_NUMBER: u64 = 0xb1;

/// The library with an open proposal, on which the member has edit.
async fn start(test_name: &str) -> SharingServer {
    let server = SharingServer::start(&format!("applying-{test_name}")).await;
    grant_member(&server, LIBRARY_ID, AccessLevel::Edit).await;
    add_proposal_with_patch(&server, &numbered_id(PROPOSAL_NUMBER), TITLE, PATCH).await;
    server
}

/// The member applies the proposal as the batch with this number, having seen this digest.
async fn member_applies(server: &SharingServer, batch_number: u64, digest: &str) -> Answer {
    send_apply(
        server,
        &server.member_token,
        &numbered_id(PROPOSAL_NUMBER),
        &apply_body(&numbered_id(batch_number), digest),
    )
    .await
}

/// The member applies the proposal as it is on the library now, and it is done. Its version's id.
async fn applied(server: &SharingServer, batch_number: u64, expected_revision: i64) -> String {
    let (_, document) = stored_library(server).await;
    let answer = member_applies(server, batch_number, &digest_on(&document, PATCH)).await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.json());
    assert_eq!(answer.json()["revision"], expected_revision);
    let body = answer.json();
    assert_eq!(body.as_object().expect("the answer's fields").len(), 2);
    let version_id = body["version_id"].as_str();
    version_id.expect("the version's id").to_owned()
}

/// Name, note, revision, author, time and document of every version, the oldest first.
async fn versions(database: &TestDatabase) -> Vec<Vec<String>> {
    let sql = "SELECT name, note, CAST(revision AS TEXT), author_user_id, created_at, document \
               FROM diagram_versions ORDER BY revision";
    database.text_rows(sql, &[]).await
}

fn assert_conflict(answer: &Answer, code: &str) {
    assert_eq!(answer.status, StatusCode::CONFLICT, "{}", answer.json());
    assert_eq!(answer.error_code(), code);
}

/// The document without what a review leaves out: its text, and when it was changed.
fn compared(document: &str) -> Value {
    let mut document: Value = serde_json::from_str(document).expect("the document is JSON");
    document["dbml_text"] = Value::Null;
    let meta = document["meta"].as_object_mut().expect("the meta fields");
    meta.remove("updated_at").expect("the time of the change");
    document
}

fn reviewed_document(review: &Value) -> Value {
    compared(&document_of_review(review))
}

// AC: PR-04.1, VH-07.1
#[tokio::test]
async fn pr_04_1_applying_stores_the_version_the_batch_and_the_state() {
    let server = start("all-three").await;
    server.clock.set(fixed_now() + Duration::hours(1));
    let version_id = applied(&server, BATCH_NUMBER, 2).await;

    let database = &server.database;
    let batches = database
        .text_rows(
            "SELECT CAST(revision AS TEXT), batch_id, user_id FROM diagram_batches",
            &[],
        )
        .await;
    assert_eq!(
        batches,
        [["2", numbered_id(BATCH_NUMBER).as_str(), MEMBER_USER_ID]]
    );
    let stored_version_ids = database
        .text_rows("SELECT id FROM diagram_versions", &[])
        .await;
    assert_eq!(stored_version_ids, [[version_id.as_str()]]);
    let [version] = &versions(database).await[..] else {
        panic!("one version");
    };
    assert_eq!(
        version[..5],
        [
            "Before applying: Add the ISBN",
            "",
            "1",
            MEMBER_USER_ID,
            "2026-12-13T10:30:00Z"
        ]
    );

    let path = format!("/{}", numbered_id(PROPOSAL_NUMBER));
    let proposal = read_proposals(&server, &server.owner_token, &path).await;
    for (field, expected) in [
        ("state", json!("applied")),
        ("closed_at", json!("2026-12-13T10:30:00Z")),
        (
            "closed_by",
            json!({ "id": MEMBER_USER_ID, "name": "Grace Hopper", "avatar_id": null }),
        ),
        ("applied_revision", json!(2)),
        ("applied_version_id", json!(version_id)),
        ("decline_reason", Value::Null),
    ] {
        assert_eq!(proposal[field], expected, "{field}");
    }
    let open = read_proposals(&server, &server.owner_token, "").await;
    assert_eq!(open["open_count"], 0);
    assert_eq!(server.owner_diagram().await["revision"], 2);
}

// AC: VH-07.1
#[tokio::test]
async fn vh_07_1_the_version_has_the_bytes_of_the_revision_just_before() {
    // A document that was saved as a whole, in a spelling no serializer has, and then a change of somebody
    // else that is only a batch.
    let server = start("bytes").await;
    let saved = server.save(1, &respaced_library()).await;
    assert_eq!(saved.status, StatusCode::OK);
    let (revision, saved_document) = stored_library(&server).await;
    assert_eq!(revision, 2);
    applied(&server, BATCH_NUMBER, 3).await;
    let stored_versions = versions(&server.database).await;
    assert_eq!(stored_versions[0][2], "2");
    assert!(stored_versions[0][5] == saved_document, "a saved document");

    let owner_user_id = owner_user_id(&server).await;
    let undo = json!([
        { "op": "column.delete", "id": "books.isbn" },
        { "op": "table.update", "id": "members", "set": { "name": "patrons" } },
    ]);
    change_library(&server, &owner_user_id, undo).await;
    let reopened = send_reopen(&server, &server.owner_token, &numbered_id(PROPOSAL_NUMBER)).await;
    assert_eq!(reopened.status, StatusCode::OK);
    let (_, changed_document) = stored_library(&server).await;
    assert!(changed_document.contains("patrons"));
    applied(&server, BATCH_NUMBER + 1, 5).await;
    let stored_versions = versions(&server.database).await;
    assert_eq!(stored_versions[1][2], "4");
    assert!(
        stored_versions[1][5] == changed_document,
        "with the change of somebody else"
    );
}

// AC: VH-07.2
#[tokio::test]
async fn vh_07_2_applied_undone_reopened_and_applied_again_leaves_two_versions() {
    let server = start("twice").await;
    let first_version_id = applied(&server, BATCH_NUMBER, 2).await;
    let owner_user_id = owner_user_id(&server).await;
    let undo = json!([
        { "op": "column.delete", "id": "books.isbn" },
        { "op": "table.update", "id": "members", "set": { "name": "members" } },
    ]);
    change_library(&server, &owner_user_id, undo).await;
    let reopened = send_reopen(&server, &server.owner_token, &numbered_id(PROPOSAL_NUMBER)).await;
    assert_eq!(reopened.status, StatusCode::OK);
    let second_version_id = applied(&server, BATCH_NUMBER + 1, 4).await;
    assert_ne!(first_version_id, second_version_id);

    let revisions: Vec<_> = versions(&server.database)
        .await
        .into_iter()
        .map(|version| version[2].clone())
        .collect();
    assert_eq!(revisions, ["1", "3"]);
    let path = format!("/{}", numbered_id(PROPOSAL_NUMBER));
    let proposal = read_proposals(&server, &server.owner_token, &path).await;
    assert_eq!(proposal["applied_version_id"], second_version_id);
}

// AC: PR-04.2
#[tokio::test]
async fn pr_04_2_the_applied_document_is_the_one_the_review_showed() {
    let server = start("as-seen").await;
    let review = review_on(LIBRARY_DOCUMENT, PATCH);
    let mut expected = reviewed_document(&review);
    // Somebody moves a table meanwhile, which the review does not list.
    let owner_user_id = owner_user_id(&server).await;
    let moves =
        json!([{ "op": "layout.move", "moves": [{ "id": "events", "x": 2400, "y": 1200 }] }]);
    change_library(&server, &owner_user_id, moves).await;

    let digest = review["digest"].as_str().expect("a digest");
    let answer = member_applies(&server, BATCH_NUMBER, digest).await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.json());
    let (revision, document) = stored_library(&server).await;
    assert_eq!(revision, 3);
    let applied_document = compared(&document);
    assert_ne!(applied_document["layout"], expected["layout"]);
    // The table is where it was put, and everything else as it was shown.
    let (_, before) = {
        let stored_versions = versions(&server.database).await;
        (stored_versions[0][2].clone(), stored_versions[0][5].clone())
    };
    let moved = reviewed_document(&review_on(&before, PATCH));
    expected["layout"] = moved["layout"].clone();
    assert!(applied_document == expected);
    assert!(applied_document == moved);
}

// AC: PR-04.2
#[tokio::test]
async fn pr_04_2_a_diagram_with_code_gets_the_changes_in_its_text_too() {
    let server = start("code").await;
    let owner_user_id = owner_user_id(&server).await;
    let typed = SentBatch {
        batch_id: numbered_id(BATCH_NUMBER + 1),
        connection_id: None,
        base_revision: 1,
        change: SentChange::Code(SentCode {
            code_changes: vec![TextChange {
                from: 0,
                to: 0,
                insert: "// Of the city\n".to_owned(),
            }],
            ..SentCode::default()
        }),
    };
    let live = LiveService::from_ref(&server.state());
    let answer = live.accept(&owner_user_id, LIBRARY_ID, typed).await;
    assert!(matches!(answer, Ok(BatchAnswer::Confirmed(_))));
    let (_, before) = stored_library(&server).await;

    applied(&server, BATCH_NUMBER, 3).await;
    let (_, after) = stored_library(&server).await;
    assert!(compared(&after) == reviewed_document(&review_on(&before, PATCH)));
    let after: Value = serde_json::from_str(&after).expect("the document is JSON");
    let text = after["dbml_text"].as_str().expect("the diagram has a text");
    assert!(text.starts_with("// Of the city\n"), "{text}");
    assert!(text.contains("isbn") && text.contains("readers"), "{text}");
    assert!(versions(&server.database).await[0][5] == before);
}

// AC: PR-04.2, VH-07.2
#[tokio::test]
async fn pr_04_2_a_proposal_is_applied_whole_or_not_at_all() {
    let server = start("whole").await;
    let digest = digest_on(LIBRARY_DOCUMENT, PATCH);
    let owner_user_id = owner_user_id(&server).await;
    // Its first operation still runs.
    let deletion = json!([{ "op": "table.delete", "id": "members" }]);
    change_library(&server, &owner_user_id, deletion).await;
    let contents_before = everything_but_sessions(&server).await;
    let answer = member_applies(&server, BATCH_NUMBER, &digest).await;
    assert_conflict(&answer, "proposal_does_not_fit");
    assert_eq!(answer.json()["error"]["op_index"], 1);
    assert!(everything_but_sessions(&server).await == contents_before);
}

// AC: VH-07.2, PR-04.1
#[tokio::test]
async fn vh_07_2_a_refused_apply_stores_nothing() {
    let server = start("refused").await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let id = numbered_id(PROPOSAL_NUMBER);
    let digest = digest_on(LIBRARY_DOCUMENT, PATCH);
    let batch_id = numbered_id(BATCH_NUMBER);
    let contents_before = everything_but_sessions(&server).await;

    let outdated = member_applies(&server, BATCH_NUMBER, &"0".repeat(64)).await;
    assert_conflict(&outdated, "review_outdated");
    for (body, expected_codes) in [
        (json!({}), json!(["batch_id_invalid", "digest_invalid"])),
        (
            apply_body("mine", &digest),
            json!(["batch_id_invalid", null]),
        ),
        (
            json!({ "batch_id": batch_id, "digest": 7 }),
            json!([null, "digest_invalid"]),
        ),
    ] {
        let answer = send_apply(&server, member_token, &id, &body).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");
        assert_eq!(answer.error_code(), "invalid_fields", "{body}");
        let fields = &answer.json()["error"]["fields"];
        let codes = json!([fields["batch_id"]["code"], fields["digest"]["code"]]);
        assert_eq!(codes, expected_codes, "{body}");
    }
    let too_long = json!({ "batch_id": batch_id, "digest": "0".repeat(MAX_APPLY_BODY_BYTES) });
    let answer = send_apply(&server, member_token, &id, &too_long).await;
    assert_eq!(answer.status, StatusCode::PAYLOAD_TOO_LARGE);
    let path = library_proposals_path(&format!("/{id}/apply"));
    let not_json = server
        .send(Method::POST, &path, Some("[7"), Some(owner_token))
        .await;
    assert_eq!(not_json.status, StatusCode::BAD_REQUEST);
    assert!(everything_but_sessions(&server).await == contents_before);

    // Somebody else has made the very same changes by hand.
    let renamed = r#"[{"op":"table.update","id":"members","set":{"name":"readers"}}]"#;
    add_proposal_with_patch(&server, &numbered_id(2), TITLE, renamed).await;
    let digest = digest_on(LIBRARY_DOCUMENT, renamed);
    let operations = serde_json::from_str(renamed).expect("the patch is JSON");
    change_library(&server, &owner_user_id(&server).await, operations).await;
    let contents_before = everything_but_sessions(&server).await;
    let body = apply_body(&batch_id, &digest);
    let nothing_left = send_apply(&server, member_token, &numbered_id(2), &body).await;
    assert_conflict(&nothing_left, "no_changes");
    assert!(everything_but_sessions(&server).await == contents_before);
}

// AC: PR-04.1
#[tokio::test]
async fn pr_04_1_the_id_of_a_batch_applies_once() {
    let server = start("batch-id").await;
    let digest = digest_on(LIBRARY_DOCUMENT, PATCH);
    let first = member_applies(&server, BATCH_NUMBER, &digest).await;
    assert_eq!(first.status, StatusCode::OK);
    let contents_after_first = everything_but_sessions(&server).await;
    // The answer was lost, so the browser sends it again.
    let again = member_applies(&server, BATCH_NUMBER, &digest).await;
    assert_conflict(&again, "proposal_closed");
    assert_eq!(again.json()["error"]["state"], "applied");
    assert!(everything_but_sessions(&server).await == contents_after_first);

    let reopened = send_reopen(&server, &server.owner_token, &numbered_id(PROPOSAL_NUMBER)).await;
    assert_eq!(reopened.status, StatusCode::OK);
    let contents_before = everything_but_sessions(&server).await;
    let taken = member_applies(&server, BATCH_NUMBER, &digest).await;
    assert_eq!(taken.status, StatusCode::UNPROCESSABLE_ENTITY);
    let fields = &taken.json()["error"]["fields"];
    assert_eq!(fields["batch_id"]["code"], "batch_id_taken");
    assert!(everything_but_sessions(&server).await == contents_before);
}

// AC: PR-04.7
#[tokio::test]
async fn pr_04_7_applying_a_closed_or_expired_proposal_answers_who_closed_it() {
    let server = start("closed").await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let digest = digest_on(LIBRARY_DOCUMENT, PATCH);
    for number in [2, 3, 4] {
        add_proposal_with_patch(&server, &numbered_id(number), TITLE, PATCH).await;
    }
    declined(&server, owner_token, &numbered_id(2), "Not this year.").await;
    let expired_sql = "UPDATE proposals SET expires_at = '2026-12-13T09:30:00Z' WHERE id = ?";
    server
        .database
        .execute(expired_sql, &[&numbered_id(3)])
        .await;
    let body = apply_body(&numbered_id(BATCH_NUMBER), &digest);
    let first = send_apply(&server, owner_token, &numbered_id(4), &body).await;
    assert_eq!(first.status, StatusCode::OK);

    let contents_before = everything_but_sessions(&server).await;
    let owner =
        json!({ "id": owner_user_id(&server).await, "name": OWNER_NAME, "avatar_id": null });
    let now = json!("2026-12-13T09:30:00Z");
    for (number, state, closed_at, closed_by) in [
        (2, "declined", now.clone(), owner.clone()),
        (3, "expired", Value::Null, Value::Null),
        (4, "applied", now, owner),
    ] {
        let id = numbered_id(number);
        let body = apply_body(&numbered_id(BATCH_NUMBER + 1), &digest);
        let applied = send_apply(&server, member_token, &id, &body).await;
        let declined = send_decline(&server, member_token, &id, &json!({})).await;
        for answer in [applied, declined] {
            assert_conflict(&answer, "proposal_closed");
            let error = &answer.json()["error"];
            assert_eq!(error["state"], state, "{number}");
            assert_eq!(error["closed_at"], closed_at, "{number}");
            assert_eq!(error["closed_by"], closed_by, "{number}");
        }
    }
    assert!(everything_but_sessions(&server).await == contents_before);
}

#[tokio::test]
async fn a_diagram_that_would_be_too_large_stays_as_it_is() {
    let server = start("too-large").await;
    let contents_before = everything_but_sessions(&server).await;
    let mut state = server.state();
    let (_, document) = stored_library(&server).await;
    let compact: Value = serde_json::from_str(&document).expect("the document is JSON");
    state.max_diagram_bytes = compact.to_string().len();
    let body = apply_body(
        &numbered_id(BATCH_NUMBER),
        &digest_on(LIBRARY_DOCUMENT, PATCH),
    );
    let path = library_proposals_path(&format!("/{}/apply", numbered_id(PROPOSAL_NUMBER)));
    let request = request_for(
        Method::POST,
        &path,
        Some(&body.to_string()),
        Some(&server.member_token),
    );
    let answer = sharing_server::answer_of(state, request).await;
    assert_eq!(answer.status, StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(answer.error_code(), "diagram_too_large");
    assert!(everything_but_sessions(&server).await == contents_before);
}

/// One of the three writes of an apply, which the database refuses while a trigger is there.
struct RefusedWrite {
    what: &'static str,
    sqlite_trigger: &'static str,
    postgres_trigger: &'static str,
    postgres_drop: &'static str,
}

const REFUSED_WRITES: [RefusedWrite; 3] = [
    RefusedWrite {
        what: "the version",
        sqlite_trigger: "CREATE TRIGGER refuse_write BEFORE INSERT ON diagram_versions \
                         BEGIN SELECT RAISE(ABORT, 'refused by the test'); END",
        postgres_trigger: "CREATE TRIGGER refuse_write BEFORE INSERT ON diagram_versions \
                           FOR EACH ROW EXECUTE FUNCTION refuse_write()",
        postgres_drop: "DROP TRIGGER refuse_write ON diagram_versions",
    },
    RefusedWrite {
        what: "the batch",
        sqlite_trigger: "CREATE TRIGGER refuse_write BEFORE INSERT ON diagram_batches \
                         BEGIN SELECT RAISE(ABORT, 'refused by the test'); END",
        postgres_trigger: "CREATE TRIGGER refuse_write BEFORE INSERT ON diagram_batches \
                           FOR EACH ROW EXECUTE FUNCTION refuse_write()",
        postgres_drop: "DROP TRIGGER refuse_write ON diagram_batches",
    },
    RefusedWrite {
        what: "the state",
        sqlite_trigger: "CREATE TRIGGER refuse_write BEFORE UPDATE ON proposals \
                         BEGIN SELECT RAISE(ABORT, 'refused by the test'); END",
        postgres_trigger: "CREATE TRIGGER refuse_write BEFORE UPDATE ON proposals \
                           FOR EACH ROW EXECUTE FUNCTION refuse_write()",
        postgres_drop: "DROP TRIGGER refuse_write ON proposals",
    },
];

impl RefusedWrite {
    async fn refuse(&self, database: &TestDatabase) {
        match database.kind() {
            TestDatabaseKind::Sqlite => {
                database.execute(self.sqlite_trigger, &[]).await;
            }
            TestDatabaseKind::Postgres => {
                let function = "CREATE FUNCTION refuse_write() RETURNS trigger LANGUAGE plpgsql AS \
                                $$ BEGIN RAISE EXCEPTION 'refused by the test'; END $$";
                database.execute(function, &[]).await;
                database.execute(self.postgres_trigger, &[]).await;
            }
        }
    }

    async fn allow(&self, database: &TestDatabase) {
        let statement = match database.kind() {
            TestDatabaseKind::Sqlite => "DROP TRIGGER refuse_write",
            TestDatabaseKind::Postgres => self.postgres_drop,
        };
        database.execute(statement, &[]).await;
    }
}

// AC: PR-04.1, VH-07.2
#[tokio::test]
async fn pr_04_1_a_failure_at_any_of_the_three_stores_nothing_and_the_next_change_works() {
    for refused_write in REFUSED_WRITES {
        let what = refused_write.what;
        let server = start("fails").await;
        let owner_user_id = owner_user_id(&server).await;
        // One running server, on which somebody has the diagram open.
        let state = server.state();
        let live = LiveService::from_ref(&state);
        let joined = live.join(&owner_user_id, LIBRARY_ID, 1).await;
        let Ok(JoinAnswer::Joined(mut seat)) = joined else {
            panic!("{what}: the owner joins");
        };
        let path = library_proposals_path(&format!("/{}/apply", numbered_id(PROPOSAL_NUMBER)));
        let body = apply_body(
            &numbered_id(BATCH_NUMBER),
            &digest_on(LIBRARY_DOCUMENT, PATCH),
        )
        .to_string();
        let send = || {
            let request = request_for(Method::POST, &path, Some(&body), Some(&server.member_token));
            sharing_server::answer_of(state.clone(), request)
        };

        refused_write.refuse(&server.database).await;
        let contents_before = everything_but_sessions(&server).await;
        let failed = send().await;
        assert_eq!(failed.status, StatusCode::INTERNAL_SERVER_ERROR, "{what}");
        assert!(
            everything_but_sessions(&server).await == contents_before,
            "{what}: something is stored"
        );
        assert!(seat.events.try_recv().is_err(), "{what}: nobody is told");
        refused_write.allow(&server.database).await;

        // On the document as it was: the next batch of somebody else, and then the same apply.
        let operations =
            json!([{ "op": "table.update", "id": "events", "set": { "name": "talks" } }]);
        let next_batch = SentBatch {
            batch_id: numbered_id(BATCH_NUMBER + 1),
            connection_id: None,
            base_revision: 1,
            change: SentChange::Operations {
                operations: RawValue::from_string(operations.to_string()).expect("JSON"),
                created_ids: Vec::new(),
            },
        };
        let answer = live.accept(&owner_user_id, LIBRARY_ID, next_batch).await;
        let Ok(BatchAnswer::Confirmed(confirmed)) = answer else {
            panic!("{what}: the next batch is taken");
        };
        assert_eq!(confirmed.revision, 2, "{what}");
        let done = send().await;
        assert_eq!(done.status, StatusCode::OK, "{what}: {}", done.json());
        assert_eq!(done.json()["revision"], 3, "{what}");

        // Who has the diagram open is told each stored change once, in order, and then of the proposal.
        let mut told = Vec::new();
        let mut proposal_message_count = 0;
        while let Ok(event) = seat.events.try_recv() {
            let told_batch = match event {
                LiveEvent::Batch(told_batch) => told_batch,
                LiveEvent::BesideBatches(_) => {
                    proposal_message_count += 1;
                    continue;
                }
                _ => panic!("{what}: something else is told"),
            };
            assert_eq!(proposal_message_count, 0, "{what}: the batches come first");
            let batch = told_batch.batch;
            told.push((
                batch.revision,
                batch.batch_id.clone(),
                batch.user_id.clone(),
            ));
        }
        assert_eq!(
            told,
            [
                (2, numbered_id(BATCH_NUMBER + 1), Some(owner_user_id)),
                (
                    3,
                    numbered_id(BATCH_NUMBER),
                    Some(MEMBER_USER_ID.to_owned())
                ),
            ],
            "{what}"
        );
        assert_eq!(
            proposal_message_count, 1,
            "{what}: the failure told nothing"
        );
    }
}

// AC: VH-07.1
#[tokio::test]
async fn vh_07_1_the_longest_title_is_whole_in_the_versions_name() {
    let server = start("long-title").await;
    let title = "\u{1f600}".repeat(TITLE_MAX_CHARACTERS);
    let changed = server
        .database
        .execute("UPDATE proposals SET title = ?", &[&title])
        .await;
    assert_eq!(changed, 1);
    applied(&server, BATCH_NUMBER, 2).await;
    let stored_versions = versions(&server.database).await;
    assert_eq!(stored_versions[0][0], format!("Before applying: {title}"));
}
