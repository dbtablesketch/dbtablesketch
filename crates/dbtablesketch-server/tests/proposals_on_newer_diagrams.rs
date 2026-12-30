//! Proposals on a diagram that somebody changed after they were sent (PR-05, PR-04.6): what is applied all
//! the same, what is refused, and what the review says was edited since. Each proposal is sent through `/v1`,
//! so its operations and its first changes are the stored ones, and each digest is made as a browser makes
//! it. Over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use async_trait::async_trait;
use axum::extract::FromRef;
use axum::http::{Method, StatusCode};
use dbtablesketch_core::protocol::TextChange;
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::access::level::{AccessLevel, LevelCheck};
use dbtablesketch_server::features::live::live_diagram::{APPEND_TRIES, BatchAnswer};
use dbtablesketch_server::features::live::repository::{
    AppendOutcome, BatchRepository, BatchesAfter, NewBatch, StoredBatch,
};
use dbtablesketch_server::features::live::sent_batch::{SentBatch, SentChange, SentCode};
use dbtablesketch_server::features::live::service::LiveService;
use serde_json::{Value, json};
use time::OffsetDateTime;

use common::discussion_steps::{change_library, grant_member, numbered_id, owner_user_id};
use common::proposal_steps::{
    apply_body, declined, digest_on, document_of_review, everything_but_sessions,
    library_proposals_path, read_proposals, review_on, review_since, send_apply, send_reopen,
    stored_library,
};
use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, SharingServer, answer_of, request_for,
};
use common::v1_proposals::{proposal_of, send_proposal};
use common::v1_requests::make_api_token;

/// The number of the first batch's id. With the diagram's revision added each batch has another one.
const FIRST_BATCH_NUMBER: u64 = 0xb00;

/// The library, on which the member has edit.
async fn start(test_name: &str) -> SharingServer {
    let server = SharingServer::start(&format!("newer-{test_name}")).await;
    grant_member(&server, LIBRARY_ID, AccessLevel::Edit).await;
    server
}

/// A proposal as the panel reads it.
struct SentProposal {
    id: String,
    /// The operations, with the ids the server gave.
    patch: String,
    first_changes: Value,
    /// The digest of the review on the library as it was when the proposal was sent.
    first_digest: String,
}

impl SentProposal {
    /// A program sends these operations for the library as it is now.
    async fn send(server: &SharingServer, operations: Value) -> Self {
        let token = make_api_token(server, &server.owner_token, None, "read_write").await;
        let body = json!({ "title": "Change the library", "patch": { "ops": operations } });
        let sent = proposal_of(&send_proposal(server, &token.token, &body).await);
        let id = sent["id"].as_str().expect("an id").to_owned();
        let read = read_proposals(server, &server.member_token, &format!("/{id}")).await;
        let patch = read["ops"].to_string();
        let (_, document) = stored_library(server).await;
        Self {
            first_digest: digest_on(&document, &patch),
            first_changes: read["first_changes"].clone(),
            patch,
            id,
        }
    }

    /// The review on the library as it is now.
    async fn review(&self, server: &SharingServer) -> Value {
        let (_, document) = stored_library(server).await;
        review_since(&document, &self.patch, &self.first_changes)
    }

    /// The member applies it, having seen the review with this digest.
    async fn apply(&self, server: &SharingServer, digest: &str) -> Answer {
        let (revision, _) = stored_library(server).await;
        let batch_number = FIRST_BATCH_NUMBER + u64::try_from(revision).expect("a small number");
        let body = apply_body(&numbered_id(batch_number), digest);
        send_apply(server, &server.member_token, &self.id, &body).await
    }

    async fn reopen(&self, server: &SharingServer) {
        let reopened = send_reopen(server, &server.owner_token, &self.id).await;
        assert_eq!(reopened.status, StatusCode::OK, "{}", reopened.json());
        assert_eq!(reopened.json()["state"], "open");
    }

    /// Applying it with this digest is refused with this code and stores nothing: no version, no batch and
    /// no other state.
    async fn assert_refused(&self, server: &SharingServer, digest: &str, code: &str) -> Value {
        let contents_before = everything_but_sessions(server).await;
        let answer = self.apply(server, digest).await;
        assert_eq!(answer.status, StatusCode::CONFLICT, "{}", answer.json());
        assert_eq!(answer.error_code(), code);
        assert!(
            everything_but_sessions(server).await == contents_before,
            "{code}: something is stored"
        );
        answer.json()["error"].clone()
    }
}

/// Somebody else changes the library after the proposal was sent.
async fn change(server: &SharingServer, operations: Value) {
    change_library(server, &owner_user_id(server).await, operations).await;
}

fn assert_applied(answer: &Answer, revision: i64, case: &str) {
    assert_eq!(answer.status, StatusCode::OK, "{case}: {}", answer.json());
    assert_eq!(answer.json()["revision"], revision, "{case}");
}

fn digest_of(review: &Value) -> &str {
    review["digest"].as_str().expect("a digest")
}

fn parsed(document: &str) -> Value {
    serde_json::from_str(document).expect("the document is JSON")
}

async fn library_now(server: &SharingServer) -> Value {
    parsed(&stored_library(server).await.1)
}

/// The table with this name, which has to be there.
fn table_named<'document>(document: &'document Value, name: &str) -> &'document Value {
    let tables = document["schema"]["tables"].as_array().expect("the tables");
    let table = tables.iter().find(|table| table["name"] == name);
    table.unwrap_or_else(|| panic!("there is a table {name}"))
}

fn has_table(document: &Value, name: &str) -> bool {
    let tables = document["schema"]["tables"].as_array().expect("the tables");
    tables.iter().any(|table| table["name"] == name)
}

fn column_names(table: &Value) -> Vec<&str> {
    let columns = table["columns"].as_array().expect("the columns");
    columns
        .iter()
        .map(|column| column["name"].as_str().expect("a column has a name"))
        .collect()
}

/// Where the table with this name is.
fn place_of(document: &Value, name: &str) -> Value {
    let id = table_named(document, name)["id"].as_str().expect("an id");
    let place = &document["layout"]["tables"][id];
    json!({ "x": place["x"], "y": place["y"] })
}

// AC: PR-05.1
#[tokio::test]
async fn pr_05_1_what_others_changed_meanwhile_stays_when_a_proposal_is_applied() {
    let server = start("stays").await;
    let proposal = SentProposal::send(
        &server,
        json!([
            { "op": "column.add", "table_id": "books", "column": { "id": "isbn", "name": "isbn" } },
            { "op": "table.update", "id": "members", "set": { "name": "readers" } },
            { "op": "table.add", "table": { "id": "publishers", "name": "publishers",
                "columns": [{ "id": "publishers-id", "name": "id" }] } },
        ]),
    )
    .await;
    let first_review = parsed(&document_of_review(&review_on(
        LIBRARY_DOCUMENT,
        &proposal.patch,
    )));
    let place_when_sent = place_of(&first_review, "publishers");

    // A new table lies where the proposal puts its own, and a table of the proposal has another name.
    change(
        &server,
        json!([
            { "op": "table.add", "table": { "id": "fines", "name": "fines",
                "columns": [{ "id": "fines-id", "name": "id" }] }, "position": place_when_sent },
            { "op": "table.update", "id": "events", "set": { "name": "talks" } },
            { "op": "table.update", "id": "books", "set": { "name": "titles" } },
            { "op": "layout.move", "moves": [
                { "id": "books", "x": 1200, "y": 720 }, { "id": "loans", "x": 1800, "y": 960 }] },
        ]),
    )
    .await;
    let review = proposal.review(&server).await;
    assert_applied(
        &proposal.apply(&server, digest_of(&review)).await,
        3,
        "on the newer diagram",
    );

    let document = library_now(&server).await;
    let shown = parsed(&document_of_review(&review));
    assert_eq!(document["schema"], shown["schema"]);
    assert_eq!(document["layout"], shown["layout"]);
    assert!(column_names(table_named(&document, "titles")).contains(&"isbn"));
    for name in ["readers", "talks", "fines", "publishers"] {
        table_named(&document, name);
    }
    for name in ["books", "members", "events"] {
        assert!(!has_table(&document, name), "{name}");
    }
    let expected_books_place = json!({ "x": 1200, "y": 720 });
    assert_eq!(place_of(&document, "titles"), expected_books_place);
    assert_eq!(place_of(&document, "loans"), json!({ "x": 1800, "y": 960 }));
    // Both are where they were seen: one on the other is no reason to refuse.
    assert_eq!(place_of(&document, "fines"), place_when_sent);
    assert_eq!(place_of(&document, "publishers"), place_when_sent);
}

// AC: PR-05.2
#[tokio::test]
async fn pr_05_2_a_deleted_table_is_in_the_way_until_the_delete_is_undone() {
    let server = start("deleted-table").await;
    let proposal = SentProposal::send(
        &server,
        json!([
            { "op": "table.update", "id": "members", "set": { "name": "readers" } },
            { "op": "column.add", "table_id": "shelves", "column": { "id": "floor", "name": "floor" } },
        ]),
    )
    .await;
    change(&server, json!([{ "op": "table.delete", "id": "shelves" }])).await;
    let error = proposal
        .assert_refused(&server, &proposal.first_digest, "proposal_does_not_fit")
        .await;
    assert_eq!(error["op_index"], 1);
    let message = error["message"].as_str().expect("the reason");
    assert!(message.contains("shelves"), "{message}");
    assert!(has_table(&library_now(&server).await, "members"));

    let library = parsed(LIBRARY_DOCUMENT);
    let shelves = table_named(&library, "shelves");
    let undo = json!([{ "op": "table.add", "table": shelves,
        "position": place_of(&library, "shelves") }]);
    change(&server, undo).await;
    let answer = proposal.apply(&server, &proposal.first_digest).await;
    assert_applied(&answer, 4, "after the undo");
    let document = library_now(&server).await;
    assert!(column_names(table_named(&document, "shelves")).contains(&"floor"));
    table_named(&document, "readers");
}

// AC: PR-05.2
#[tokio::test]
async fn pr_05_2_a_second_primary_key_is_refused_until_the_first_one_is_gone() {
    let server = start("primary-key").await;
    let set_key = |is_key: bool| json!([{ "op": "column.update", "id": "events.id", "set": { "primary_key": is_key } }]);
    change(&server, set_key(false)).await;
    let proposal = SentProposal::send(
        &server,
        json!([
            { "op": "table.update", "id": "members", "set": { "name": "readers" } },
            { "op": "column.update", "id": "events.starts_at", "set": { "primary_key": true } },
        ]),
    )
    .await;
    change(&server, set_key(true)).await;
    let error = proposal
        .assert_refused(&server, &proposal.first_digest, "proposal_does_not_fit")
        .await;
    assert_eq!(error["op_index"], 1);
    let message = error["message"].as_str().expect("the reason");
    assert!(
        message.contains("Table events already has a primary key"),
        "{message}"
    );

    change(&server, set_key(false)).await;
    let answer = proposal.apply(&server, &proposal.first_digest).await;
    assert_applied(&answer, 5, "without the other key");
}

// AC: PR-05.3
#[tokio::test]
async fn pr_05_3_the_stored_changes_tell_what_was_edited_since_also_after_a_reopening() {
    let server = start("edited-since").await;
    let default_of = |value: &str| json!({ "kind": "string", "value": value });
    let set_default = |value: &str| json!({ "op": "column.update", "id": "books.title", "set": { "default": default_of(value) } });
    change(&server, json!([set_default("Untitled")])).await;
    let proposal = SentProposal::send(
        &server,
        json!([
            { "op": "table.update", "id": "members", "set": { "name": "readers" } },
            { "op": "column.update", "id": "books.title", "set": { "default": null } },
        ]),
    )
    .await;
    change(
        &server,
        json!([
            { "op": "table.update", "id": "events", "set": { "name": "talks" } },
            { "op": "table.update", "id": "members", "set": { "comment": "With a card" } },
            { "op": "layout.move", "moves": [{ "id": "members", "x": 1200, "y": 720 }] },
        ]),
    )
    .await;
    let review = proposal.review(&server).await;
    assert_eq!(review["edited_since"], json!([]), "changes elsewhere");

    change(
        &server,
        json!([
            { "op": "table.update", "id": "members", "set": { "name": "patrons" } },
            set_default("No title"),
        ]),
    )
    .await;
    let expected = json!([
        { "kind": "column", "id": "books.title", "table_id": "books", "name": "title",
            "changes": [{ "field": "default", "before": default_of("Untitled"),
                "now": default_of("No title") }] },
        { "kind": "table", "id": "members", "name": "patrons",
            "changes": [{ "field": "name", "before": "members", "now": "patrons" }] },
    ]);
    let review = proposal.review(&server).await;
    assert_eq!(review["edited_since"], expected);

    // It is measured from the sending, and not from the reopening.
    declined(&server, &server.owner_token, &proposal.id, "Not yet.").await;
    proposal.reopen(&server).await;
    let path = format!("/{}", proposal.id);
    let read = read_proposals(&server, &server.member_token, &path).await;
    assert_eq!(read["first_changes"], proposal.first_changes);
    let review = proposal.review(&server).await;
    assert_eq!(review["edited_since"], expected);

    // The label is no refusal: whoever saw these values may apply it.
    proposal
        .assert_refused(&server, &proposal.first_digest, "review_outdated")
        .await;
    let answer = proposal.apply(&server, digest_of(&review)).await;
    assert_applied(&answer, 5, "with the label");
    table_named(&library_now(&server).await, "readers");
}

/// Deletes one table and renames another.
fn deletion_and_rename() -> Value {
    json!([
        { "op": "table.delete", "id": "shelves" },
        { "op": "table.update", "id": "members", "set": { "name": "readers" } },
    ])
}

// AC: PR-05.4
#[tokio::test]
async fn pr_05_4_changes_that_the_review_does_not_list_do_not_make_it_outdated() {
    for (case, operations) in [
        (
            "other-objects",
            json!([
                { "op": "table.add", "table": { "id": "fines", "name": "fines",
                    "columns": [{ "id": "fines-id", "name": "id" }] },
                    "position": { "x": 1200, "y": 720 } },
                { "op": "table.update", "id": "events", "set": { "name": "talks" } },
                { "op": "column.add", "table_id": "branches",
                    "column": { "id": "branches.street", "name": "street" } },
                { "op": "column.delete", "id": "loans.returned_at" },
                { "op": "note.add", "note": { "id": "todo", "content": "Taxes" },
                    "position": { "x": 1200, "y": 1200 } },
            ]),
        ),
        (
            "layout",
            json!([
                { "op": "layout.move", "moves": [
                    { "id": "shelves", "x": 1200, "y": 720 }, { "id": "members", "x": 1800, "y": 720 }] },
                { "op": "layout.collapse", "ids": ["shelves", "members"], "collapsed": true },
                { "op": "objects.recolor", "ids": ["shelves", "members"], "color": "#22c55e" },
            ]),
        ),
    ] {
        let server = start(case).await;
        let proposal = SentProposal::send(&server, deletion_and_rename()).await;
        change(&server, operations).await;
        let answer = proposal.apply(&server, &proposal.first_digest).await;
        assert_applied(&answer, 3, case);
        let document = library_now(&server).await;
        assert!(!has_table(&document, "shelves"), "{case}");
        table_named(&document, "readers");
    }
}

// AC: PR-05.4
#[tokio::test]
async fn pr_05_4_a_change_of_something_listed_makes_the_review_outdated() {
    for (case, operation) in [
        (
            "column-added",
            json!({ "op": "column.add", "table_id": "shelves",
                "column": { "id": "shelves.floor", "name": "floor" } }),
        ),
        (
            "column-changed",
            json!({ "op": "column.update", "id": "shelves.label", "set": { "comment": "On the side" } }),
        ),
        (
            "line-added",
            json!({ "op": "relationship.add", "relationship": { "id": "branch-shelves",
                "kind": "many_to_one",
                "from": { "table_id": "branches", "column_ids": ["branches.id"] },
                "to": { "table_id": "shelves", "column_ids": ["shelves.id"] } } }),
        ),
        (
            "old-value",
            json!({ "op": "table.update", "id": "members", "set": { "name": "patrons" } }),
        ),
    ] {
        let server = start(case).await;
        let proposal = SentProposal::send(&server, deletion_and_rename()).await;
        change(&server, json!([operation])).await;
        proposal
            .assert_refused(&server, &proposal.first_digest, "review_outdated")
            .await;
        // The new review is seen, and what it lists is applied.
        let review = proposal.review(&server).await;
        let answer = proposal.apply(&server, digest_of(&review)).await;
        assert_applied(&answer, 3, case);
    }
}

// AC: PR-05.4
#[tokio::test]
async fn pr_05_4_the_code_of_a_diagram_makes_no_other_digest() {
    let server = start("code").await;
    let typed = SentBatch {
        batch_id: numbered_id(FIRST_BATCH_NUMBER),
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
    let typed = live
        .accept(&owner_user_id(&server).await, LIBRARY_ID, typed)
        .await;
    assert!(matches!(typed, Ok(BatchAnswer::Confirmed(_))));
    let proposal = SentProposal::send(&server, deletion_and_rename()).await;

    // A browser that has not opened the code reviews a document without the text.
    let mut document = library_now(&server).await;
    assert!(document["dbml_text"].is_string());
    document["dbml_text"] = Value::Null;
    let digest = digest_on(&document.to_string(), &proposal.patch);
    assert_eq!(digest, proposal.first_digest);
    let answer = proposal.apply(&server, &digest).await;
    assert_applied(&answer, 3, "a diagram with code");
    let document = library_now(&server).await;
    let text = document["dbml_text"].as_str().expect("the text is there");
    assert!(
        text.contains("readers") && !text.contains("shelves"),
        "{text}"
    );
}

/// The real store, before which another server is faster this many times.
struct OvertakenBatches {
    batches: Arc<dyn BatchRepository>,
    lost_races_left: AtomicUsize,
}

#[async_trait]
impl BatchRepository for OvertakenBatches {
    async fn append_batch(
        &self,
        level_check: LevelCheck<'_>,
        new_batch: NewBatch,
    ) -> Result<AppendOutcome, AppError> {
        let left = self.lost_races_left.load(Ordering::SeqCst);
        if left > 0 {
            self.lost_races_left.store(left - 1, Ordering::SeqCst);
            return Ok(AppendOutcome::RevisionConflict {
                stored_revision: new_batch.revision,
            });
        }
        self.batches.append_batch(level_check, new_batch).await
    }

    async fn write_document(
        &self,
        diagram_id: &str,
        document_revision: i64,
        document: &str,
        now: OffsetDateTime,
    ) -> Result<bool, AppError> {
        self.batches
            .write_document(diagram_id, document_revision, document, now)
            .await
    }

    async fn delete_old_batches(&self, now: OffsetDateTime, most: i64) -> Result<u64, AppError> {
        self.batches.delete_old_batches(now, most).await
    }

    async fn delete_batches_over(
        &self,
        diagram_id: &str,
        most_newer_bytes: i64,
    ) -> Result<u64, AppError> {
        self.batches
            .delete_batches_over(diagram_id, most_newer_bytes)
            .await
    }

    async fn find_batch(
        &self,
        diagram_id: &str,
        batch_id: &str,
    ) -> Result<Option<StoredBatch>, AppError> {
        self.batches.find_batch(diagram_id, batch_id).await
    }

    async fn batches_after(
        &self,
        diagram_id: &str,
        revision: i64,
    ) -> Result<BatchesAfter, AppError> {
        self.batches.batches_after(diagram_id, revision).await
    }
}

// AC: PR-05.4
#[tokio::test]
async fn pr_05_4_a_review_that_lost_every_race_applies_when_it_is_sent_again() {
    let server = start("overtaken").await;
    let proposal = SentProposal::send(&server, deletion_and_rename()).await;
    let mut state = server.state();
    state.batches = Arc::new(OvertakenBatches {
        batches: state.batches.clone(),
        lost_races_left: AtomicUsize::new(APPEND_TRIES),
    });
    let path = library_proposals_path(&format!("/{}/apply", proposal.id));
    let body = apply_body(&numbered_id(FIRST_BATCH_NUMBER), &proposal.first_digest).to_string();
    let send = || {
        let request = request_for(Method::POST, &path, Some(&body), Some(&server.member_token));
        answer_of(state.clone(), request)
    };
    let contents_before = everything_but_sessions(&server).await;
    let overtaken = send().await;
    assert_eq!(overtaken.status, StatusCode::CONFLICT);
    assert_eq!(overtaken.error_code(), "review_outdated");
    assert!(everything_but_sessions(&server).await == contents_before);

    // The new review lists the same, so its digest is the same one.
    let review = proposal.review(&server).await;
    assert_eq!(digest_of(&review), proposal.first_digest);
    assert_applied(&send().await, 2, "sent again");
}

// AC: PR-04.6
#[tokio::test]
async fn pr_04_6_a_declined_and_an_expired_proposal_are_reopened_and_applied_on_the_newer_diagram()
{
    for closed_as in ["declined", "expired"] {
        let server = start(closed_as).await;
        let proposal = SentProposal::send(&server, deletion_and_rename()).await;
        if closed_as == "declined" {
            declined(&server, &server.owner_token, &proposal.id, "Not yet.").await;
        } else {
            let sql = "UPDATE proposals SET expires_at = '2026-12-13T09:30:00Z' WHERE id = ?";
            let changed = server.database.execute(sql, &[&proposal.id]).await;
            assert_eq!(changed, 1);
        }
        let path = format!("/{}", proposal.id);
        let closed = read_proposals(&server, &server.member_token, &path).await;
        assert_eq!(closed["state"], closed_as);
        change(
            &server,
            json!([{ "op": "table.update", "id": "events", "set": { "name": "talks" } }]),
        )
        .await;

        proposal.reopen(&server).await;
        let answer = proposal.apply(&server, &proposal.first_digest).await;
        assert_applied(&answer, 3, closed_as);
        let document = library_now(&server).await;
        for name in ["talks", "readers"] {
            table_named(&document, name);
        }
        assert!(!has_table(&document, "shelves"), "{closed_as}");
    }
}

// AC: PR-04.6
#[tokio::test]
async fn pr_04_6_one_that_was_applied_and_not_undone_has_nothing_left_to_change() {
    let server = start("nothing-left").await;
    let proposal = SentProposal::send(
        &server,
        json!([{ "op": "table.update", "id": "members", "set": { "name": "readers" } }]),
    )
    .await;
    let answer = proposal.apply(&server, &proposal.first_digest).await;
    assert_applied(&answer, 2, "the first time");
    proposal.reopen(&server).await;
    let review = proposal.review(&server).await;
    for list_name in ["added", "changed", "removed", "layout_changes"] {
        assert_eq!(review[list_name], json!([]), "{list_name}");
    }
    for digest in [digest_of(&review), &proposal.first_digest] {
        proposal.assert_refused(&server, digest, "no_changes").await;
    }
}

// AC: PR-04.6
#[tokio::test]
async fn pr_04_6_one_that_was_applied_and_not_undone_does_not_fit() {
    let server = start("does-not-fit").await;
    let proposal = SentProposal::send(
        &server,
        json!([
            { "op": "table.update", "id": "members", "set": { "name": "readers" } },
            { "op": "column.add", "table_id": "books", "column": { "id": "isbn", "name": "isbn" } },
        ]),
    )
    .await;
    let answer = proposal.apply(&server, &proposal.first_digest).await;
    assert_applied(&answer, 2, "the first time");
    proposal.reopen(&server).await;
    // The column it would add is there.
    let error = proposal
        .assert_refused(&server, &proposal.first_digest, "proposal_does_not_fit")
        .await;
    assert_eq!(error["op_index"], 1);
}
