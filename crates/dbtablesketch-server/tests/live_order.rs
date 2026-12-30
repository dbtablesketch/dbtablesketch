//! The one order of a diagram's changes (RT-04), through the service that the live connection will use:
//! a batch sent again (RT-04.7), two servers on one database (RT-04.9), who is told what, and when the
//! document is written. SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set.

mod common;

use std::collections::HashSet;
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use axum::extract::FromRef;
use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::live::{CodeBatch, LiveBatch, LiveDocument};
use dbtablesketch_core::protocol::TextChange;
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::access::level::LevelCheck;
use dbtablesketch_server::features::live::live_diagram::{
    BatchAnswer, JoinAnswer, LiveEvent, LiveSeat,
};
use dbtablesketch_server::features::live::open_diagrams::OpenDiagrams;
use dbtablesketch_server::features::live::repository::{
    AppendOutcome, BatchRepository, BatchesAfter, NewBatch, StoredBatch,
};
use dbtablesketch_server::features::live::sent_batch::{
    RefusedBatch, SentBatch, SentChange, SentCode,
};
use dbtablesketch_server::features::live::service::LiveService;
use dbtablesketch_server::state::AppState;
use serde_json::value::RawValue;
use serde_json::{Value, json};
use time::{Duration, OffsetDateTime};
use tokio::sync::Notify;

use common::sharing_server::{LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_EMAIL, SharingServer};
use common::team_server::MEMBER_USER_ID;
use common::{FixedClock, fixed_now};

/// How many batches each of two servers takes.
const BATCHES_OF_EACH_SERVER: i64 = 100;

/// A database with the library, its owner and a member who has no level at first.
struct Library {
    server: SharingServer,
    owner_user_id: String,
}

impl Library {
    async fn start(test_name: &str) -> Self {
        let server = SharingServer::start(&format!("live-order-{test_name}")).await;
        let owner_user_id = server
            .database
            .text("SELECT id FROM users WHERE email = ?", &[OWNER_EMAIL])
            .await;
        Self {
            server,
            owner_user_id,
        }
    }

    /// Gives the member this level.
    async fn grant(&self, level: &str) {
        let database = &self.server.database;
        database
            .execute(
                "DELETE FROM diagram_user_grants WHERE user_id = ?",
                &[MEMBER_USER_ID],
            )
            .await;
        database
            .execute(
                "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, ?)",
                &[LIBRARY_ID, MEMBER_USER_ID, level],
            )
            .await;
    }

    /// A server process on this database, with nothing open.
    fn process(&self) -> Process {
        self.process_with(self.server.database.database.batches.clone())
    }

    fn process_with(&self, batches: Arc<dyn BatchRepository>) -> Process {
        let clock = Arc::new(FixedClock::default());
        let state = AppState {
            clock: clock.clone(),
            batches,
            ..self.server.database.state()
        };
        Process {
            service: LiveService::from_ref(&state),
            open_diagrams: state.open_diagrams,
            clock,
        }
    }

    /// A process whose store of batches does once what the test says.
    fn scripted_process(&self, script: Script) -> Process {
        self.process_with(Arc::new(ScriptedBatches {
            batches: self.server.database.database.batches.clone(),
            script: Mutex::new(Some(script)),
        }))
    }

    /// The diagram's revision and its document with every batch, as every reader gets it.
    async fn stored(&self) -> (i64, String) {
        let diagrams = &self.server.database.database.diagrams;
        let stored = diagrams
            .find(LIBRARY_ID)
            .await
            .expect("the diagram is read");
        let stored = stored.expect("the diagram is there");
        (stored.revision, stored.document)
    }

    /// The revision of the document in the database.
    async fn document_revision(&self) -> i64 {
        self.server
            .database
            .count("SELECT revision FROM diagram_documents", &[])
            .await
    }

    /// The document that a process has in memory: it writes it over one that is made to look old.
    async fn document_in_memory(&self, process: &Process) -> String {
        let database = &self.server.database;
        database
            .execute("UPDATE diagram_documents SET revision = 1", &[])
            .await;
        process.service.write_documents().await;
        database
            .text("SELECT document FROM diagram_documents", &[])
            .await
    }
}

/// A running server without its routes.
struct Process {
    service: LiveService,
    open_diagrams: Arc<OpenDiagrams>,
    clock: Arc<FixedClock>,
}

impl Process {
    async fn join(&self, user_id: &str, revision: i64) -> LiveSeat {
        let answer = self.service.join(user_id, LIBRARY_ID, revision).await;
        match answer.expect("the diagram is joined") {
            JoinAnswer::Joined(seat) => seat,
            JoinAnswer::ReloadNeeded => panic!("the batches after {revision} are there"),
        }
    }

    async fn send(&self, user_id: &str, sent: SentBatch) -> Result<BatchAnswer, AppError> {
        self.service.accept(user_id, LIBRARY_ID, sent).await
    }

    async fn confirm(&self, user_id: &str, sent: SentBatch) -> Arc<StoredBatch> {
        match self.send(user_id, sent).await {
            Ok(BatchAnswer::Confirmed(batch)) => batch,
            answer => panic!("not confirmed: {answer:?}"),
        }
    }

    async fn refuse(&self, user_id: &str, sent: SentBatch) -> RefusedBatch {
        match self.send(user_id, sent).await {
            Ok(BatchAnswer::Refused(refused)) => refused,
            answer => panic!("not refused: {answer:?}"),
        }
    }

    /// Looks after the open diagrams at this many seconds after the start of the test.
    async fn tend_at(&self, seconds: i64) {
        self.clock.set(at(seconds));
        self.service.tend_open_diagrams().await;
    }
}

fn at(seconds: i64) -> OffsetDateTime {
    fixed_now() + Duration::seconds(seconds)
}

fn sent_batch(batch_id: &str, base_revision: i64, operations: Value) -> SentBatch {
    SentBatch {
        batch_id: batch_id.to_owned(),
        connection_id: Some(format!("connection of {batch_id}")),
        base_revision,
        change: SentChange::Operations {
            operations: RawValue::from_string(operations.to_string()).expect("the list is JSON"),
            created_ids: Vec::new(),
        },
    }
}

/// A batch that types this at the start of the code.
fn sent_code(batch_id: &str, base_revision: i64, insert: &str) -> SentBatch {
    SentBatch {
        change: SentChange::Code(SentCode {
            code_changes: vec![TextChange {
                from: 0,
                to: 0,
                insert: insert.to_owned(),
            }],
            ..SentCode::default()
        }),
        ..sent_batch(batch_id, base_revision, json!([]))
    }
}

fn add_table(table_id: &str) -> Value {
    json!([{ "op": "table.add", "position": { "x": 0.1, "y": 20 }, "table": {
        "id": table_id, "name": table_id,
        "columns": [{ "id": format!("{table_id}.id"), "name": "id" }],
    } }])
}

fn rename_diagram(name: &str) -> Value {
    json!([{ "op": "diagram.update", "set": { "name": name } }])
}

/// The batches a seat was told and not read yet.
fn told_batches(seat: &mut LiveSeat) -> Vec<Arc<StoredBatch>> {
    let mut batches = Vec::new();
    while let Ok(event) = seat.events.try_recv() {
        match event {
            LiveEvent::Batch(told) => batches.push(told.batch),
            LiveEvent::ReloadNeeded => panic!("no reload is needed"),
            LiveEvent::BesideBatches(_) => panic!("nobody discusses"),
        }
    }
    batches
}

fn revisions(batches: &[Arc<StoredBatch>]) -> Vec<i64> {
    batches.iter().map(|batch| batch.revision).collect()
}

/// Everything a `batch` message is made of.
fn message_parts(batch: &StoredBatch) -> Value {
    json!([batch.revision, batch.batch_id, batch.user_id, batch.content])
}

/// The library as an editor has it that ran these batches, without a reader of code.
fn library_after(batches: &[Arc<StoredBatch>]) -> String {
    let read = read_document(LIBRARY_DOCUMENT.as_bytes()).expect("the library is readable");
    let mut library = LiveDocument::new(read.diagram, 1);
    for batch in batches {
        let content = &batch.content;
        let code_changes = content.code_changes.as_deref();
        let run = if let Some(schema_change) = &content.schema_change {
            library.run_code(CodeBatch {
                schema_change,
                code_changes: code_changes.expect("the edits of the code"),
                created_ids: &content.created_ids,
                updated_at: &content.updated_at,
                first_text: None,
            })
        } else {
            let operations = content.operations.as_ref().expect("the operations");
            let operations: Value =
                serde_json::from_str(operations.get()).expect("the list is JSON");
            let live_batch = LiveBatch {
                operations: &operations,
                created_ids: &content.created_ids,
                updated_at: &content.updated_at,
                code_changes,
            };
            library.run(live_batch, &mut || panic!("every id came with the batch"))
        };
        run.expect("the batch runs for everybody");
    }
    library.to_json()
}

/// The DBML text of a document.
fn text_of(document: &str) -> String {
    let document: Value = serde_json::from_str(document).expect("the document is JSON");
    let text = document["dbml_text"].as_str();
    text.expect("the diagram has a text").to_owned()
}

/// What happens to the next batch that is stored.
enum Script {
    /// The database fails before it stores the batch.
    Fail,
    /// The batch is stored, and its answer does not come back.
    LoseAnswer,
    /// The batch is stored, `stored` is told, and the answer waits for `go_on`.
    HoldAnswer {
        stored: Arc<Notify>,
        go_on: Arc<Notify>,
    },
}

/// The real store with a script for one batch.
struct ScriptedBatches {
    batches: Arc<dyn BatchRepository>,
    script: Mutex<Option<Script>>,
}

#[async_trait]
impl BatchRepository for ScriptedBatches {
    async fn append_batch(
        &self,
        level_check: LevelCheck<'_>,
        new_batch: NewBatch,
    ) -> Result<AppendOutcome, AppError> {
        let script = self.script.lock().expect("the script").take();
        if matches!(script, Some(Script::Fail)) {
            return Err(AppError::internal("the disk is full"));
        }
        let outcome = self.batches.append_batch(level_check, new_batch).await;
        match script {
            Some(Script::LoseAnswer) => Err(AppError::internal("the connection was lost")),
            Some(Script::HoldAnswer { stored, go_on }) => {
                stored.notify_one();
                go_on.notified().await;
                outcome
            }
            _ => outcome,
        }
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

// AC: RT-04.7
#[tokio::test]
async fn rt_04_7_a_batch_whose_answer_was_lost_is_answered_as_the_first_time() {
    let library = Library::start("answer-lost").await;
    library.grant("edit").await;
    let owner = library.owner_user_id.as_str();
    let first_process = library.process();
    let first = sent_batch("first", 1, rename_diagram("By the owner"));
    first_process.confirm(owner, first).await;

    // The member had not received the owner's batch, so the answer names the value it replaced.
    let process = library.scripted_process(Script::LoseAnswer);
    let mut seat = process.join(owner, 1).await;
    let sent = sent_batch("second", 1, rename_diagram("By the member"));
    let lost = process.send(MEMBER_USER_ID, sent.clone()).await;
    assert!(matches!(lost, Err(AppError::Internal(_))), "{lost:?}");
    let contents = library.server.database.contents().await;

    let again = process.send(MEMBER_USER_ID, sent.clone()).await;
    let Ok(BatchAnswer::AlreadyConfirmed(again)) = again else {
        panic!("not known: {again:?}");
    };
    assert_eq!(again.revision, 3);
    assert_eq!(
        json!(again.content.replaced),
        json!([{ "user_id": owner, "id": LIBRARY_ID, "field": "name" }])
    );
    // The others are told of it once, with what its sender is told.
    process.tend_at(1).await;
    let told = told_batches(&mut seat);
    assert_eq!(revisions(&told), [3]);
    assert_eq!(message_parts(&told[0]), message_parts(&again));

    // From memory, and after a restart.
    for process in [process, library.process()] {
        let answer = process.send(MEMBER_USER_ID, sent.clone()).await;
        let Ok(BatchAnswer::AlreadyConfirmed(answer)) = answer else {
            panic!("not known: {answer:?}");
        };
        assert_eq!(message_parts(&answer), message_parts(&again));
        assert!(told_batches(&mut seat).is_empty());
    }
    assert_eq!(library.server.database.contents().await, contents);
}

// AC: RT-04.7
#[tokio::test]
async fn rt_04_7_a_batch_that_another_server_took_is_answered_after_the_ones_before_it() {
    let library = Library::start("taken-elsewhere").await;
    let owner = library.owner_user_id.as_str();
    let (process, other_process) = (library.process(), library.process());
    let mut seat = process.join(owner, 1).await;
    let sent = sent_batch("second", 1, rename_diagram("Sent twice"));
    other_process
        .confirm(owner, sent_batch("first", 1, add_table("reading_rooms")))
        .await;
    other_process.confirm(owner, sent.clone()).await;

    let answer = process.send(owner, sent).await;

    let Ok(BatchAnswer::AlreadyConfirmed(answer)) = answer else {
        panic!("not known: {answer:?}");
    };
    assert_eq!(answer.revision, 3);
    assert_eq!(revisions(&told_batches(&mut seat)), [2, 3]);
}

// AC: RT-04.7
#[tokio::test]
async fn rt_04_7_a_sender_who_goes_between_storing_and_answering_stops_nothing() {
    let library = Library::start("sender-gone").await;
    let owner = library.owner_user_id.as_str();
    let (stored, go_on) = (Arc::new(Notify::new()), Arc::new(Notify::new()));
    let process = library.scripted_process(Script::HoldAnswer {
        stored: stored.clone(),
        go_on: go_on.clone(),
    });
    let mut seat = process.join(owner, 1).await;
    let sent = sent_batch("only", 1, add_table("reading_rooms"));
    tokio::select! {
        answer = process.send(owner, sent.clone()) => panic!("answered: {answer:?}"),
        () = stored.notified() => {}
    }
    assert!(told_batches(&mut seat).is_empty());
    go_on.notify_one();

    // Waits its turn behind the first one, which goes on without its sender.
    let again = process.send(owner, sent).await;
    let Ok(BatchAnswer::AlreadyConfirmed(again)) = again else {
        panic!("not known: {again:?}");
    };
    let told = told_batches(&mut seat);
    assert_eq!(revisions(&told), [2]);
    assert_eq!(message_parts(&told[0]), message_parts(&again));
    assert_eq!(library.stored().await, (2, library_after(&told)));
}

/// Sends the batches of one of two servers behind this revision, each until it is taken. Every fourth
/// one is typed code when the diagram has a text.
async fn send_from_one_side(
    process: &Process,
    user_id: &str,
    side: &str,
    mut base_revision: i64,
    has_text: bool,
) {
    for number in 0..BATCHES_OF_EACH_SERVER {
        let name = format!("{side}-{number}");
        let operations = match number % 3 {
            0 => add_table(&name),
            1 => rename_diagram(&name),
            _ => json!([{ "op": "layout.move",
                "moves": [{ "id": "books", "x": number, "y": 1.0 / 3.0 }] }]),
        };
        let typed = format!("Table \"typed-{name}\" {{\n  id int\n}}\n");
        loop {
            let sent = if has_text && number % 4 == 0 {
                sent_code(&name, base_revision, &typed)
            } else {
                sent_batch(&name, base_revision, operations.clone())
            };
            match process.send(user_id, sent).await {
                Ok(BatchAnswer::Confirmed(batch)) => {
                    base_revision = batch.revision;
                    break;
                }
                // The other server was faster five times.
                Ok(BatchAnswer::Refused(refused)) => {
                    assert_eq!(json!(refused.code), "conflict", "{refused:?}");
                    assert_eq!(refused.details, None);
                }
                answer => panic!("{name}: {answer:?}"),
            }
        }
    }
}

// AC: RT-04.9
#[tokio::test(flavor = "multi_thread")]
async fn rt_04_9_two_servers_give_each_revision_once_and_end_with_equal_documents() {
    let library = Library::start("two-servers").await;
    library.grant("edit").await;
    let owner = library.owner_user_id.as_str();
    let (left, right) = (library.process(), library.process());
    let mut left_seat = left.join(owner, 1).await;
    let mut right_seat = right.join(MEMBER_USER_ID, 1).await;

    tokio::join!(
        send_from_one_side(&left, owner, "left", 1, false),
        send_from_one_side(&right, MEMBER_USER_ID, "right", 1, false),
    );
    left.tend_at(30).await;
    right.tend_at(30).await;

    let told_left = told_batches(&mut left_seat);
    let told_right = told_batches(&mut right_seat);
    let last_revision = 1 + 2 * BATCHES_OF_EACH_SERVER;
    let every_revision: Vec<i64> = (2..=last_revision).collect();
    assert_eq!(revisions(&told_left), every_revision);
    assert_eq!(revisions(&told_right), every_revision);
    let batch_ids: HashSet<&str> = told_left
        .iter()
        .map(|batch| batch.batch_id.as_str())
        .collect();
    assert_eq!(batch_ids.len(), every_revision.len(), "each batch once");
    for (left_batch, right_batch) in told_left.iter().zip(&told_right) {
        assert_eq!(message_parts(left_batch), message_parts(right_batch));
    }

    let expected = library_after(&told_left);
    assert_eq!(library.stored().await, (last_revision, expected.clone()));
    // What each has in memory, compared with what the database gives without it. The left one wrote
    // its document first, so the right one's is compared with that.
    for (process, name) in [(&left, "last-left"), (&right, "last-right")] {
        let (revision, _) = library.stored().await;
        let sent = sent_batch(name, revision, add_table(name));
        process.confirm(owner, sent).await;
        let stored = library.stored().await;
        let in_memory = library.document_in_memory(process).await;
        assert_eq!(stored, (revision + 1, in_memory));
    }
}

// AC: RT-04.9
// AC: RT-06.6
#[tokio::test(flavor = "multi_thread")]
async fn rt_04_9_two_servers_take_typed_code_and_operations_for_one_text() {
    let library = Library::start("two-servers-code").await;
    library.grant("edit").await;
    let owner = library.owner_user_id.as_str();
    let (left, right) = (library.process(), library.process());
    let mut left_seat = left.join(owner, 1).await;
    let mut right_seat = right.join(MEMBER_USER_ID, 1).await;
    left.confirm(owner, sent_code("first", 1, "// Kept to the end\n"))
        .await;

    tokio::join!(
        send_from_one_side(&left, owner, "left", 2, true),
        send_from_one_side(&right, MEMBER_USER_ID, "right", 2, true),
    );
    left.tend_at(30).await;
    right.tend_at(30).await;

    let told_left = told_batches(&mut left_seat);
    let told_right = told_batches(&mut right_seat);
    let last_revision = 2 + 2 * BATCHES_OF_EACH_SERVER;
    let every_revision: Vec<i64> = (2..=last_revision).collect();
    assert_eq!(revisions(&told_left), every_revision);
    for (left_batch, right_batch) in told_left.iter().zip(&told_right) {
        assert_eq!(message_parts(left_batch), message_parts(right_batch));
    }
    let (revision, document) = library.stored().await;
    assert_eq!(revision, last_revision);
    assert_eq!(document, library_after(&told_left));

    let text = text_of(&document);
    assert_eq!(text.matches("// Kept to the end").count(), 1);
    for side in ["left", "right"] {
        for number in 0..BATCHES_OF_EACH_SERVER {
            let table = match number % 4 {
                0 => format!("Table \"typed-{side}-{number}\""),
                _ if number % 3 == 0 => format!("Table \"{side}-{number}\""),
                _ => continue,
            };
            assert_eq!(text.matches(&table).count(), 1, "{table}");
        }
    }
    // A server that has nothing in memory finds nothing in the text to write anew.
    let nothing = json!([{ "op": "settings.update", "set": {} }]);
    let batch = library
        .process()
        .confirm(owner, sent_batch("nothing", last_revision, nothing))
        .await;
    assert_eq!(json!(batch.content.code_changes), json!([]));
    assert!(!batch.content.is_code_written_again);
}

// AC: RT-04.9
#[tokio::test]
async fn rt_04_9_people_on_the_other_server_see_a_change_after_30_seconds() {
    let library = Library::start("other-server").await;
    let owner = library.owner_user_id.as_str();
    let (here, there) = (library.process(), library.process());
    let mut seat = there.join(owner, 1).await;
    here.confirm(owner, sent_batch("one", 1, add_table("reading_rooms")))
        .await;
    here.confirm(owner, sent_batch("two", 2, rename_diagram("Two")))
        .await;

    there.tend_at(29).await;
    assert!(told_batches(&mut seat).is_empty());
    there.tend_at(30).await;
    let mut told = told_batches(&mut seat);
    assert_eq!(revisions(&told), [2, 3]);

    // A batch there runs on what came from here, and one that has not come yet comes before it.
    here.confirm(owner, sent_batch("three", 3, rename_diagram("Three")))
        .await;
    let use_new_table = json!([{ "op": "table.update", "id": "reading_rooms",
        "set": { "comment": "From there" } }]);
    let batch = there
        .confirm(owner, sent_batch("four", 3, use_new_table))
        .await;
    assert_eq!(batch.revision, 5);
    told.extend(told_batches(&mut seat));
    assert_eq!(revisions(&told), [2, 3, 4, 5]);
    assert_eq!(library.stored().await, (5, library_after(&told)));
}

#[tokio::test]
async fn a_server_that_forgets_everything_after_each_batch_loses_none() {
    let library = Library::start("forgets").await;
    let owner = library.owner_user_id.as_str();
    let mut batches = Vec::new();
    for number in 1..=20 {
        // Some of them write the document before they stop.
        let process = library.process();
        let name = format!("table-{number}");
        let batch = process
            .confirm(owner, sent_batch(&name, number, add_table(&name)))
            .await;
        assert_eq!(batch.revision, number + 1);
        batches.push(batch);
        if number % 7 == 0 {
            process.service.write_documents().await;
            assert_eq!(library.document_revision().await, number + 1);
        }
    }
    assert_eq!(library.stored().await, (21, library_after(&batches)));
}

#[tokio::test]
async fn a_batch_that_is_not_stored_is_told_to_nobody_and_leaves_no_trace() {
    let library = Library::start("not-stored").await;
    let owner = library.owner_user_id.as_str();
    let process = library.scripted_process(Script::Fail);
    let mut seat = process.join(owner, 1).await;
    let failed = sent_batch("failed", 1, add_table("lost"));
    let answer = process.send(owner, failed.clone()).await;
    assert!(matches!(answer, Err(AppError::Internal(_))), "{answer:?}");
    assert!(told_batches(&mut seat).is_empty());

    let next = process
        .confirm(owner, sent_batch("next", 1, add_table("kept")))
        .await;
    assert_eq!(next.revision, 2);
    let (_, document) = library.stored().await;
    assert!(document.contains("\"kept\"") && !document.contains("\"lost\""));
    assert_eq!(library.document_in_memory(&process).await, document);
    // Sent again, it takes its place like any other.
    assert_eq!(process.confirm(owner, failed).await.revision, 3);
    assert_eq!(revisions(&told_batches(&mut seat)), [2, 3]);
}

#[tokio::test]
async fn a_refused_batch_says_why_and_who_and_changes_nothing() {
    let library = Library::start("refused").await;
    library.grant("edit").await;
    let owner = library.owner_user_id.as_str();
    let process = library.process();
    let mut seat = process.join(owner, 1).await;
    let delete_books = json!([{ "op": "table.delete", "id": "books" }]);
    process
        .confirm(MEMBER_USER_ID, sent_batch("delete", 1, delete_books))
        .await;
    let contents = library.server.database.contents().await;

    let change_books =
        json!([{ "op": "table.update", "id": "books", "set": { "comment": "Old" } }]);
    let refused = process
        .refuse(owner, sent_batch("change", 1, change_books))
        .await;
    let written = json!(refused);
    assert_eq!(written["batch_id"], "change");
    assert_eq!(written["code"], "not_found");
    assert_eq!(written["details"]["id"], "books");
    assert_eq!(written["details"]["user_id"], MEMBER_USER_ID);

    let nonsense = json!([{ "op": "no.such.operation" }]);
    let refused = process.refuse(owner, sent_batch("bad", 2, nonsense)).await;
    assert_eq!(json!(refused).pointer("/details/user_id"), None);
    let huge_number = SentBatch {
        change: SentChange::Operations {
            operations: RawValue::from_string("[1e999]".to_owned()).expect("JSON"),
            created_ids: Vec::new(),
        },
        ..sent_batch("huge", 2, json!([]))
    };
    let refused = process.refuse(owner, huge_number).await;
    assert_eq!(json!(refused.code), "invalid_request");

    assert_eq!(library.server.database.contents().await, contents);
    let batch = process
        .confirm(owner, sent_batch("next", 2, add_table("reading_rooms")))
        .await;
    assert_eq!(batch.revision, 3);
    assert_eq!(revisions(&told_batches(&mut seat)), [2, 3]);
}

#[tokio::test]
async fn a_batch_needs_edit_and_without_a_level_there_is_no_diagram() {
    let library = Library::start("levels").await;
    let process = library.process();
    let rename = || sent_batch("rename", 1, rename_diagram("Mine"));
    for diagram_id in [LIBRARY_ID, "no-such-diagram"] {
        let answer = process
            .service
            .accept(MEMBER_USER_ID, diagram_id, rename())
            .await;
        let joined = process.service.join(MEMBER_USER_ID, diagram_id, 1).await;
        let texts = [
            answer.map(|_| ()).map_err(|error| error.to_string()),
            joined.map(|_| ()).map_err(|error| error.to_string()),
        ];
        assert_eq!(texts[0], texts[1]);
        assert_eq!(
            texts[0],
            Err("not found: No diagram has this id.".to_owned())
        );
    }
    assert_eq!(process.open_diagrams.count(), 0);

    for level in ["view", "comment"] {
        library.grant(level).await;
        let refused = process.refuse(MEMBER_USER_ID, rename()).await;
        assert_eq!(json!(refused.code), "forbidden");
    }
    assert_eq!(library.stored().await.0, 1);

    library.grant("edit").await;
    process.confirm(MEMBER_USER_ID, rename()).await;
    // What was confirmed stays so, also for somebody who may only look by now.
    library.grant("view").await;
    let again = process.send(MEMBER_USER_ID, rename()).await;
    assert!(
        matches!(again, Ok(BatchAnswer::AlreadyConfirmed(_))),
        "{again:?}"
    );
}

#[tokio::test]
async fn joining_gives_what_is_missing_and_then_everything_once() {
    let library = Library::start("join").await;
    let owner = library.owner_user_id.as_str();
    let process = library.process();
    for number in 1..=3 {
        let name = format!("table-{number}");
        process
            .confirm(owner, sent_batch(&name, number, add_table(&name)))
            .await;
    }
    // From memory, and from the database after a restart.
    for process in [process, library.process()] {
        let mut late_seat = process.join(owner, 2).await;
        let mut seat = process.join(owner, 4).await;
        assert_eq!(late_seat.revision, 4);
        assert_eq!(revisions(&late_seat.missing_batches), [3, 4]);
        assert!(seat.missing_batches.is_empty());
        assert!(told_batches(&mut late_seat).is_empty());
        assert!(told_batches(&mut seat).is_empty());
        assert_eq!(process.open_diagrams.count(), 1);
        for unknown_revision in [-1, 0, 5] {
            let answer = process
                .service
                .join(owner, LIBRARY_ID, unknown_revision)
                .await;
            assert!(matches!(answer, Ok(JoinAnswer::ReloadNeeded)));
            let sent = sent_batch("unknown", unknown_revision, rename_diagram("Unknown"));
            let answer = process.send(owner, sent).await;
            assert!(matches!(answer, Ok(BatchAnswer::ReloadNeeded)));
        }
    }
}

#[tokio::test]
async fn a_change_that_no_batch_tells_asks_everybody_to_load_the_diagram_again() {
    let library = Library::start("reload").await;
    let owner = library.owner_user_id.as_str();
    let process = library.process();
    let mut seat = process.join(owner, 1).await;
    process
        .confirm(owner, sent_batch("before", 1, add_table("reading_rooms")))
        .await;
    library.server.save(2, LIBRARY_DOCUMENT).await;

    let stale = sent_batch("stale", 2, rename_diagram("Stale"));
    let answer = process.send(owner, stale).await;
    assert!(
        matches!(answer, Ok(BatchAnswer::ReloadNeeded)),
        "{answer:?}"
    );
    assert!(matches!(seat.events.try_recv(), Ok(LiveEvent::Batch(_))));
    assert!(matches!(
        seat.events.try_recv(),
        Ok(LiveEvent::ReloadNeeded)
    ));
    assert!(seat.events.recv().await.is_none(), "nothing follows");

    let mut seat = process.join(owner, 3).await;
    let batch = process
        .confirm(owner, sent_batch("after", 3, rename_diagram("After")))
        .await;
    assert_eq!(revisions(&told_batches(&mut seat)), [batch.revision]);
    let (revision, document) = library.stored().await;
    assert_eq!(revision, 4);
    assert!(!document.contains("reading_rooms"));
}

#[tokio::test]
async fn the_document_is_written_after_10_seconds_and_when_the_last_person_leaves() {
    let library = Library::start("written").await;
    let owner = library.owner_user_id.as_str();
    let process = library.process();
    let seat = process.join(owner, 1).await;
    process
        .confirm(owner, sent_batch("one", 1, add_table("one")))
        .await;
    process.clock.set(at(5));
    process
        .confirm(owner, sent_batch("two", 2, add_table("two")))
        .await;
    process.tend_at(9).await;
    assert_eq!(library.document_revision().await, 1);
    process.tend_at(10).await;
    assert_eq!(library.document_revision().await, 3);
    let written = library
        .server
        .database
        .text("SELECT document FROM diagram_documents", &[])
        .await;
    assert_eq!(library.stored().await, (3, written));

    process
        .confirm(owner, sent_batch("three", 3, add_table("three")))
        .await;
    process.tend_at(11).await;
    assert_eq!(library.document_revision().await, 3);
    assert_eq!(process.open_diagrams.count(), 1);
    drop(seat);
    process.tend_at(12).await;
    assert_eq!(library.document_revision().await, 4);
    assert_eq!(process.open_diagrams.count(), 0);
}
