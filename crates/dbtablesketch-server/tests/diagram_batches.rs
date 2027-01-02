//! The confirmed batches of live editing in a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set): storing them in one order (RT-04.7), every reader of a
//! diagram with every batch in the document (RT-07.3), writing the document back, and what goes with
//! a diagram, a team or an account.

mod common;

use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use axum::extract::FromRef;
use axum::http::header::ETAG;
use axum::http::{Method, StatusCode};
use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::live::{LiveBatch, LiveDocument};
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::access::level::{AccessLevel, LevelCheck};
use dbtablesketch_server::features::audit::event::AuditSource;
use dbtablesketch_server::features::auth::clock::{Clock, Timer};
use dbtablesketch_server::features::diagrams::service::list_fields_of;
use dbtablesketch_server::features::live::repository::{
    AppendOutcome, BatchContent, BatchRepository, BatchesAfter, NewBatch, StoredBatch,
};
use dbtablesketch_server::features::live::service::LiveService;
use dbtablesketch_server::features::live::upkeep::run_batch_sweeps;
use dbtablesketch_server::state::AppState;
use serde_json::value::RawValue;
use serde_json::{Value, json};
use time::{Duration, OffsetDateTime};
use tokio::sync::Notify;

use common::embed_requests::{issue_embed_token, read_embedded};
use common::sharing_server::{
    LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_EMAIL, SharingServer, diagram_path,
};
use common::team_server::MEMBER_USER_ID;
use common::{FixedClock, fixed_now, old_test_database};

/// The revision a new diagram has, before any batch.
const FIRST_REVISION: i64 = 1;

/// How many batches the tests of the readers store.
const BATCH_COUNT: i64 = 50;

/// The newest migration of the last release before live editing, `0013_password_resets.sql`.
const LAST_MIGRATION_BEFORE_BATCHES: i64 = 13;

/// The library with the batches that ran on it, as an open diagram of the server has it.
struct OpenLibrary {
    live_document: LiveDocument,
    made_id_count: usize,
}

impl OpenLibrary {
    fn new() -> Self {
        let read = read_document(LIBRARY_DOCUMENT.as_bytes()).expect("the library is readable");
        Self {
            live_document: LiveDocument::new(read.diagram, 1),
            made_id_count: 0,
        }
    }

    /// Runs the operations and gives the batch to store.
    fn run(&mut self, operations: &str, created_at: OffsetDateTime) -> NewBatch {
        let operation_values: Value = serde_json::from_str(operations).expect("the list is JSON");
        let updated_at = "2026-12-27T10:00:00.000Z";
        let made_id_count = &mut self.made_id_count;
        let run = self
            .live_document
            .run(
                LiveBatch {
                    operations: &operation_values,
                    created_ids: &[],
                    updated_at,
                    code_changes: None,
                },
                &mut || {
                    *made_id_count += 1;
                    format!("made-{made_id_count}")
                },
            )
            .expect("the batch runs");
        let revision = i64::try_from(run.revision).expect("a small number");
        NewBatch {
            diagram_id: LIBRARY_ID.to_owned(),
            revision,
            batch_id: format!("batch-{revision}"),
            content: BatchContent {
                operations: Some(
                    RawValue::from_string(operations.to_owned()).expect("the list is JSON"),
                ),
                schema_change: None,
                code_changes: None,
                is_code_written_again: false,
                first_text: None,
                created_ids: run.created_ids,
                updated_at: run.updated_at,
                connection_id: None,
                replaced: Vec::new(),
            },
            written: run.written,
            list_fields: list_fields_of(self.live_document.diagram()).expect("the list fields"),
            removed_objects: Vec::new(),
            created_at,
            applied_proposal: None,
        }
    }

    /// Runs batch `number` of a session of many kinds of changes.
    fn run_numbered(&mut self, number: i64, created_at: OffsetDateTime) -> NewBatch {
        let operations = match number % 5 {
            0 => {
                json!([{ "op": "diagram.update", "set": { "name": format!("Library {number}") } }])
            }
            1 => json!([{ "op": "table.add", "position": { "x": number, "y": 0.1 },
                "table": { "id": format!("table-{number}"), "name": format!("table_{number}"),
                    "columns": [{ "id": format!("column-{number}"), "name": "id" }] } }]),
            2 => json!([{ "op": "column.update", "id": "authors.name",
                "set": { "name": format!("name_{number}") } }]),
            3 => json!([{ "op": "layout.move",
                "moves": [{ "id": "books", "x": 0.1 + number as f64, "y": 1.0 / 3.0 }] }]),
            // The ids of a pasted table are made where the batch runs first.
            _ => json!([{ "op": "objects.paste", "json": copied_table(), "name_copies": true,
                "position": { "x": number, "y": number } }]),
        };
        self.run(&operations.to_string(), created_at)
    }

    fn document(&self) -> String {
        self.live_document.to_json()
    }
}

/// A table as `objects.paste` takes it.
fn copied_table() -> String {
    json!({
        "format": "dbtablesketch-clipboard", "format_version": 1, "dialect": "postgresql",
        "schema": {
            "schemas": [], "enums": [], "relationships": [], "groups": [], "notes": [],
            "tables": [{ "id": "copied", "name": "shelves", "schema_id": null, "group_id": null,
                "columns": [{ "id": "copied-id", "name": "id",
                    "type": { "name": "text", "params": [], "array_dims": 0 } }] }],
        },
        "layout": { "tables": {}, "groups": {}, "notes": {}, "relationships": {} },
    })
    .to_string()
}

/// A server with the library, the batches' store and the owner's user id.
struct BatchServer {
    server: SharingServer,
    batches: Arc<dyn BatchRepository>,
    owner_user_id: String,
}

impl BatchServer {
    async fn start(test_name: &str) -> Self {
        let server = SharingServer::start(&format!("batches-{test_name}")).await;
        let owner = server
            .database
            .text_rows("SELECT id FROM users WHERE email = ?", &[OWNER_EMAIL])
            .await;
        Self {
            batches: server.database.database.batches.clone(),
            owner_user_id: owner[0][0].clone(),
            server,
        }
    }

    /// Stores a batch of the person, who needs edit.
    async fn append_as(
        &self,
        user_id: &str,
        new_batch: NewBatch,
    ) -> Result<AppendOutcome, AppError> {
        self.batches
            .append_batch(LevelCheck::new(user_id, AccessLevel::Edit), new_batch)
            .await
    }

    /// Stores a batch of the owner, which must be taken.
    async fn append(&self, new_batch: NewBatch) {
        let outcome = self
            .append_as(&self.owner_user_id, new_batch)
            .await
            .expect("the batch is judged");
        assert!(
            matches!(outcome, AppendOutcome::Stored { .. }),
            "{outcome:?}"
        );
    }

    /// Writes the library's document back as it is now.
    async fn write_back(&self, library: &OpenLibrary, now: OffsetDateTime) -> bool {
        let revision = i64::try_from(library.live_document.revision()).expect("a small number");
        self.batches
            .write_document(LIBRARY_ID, revision, &library.document(), now)
            .await
            .expect("the document is written")
    }

    /// The batches after `revision`, or `None` when they are gone.
    async fn batches_after(&self, revision: i64) -> Option<Vec<StoredBatch>> {
        let answer = self
            .batches
            .batches_after(LIBRARY_ID, revision)
            .await
            .expect("the batches are read");
        match answer {
            BatchesAfter::Batches(batches) => Some(batches),
            BatchesAfter::Gone => None,
        }
    }

    async fn stored_batch_count(&self) -> i64 {
        self.server
            .database
            .count("SELECT COUNT(*) FROM diagram_batches", &[])
            .await
    }

    /// Asks a route for a document, as the owner or as a stranger, and compares its text.
    async fn require_document(&self, path: &str, is_owner: bool, expected: &str) {
        let session_token = is_owner.then_some(self.server.owner_token.as_str());
        let answer = self
            .server
            .send(Method::GET, path, None, session_token)
            .await;
        assert_eq!(answer.status, StatusCode::OK, "{path}");
        let body = String::from_utf8(answer.body).expect("the answer is text");
        assert!(
            body.contains(&format!("\"document\":{expected}")),
            "{path} has the document with every batch"
        );
    }
}

/// Stores 50 batches, writes the document back after `written_after` of them, and asks every reader.
async fn require_every_reader_up_to_date(test_name: &str, written_after: Option<i64>) {
    let batch_server = BatchServer::start(test_name).await;
    let server = &batch_server.server;
    let mut library = OpenLibrary::new();
    for number in 1..=BATCH_COUNT {
        let created_at = fixed_now() + Duration::seconds(number);
        batch_server
            .append(library.run_numbered(number, created_at))
            .await;
        if written_after == Some(number) {
            assert!(batch_server.write_back(&library, created_at).await);
        }
        let list_item = server.owner_list_item().await;
        assert_eq!(list_item["revision"], FIRST_REVISION + number);
        assert_eq!(list_item["name"], library.live_document.diagram().name);
        assert_eq!(
            list_item["table_count"],
            library.live_document.diagram().schema.tables.len()
        );
    }
    let revision = FIRST_REVISION + BATCH_COUNT;
    let expected = library.document();
    assert!(expected.contains("made-1"), "a batch made ids");

    let opened = server.owner_diagram().await;
    assert_eq!(opened["revision"], revision);
    assert_eq!(
        opened["updated_at"],
        server.owner_list_item().await["updated_at"]
    );
    batch_server
        .require_document(&diagram_path(), true, &expected)
        .await;

    let share_id = server.make_public().await;
    let shared = server.read_shared(&share_id).await;
    assert_eq!(
        shared.header(ETAG),
        Some(format!("W/\"{revision}\"").as_str())
    );
    assert_eq!(shared.json()["revision"], revision);
    let shared_path = format!("/api/shared/{share_id}");
    batch_server
        .require_document(&shared_path, false, &expected)
        .await;

    let token = issue_embed_token(server, LIBRARY_ID, &server.owner_token).await;
    let embedded = read_embedded(server, LIBRARY_ID, Some(&token)).await;
    assert!(
        embedded.body == shared.body,
        "a private embed reads the same as a share id"
    );

    let version_id = server.tag_version("After the batches", "", revision).await;
    for (path, is_owner) in [
        (format!("{}/versions/{version_id}", diagram_path()), true),
        (format!("{shared_path}/versions/{version_id}"), false),
    ] {
        batch_server
            .require_document(&path, is_owner, &expected)
            .await;
    }
    let older = json!({ "name": "Too old", "note": "", "revision": revision - 1 });
    let refused = server
        .send(
            Method::POST,
            &format!("{}/versions", diagram_path()),
            Some(&older.to_string()),
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(refused.status, StatusCode::CONFLICT);
    assert_eq!(refused.error_code(), "revision_conflict");
}

// AC: RT-07.3
#[tokio::test]
async fn rt_07_3_every_reader_has_50_batches_that_are_not_in_the_stored_document() {
    require_every_reader_up_to_date("readers-none", None).await;
}

// AC: RT-07.3
#[tokio::test]
async fn rt_07_3_every_reader_has_the_batches_after_a_document_written_at_the_25th() {
    require_every_reader_up_to_date("readers-half", Some(25)).await;
}

// AC: RT-07.3
#[tokio::test]
async fn rt_07_3_every_reader_has_the_document_written_at_the_last_batch() {
    require_every_reader_up_to_date("readers-all", Some(BATCH_COUNT)).await;
}

// AC: RT-07.3
#[tokio::test]
async fn rt_07_3_a_diagram_without_batches_goes_out_as_it_is_stored() {
    let batch_server = BatchServer::start("as-stored").await;
    let respaced = common::sharing_server::respaced_library();
    batch_server.server.save(FIRST_REVISION, &respaced).await;
    batch_server
        .require_document(&diagram_path(), true, respaced.trim())
        .await;
}

// AC: RT-04.7
#[tokio::test]
async fn rt_04_7_a_batch_sent_again_is_answered_with_the_stored_one_and_changes_nothing() {
    let batch_server = BatchServer::start("sent-again").await;
    let mut library = OpenLibrary::new();
    // Written as no serializer of ours writes it.
    let operations =
        "[ {\"op\":\"layout.move\", \"moves\":[{\"id\":\"books\",\"x\":1.50,\"y\":2e1}]} ]";
    let first = library.run(operations, fixed_now());
    batch_server.append(first.clone()).await;
    batch_server
        .append(library.run_numbered(1, fixed_now()))
        .await;
    let before = batch_server.server.database.contents().await;

    // The server lost its answer and its memory, so it runs the batch behind the others.
    let sent_again = NewBatch {
        revision: 4,
        ..first.clone()
    };
    let outcome = batch_server
        .append_as(&batch_server.owner_user_id, sent_again)
        .await
        .expect("the batch is judged");
    let AppendOutcome::AlreadyStored(stored) = outcome else {
        panic!("not known: {outcome:?}");
    };
    assert_eq!(stored.revision, 2);
    assert_eq!(stored.batch_id, first.batch_id);
    assert_eq!(stored.user_id, Some(batch_server.owner_user_id.clone()));
    let stored_operations = stored.content.operations.expect("the operations");
    assert_eq!(stored_operations.get(), operations);
    assert_eq!(stored.content.created_ids, first.content.created_ids);
    assert_eq!(stored.content.updated_at, first.content.updated_at);
    assert_eq!(stored.written, first.written);
    assert_eq!(batch_server.server.database.contents().await, before);
}

#[tokio::test]
async fn a_batch_for_another_revision_than_the_next_changes_nothing() {
    let batch_server = BatchServer::start("other-revision").await;
    let mut library = OpenLibrary::new();
    let first = library.run_numbered(1, fixed_now());
    batch_server.append(first.clone()).await;
    let before = batch_server.server.database.contents().await;
    for revision in [1, 2, 4] {
        let late = NewBatch {
            revision,
            batch_id: "another-batch".to_owned(),
            ..first.clone()
        };
        let outcome = batch_server
            .append_as(&batch_server.owner_user_id, late)
            .await
            .expect("the batch is judged");
        assert!(
            matches!(
                outcome,
                AppendOutcome::RevisionConflict { stored_revision: 2 }
            ),
            "revision {revision}: {outcome:?}"
        );
    }
    assert_eq!(batch_server.server.database.contents().await, before);
}

#[tokio::test]
async fn of_two_batches_for_one_revision_at_once_one_is_stored() {
    let batch_server = BatchServer::start("at-once").await;
    let first = OpenLibrary::new().run_numbered(1, fixed_now());
    let second = NewBatch {
        batch_id: "another-batch".to_owned(),
        ..first.clone()
    };
    let owner_user_id = batch_server.owner_user_id.as_str();
    let outcomes = tokio::join!(
        batch_server.append_as(owner_user_id, first),
        batch_server.append_as(owner_user_id, second),
    );
    let outcomes = [outcomes.0, outcomes.1].map(|outcome| outcome.expect("the batch is judged"));
    let stored_count = outcomes
        .iter()
        .filter(|outcome| matches!(outcome, AppendOutcome::Stored { .. }))
        .count();
    assert_eq!(stored_count, 1, "{outcomes:?}");
    assert_eq!(batch_server.stored_batch_count().await, 1);
}

#[tokio::test]
async fn a_batch_needs_edit_and_a_refused_one_changes_nothing() {
    let batch_server = BatchServer::start("levels").await;
    let database = &batch_server.server.database;
    let new_batch = OpenLibrary::new().run_numbered(1, fixed_now());
    let refused = batch_server
        .append_as(MEMBER_USER_ID, new_batch.clone())
        .await;
    assert!(matches!(refused, Err(AppError::NotFound { .. })));
    database
        .execute(
            "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, 'comment')",
            &[LIBRARY_ID, MEMBER_USER_ID],
        )
        .await;
    let refused = batch_server
        .append_as(MEMBER_USER_ID, new_batch.clone())
        .await;
    assert!(matches!(refused, Err(AppError::Forbidden { .. })));
    assert_eq!(batch_server.stored_batch_count().await, 0);
    assert_eq!(batch_server.server.owner_diagram().await["revision"], 1);

    database
        .execute("UPDATE diagram_user_grants SET level = 'edit'", &[])
        .await;
    let outcome = batch_server.append_as(MEMBER_USER_ID, new_batch).await;
    assert!(matches!(outcome, Ok(AppendOutcome::Stored { .. })));
}

#[tokio::test]
async fn a_document_is_written_only_over_an_older_one() {
    let batch_server = BatchServer::start("write-back").await;
    let mut library = OpenLibrary::new();
    let mut older_library = OpenLibrary::new();
    for number in 1..=4 {
        batch_server
            .append(library.run_numbered(number, fixed_now()))
            .await;
        if number <= 2 {
            older_library.run_numbered(number, fixed_now());
        }
    }
    assert!(batch_server.write_back(&library, fixed_now()).await);
    assert!(!batch_server.write_back(&older_library, fixed_now()).await);
    assert!(!batch_server.write_back(&library, fixed_now()).await);
    // A document of a revision the diagram does not have is none of it.
    library.run_numbered(5, fixed_now());
    assert!(!batch_server.write_back(&library, fixed_now()).await);
    let stored = batch_server
        .server
        .database
        .text_rows(
            "SELECT CAST(diagrams.revision AS TEXT), CAST(diagram_documents.revision AS TEXT) \
             FROM diagrams JOIN diagram_documents ON diagram_documents.diagram_id = diagrams.id",
            &[],
        )
        .await;
    assert_eq!(stored, [["5", "5"]]);
}

#[tokio::test]
async fn batches_go_after_24_hours_once_they_are_in_the_stored_document() {
    let batch_server = BatchServer::start("old").await;
    let mut library = OpenLibrary::new();
    let later = fixed_now() + Duration::hours(2);
    for number in 1..=4 {
        let created_at = if number <= 2 { fixed_now() } else { later };
        batch_server
            .append(library.run_numbered(number, created_at))
            .await;
    }
    let numbers_after = |batches: Option<Vec<StoredBatch>>| {
        batches.map(|batches| {
            batches
                .iter()
                .map(|batch| batch.revision)
                .collect::<Vec<_>>()
        })
    };
    assert_eq!(
        numbers_after(batch_server.batches_after(1).await),
        Some(vec![2, 3, 4, 5])
    );
    assert_eq!(
        numbers_after(batch_server.batches_after(5).await),
        Some(Vec::new())
    );
    assert!(batch_server.batches_after(6).await.is_none(), "unknown");

    // Two days later the batches are old, but the document of the third only has the first two.
    let mut older_library = OpenLibrary::new();
    older_library.run_numbered(1, fixed_now());
    older_library.run_numbered(2, fixed_now());
    let two_days_later = fixed_now() + Duration::days(2);
    assert!(
        batch_server
            .write_back(&older_library, two_days_later)
            .await
    );
    assert_eq!(batch_server.stored_batch_count().await, 2);
    batch_server
        .require_document(&diagram_path(), true, &library.document())
        .await;

    // Exactly 24 hours after the last two they stay, a second later they go.
    let one_day_later = later + Duration::days(1);
    assert!(batch_server.write_back(&library, one_day_later).await);
    assert_eq!(batch_server.stored_batch_count().await, 2);
    assert!(batch_server.batches_after(1).await.is_none(), "deleted");
    assert_eq!(
        numbers_after(batch_server.batches_after(3).await),
        Some(vec![4, 5])
    );
    let a_second_later = one_day_later + Duration::seconds(1);
    assert!(!batch_server.write_back(&library, a_second_later).await);
    assert_eq!(batch_server.stored_batch_count().await, 0);
    batch_server
        .require_document(&diagram_path(), true, &library.document())
        .await;
}

/// A timer that moves the fixed clock on by each wait's length and returns at once, until it has
/// waited so many times: then it tells the test and never returns.
struct CountingTimer {
    clock: Arc<FixedClock>,
    waits_left: Mutex<u32>,
    finished: Notify,
}

#[async_trait]
impl Timer for CountingTimer {
    async fn wait(&self, length: std::time::Duration) {
        let is_over = {
            let mut waits_left = self.waits_left.lock().expect("the lock is not poisoned");
            *waits_left -= 1;
            *waits_left == 0
        };
        if is_over {
            self.finished.notify_one();
            std::future::pending::<()>().await;
        }
        self.clock.set(self.clock.now() + length);
    }
}

#[tokio::test]
async fn old_batches_of_a_diagram_that_nobody_changes_go_in_small_steps() {
    let batch_server = BatchServer::start("swept").await;
    let mut library = OpenLibrary::new();
    for number in 1..=3 {
        batch_server
            .append(library.run_numbered(number, fixed_now()))
            .await;
    }
    assert!(batch_server.write_back(&library, fixed_now()).await);
    // Two that are only in the batches: a server that ended without writing them left these.
    for number in 4..=5 {
        batch_server
            .append(library.run_numbered(number, fixed_now()))
            .await;
    }
    let delete_two = async |now| {
        let batches = &batch_server.batches;
        batches.delete_old_batches(now, 2).await.expect("deleted")
    };
    let one_day_later = fixed_now() + Duration::days(1);
    assert_eq!(delete_two(one_day_later).await, 0);
    let a_second_later = one_day_later + Duration::seconds(1);
    assert_eq!(delete_two(a_second_later).await, 2);
    assert_eq!(delete_two(a_second_later).await, 1);
    assert_eq!(delete_two(a_second_later).await, 0);
    assert_eq!(batch_server.stored_batch_count().await, 2);
    batch_server
        .require_document(&diagram_path(), true, &library.document())
        .await;
}

#[tokio::test]
async fn the_server_looks_for_old_batches_at_the_start_and_once_a_day() {
    let batch_server = BatchServer::start("swept-daily").await;
    let mut library = OpenLibrary::new();
    let count_after_sweeps = async |sweeps: u32| {
        let clock = Arc::new(FixedClock::default());
        let state = AppState {
            clock: clock.clone(),
            ..batch_server.server.database.state()
        };
        let timer = Arc::new(CountingTimer {
            clock,
            waits_left: Mutex::new(sweeps),
            finished: Notify::new(),
        });
        let running = tokio::spawn(run_batch_sweeps(
            LiveService::from_ref(&state),
            timer.clone(),
        ));
        timer.finished.notified().await;
        running.abort();
        batch_server.stored_batch_count().await
    };
    for (number, age) in [(1, Duration::days(2)), (2, Duration::hours(12))] {
        batch_server
            .append(library.run_numbered(number, fixed_now() - age))
            .await;
    }
    let created_first = fixed_now() - Duration::days(2);
    assert!(batch_server.write_back(&library, created_first).await);
    assert_eq!(batch_server.stored_batch_count().await, 2);
    assert_eq!(count_after_sweeps(1).await, 1);
    assert_eq!(count_after_sweeps(2).await, 0);
}

#[tokio::test]
async fn a_whole_document_saved_after_batches_is_the_newest_and_leaves_none_to_follow() {
    let batch_server = BatchServer::start("saved-after").await;
    let mut library = OpenLibrary::new();
    for number in 1..=3 {
        batch_server
            .append(library.run_numbered(number, fixed_now()))
            .await;
    }
    let saved = batch_server.server.save(4, LIBRARY_DOCUMENT).await;
    assert_eq!(saved.json()["revision"], 5);
    batch_server
        .require_document(&diagram_path(), true, LIBRARY_DOCUMENT.trim())
        .await;
    assert!(batch_server.batches_after(3).await.is_none());
    let after_the_save = batch_server.batches_after(5).await;
    assert!(after_the_save.is_some_and(|batches| batches.is_empty()));
    assert!(!batch_server.write_back(&library, fixed_now()).await);
}

#[tokio::test]
async fn a_missing_batch_is_an_error_and_never_a_document_without_it() {
    let batch_server = BatchServer::start("missing").await;
    let mut library = OpenLibrary::new();
    for number in 1..=3 {
        batch_server
            .append(library.run_numbered(number, fixed_now()))
            .await;
    }
    let database = &batch_server.server.database;
    database
        .execute("DELETE FROM diagram_batches WHERE revision = 3", &[])
        .await;
    let read = database.database.diagrams.find(LIBRARY_ID).await;
    assert!(matches!(read, Err(AppError::Internal(_))));
}

#[tokio::test]
async fn an_accounts_batches_stay_without_a_person_and_a_diagrams_batches_go_with_it() {
    let batch_server = BatchServer::start("deleted").await;
    let server = &batch_server.server;
    let database = &server.database;
    database
        .execute(
            "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, 'edit')",
            &[LIBRARY_ID, MEMBER_USER_ID],
        )
        .await;
    let mut library = OpenLibrary::new();
    let members_batch = library.run_numbered(1, fixed_now());
    let outcome = batch_server.append_as(MEMBER_USER_ID, members_batch).await;
    assert!(matches!(outcome, Ok(AppendOutcome::Stored { .. })));
    batch_server
        .append(library.run_numbered(2, fixed_now()))
        .await;

    let is_deleted = database
        .database
        .users
        .delete_account(
            MEMBER_USER_ID,
            AuditSource::by_user(MEMBER_USER_ID, fixed_now()),
        )
        .await;
    assert!(is_deleted.expect("the account is deleted"));
    let batches = batch_server.batches_after(1).await.expect("both batches");
    let user_ids: Vec<Option<&str>> = batches
        .iter()
        .map(|batch| batch.user_id.as_deref())
        .collect();
    assert_eq!(user_ids, [None, Some(batch_server.owner_user_id.as_str())]);
    batch_server
        .require_document(&diagram_path(), true, &library.document())
        .await;

    let deleted = server
        .send(
            Method::DELETE,
            &diagram_path(),
            None,
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(batch_server.stored_batch_count().await, 0);
    assert!(batch_server.batches_after(1).await.is_none());
}

#[tokio::test]
async fn a_teams_batches_go_with_the_team() {
    let batch_server = BatchServer::start("team").await;
    batch_server
        .append(OpenLibrary::new().run_numbered(1, fixed_now()))
        .await;
    let database = &batch_server.server.database;
    database
        .execute("INSERT INTO teams (id, name) VALUES ('team', 'Shop')", &[])
        .await;
    database
        .execute(
            "UPDATE diagrams SET team_id = 'team', owner_user_id = NULL",
            &[],
        )
        .await;
    database
        .execute("DELETE FROM teams WHERE id = 'team'", &[])
        .await;
    assert_eq!(batch_server.stored_batch_count().await, 0);
}

// AC: SV-07.3
#[tokio::test]
async fn sv_07_3_a_diagram_from_before_live_editing_keeps_its_document_and_revision() {
    let old_database = old_test_database("batches-migration", LAST_MIGRATION_BEFORE_BATCHES).await;
    old_database
        .execute(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             VALUES ('ada', 'Ada Lovelace', 'ada@example.com', 'not-a-hash', 'member', \
             '2026-12-13T09:30:00Z', '2026-12-13T09:30:00Z')",
            &[],
        )
        .await;
    for (diagram_id, revision_sql) in [
        (
            "new",
            "INSERT INTO diagrams (id, owner_user_id, revision, document, name, description, \
             dialect, table_count, created_at, updated_at) \
             VALUES (?, 'ada', 1, '{ \"name\" : \"Shop\"}', 'Shop', '', 'postgresql', 0, \
             '2026-12-13T09:30:00Z', '2026-12-13T09:30:00Z')",
        ),
        (
            "saved",
            "INSERT INTO diagrams (id, owner_user_id, revision, document, name, description, \
             dialect, table_count, created_at, updated_at) \
             VALUES (?, 'ada', 7, '{ \"name\" : \"Shop\"}', 'Shop', '', 'postgresql', 0, \
             '2026-12-13T09:30:00Z', '2026-12-13T09:30:00Z')",
        ),
    ] {
        old_database.execute(revision_sql, &[diagram_id]).await;
    }

    let database = old_database.upgrade().await;

    for (diagram_id, revision) in [("new", 1), ("saved", 7)] {
        let stored = database
            .database
            .diagrams
            .find(diagram_id)
            .await
            .expect("the diagram is read")
            .expect("the diagram is kept");
        assert_eq!(stored.revision, revision);
        assert_eq!(stored.document, "{ \"name\" : \"Shop\"}");
        let after = database
            .database
            .batches
            .batches_after(diagram_id, revision);
        let after = after.await.expect("the batches are read");
        assert!(matches!(after, BatchesAfter::Batches(batches) if batches.is_empty()));
    }
}
