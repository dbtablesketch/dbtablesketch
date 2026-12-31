//! What of a diagram and its people never leaves the server for a provider (AI-06.2), and what of a chat
//! never stays on it (AI-09.2), for both kinds of provider, over the real router, a provider inside the
//! test and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). Every
//! log line at `trace` is captured from every thread.

mod common;

use axum::http::StatusCode;
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::features::assistant::provider::AnswerEnd;
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use dbtablesketch_server::logging::{REQUEST_LOG_TARGET, log_subscriber};
use serde_json::{Value, json};

use common::assistant_answers::{
    AskingServer, OpenAnswer, ended_event, failure_codes, refusal_of, text_event,
};
use common::captured_logs::CapturedLogs;
use common::discussion_steps::{numbered_id, start_thread};
use common::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use common::proposal_steps::add_proposal_with_patch;
use common::provider_answers::{
    AnswerWriter, block_delta, block_start, block_stop, completion_chunk, error_body,
};
use common::provider_questions::http_client;
use common::sharing_server::{
    LIBRARY_DOCUMENT, LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL, OWNER_NAME, SharingServer,
};
use common::team_requests::{COLLEAGUE_USER_ID, TOKEN_HASH, start_with_colleagues};
use common::team_server::MEMBER_USER_ID;

/// The position of the table `books` in the library.
const BOOKS_POSITION: usize = 1;

const SAMPLE_VALUE: &str = "A title in a sample row";
const OLD_TABLE_NAME: &str = "books_as_they_were_called_before";
const VERSION_NAME: &str = "Before the move to the harbor";
const VERSION_NOTE: &str = "Kept for the audit in spring";
const DISCUSSION_TEXT: &str = "Does anybody still lend these out?";
const PROPOSAL_TITLE: &str = "Lend out the harbor maps too";
const PROPOSAL_MESSAGE: &str = "The harbor branch has asked for them twice.";
const PROPOSED_TABLE_NAME: &str = "harbor_maps";
const PRIVATE_TEAM_NAME: &str = "Harbor branch planning";

/// The library with another name for its table of books, and with this sample row in it.
fn library_with(table_name: &str, sample_value: Option<&str>) -> String {
    let mut document: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON");
    let books = &mut document["schema"]["tables"][BOOKS_POSITION];
    assert_eq!(books["name"], "books");
    books["name"] = json!(table_name);
    if let Some(sample_value) = sample_value {
        let title_column_id = books["columns"][1]["id"].clone();
        books["records"] = json!({ "columns": [title_column_id], "rows": [[sample_value]] });
    }
    document.to_string()
}

/// The library in a team, with a version, a discussion, a proposal, sample rows and a link, and every text and
/// id of these that no provider may get. The ids are the diagram's own, people's and those of what they wrote.
async fn library_with_everything_around_it() -> (SharingServer, Vec<String>) {
    let team_server = start_with_colleagues("assistant-privacy").await;
    let thread_id = numbered_id(0x901);
    let message_id = numbered_id(0x902);

    let server = &team_server.server;
    server.save(1, &library_with(OLD_TABLE_NAME, None)).await;
    let version_id = server.tag_version(VERSION_NAME, VERSION_NOTE, 2).await;
    server
        .save(2, &library_with("books", Some(SAMPLE_VALUE)))
        .await;
    let started = start_thread(
        server,
        &server.owner_token,
        &thread_id,
        &message_id,
        &json!({ "kind": "diagram" }),
        DISCUSSION_TEXT,
    )
    .await;
    assert_eq!(started.status, StatusCode::CREATED);
    let proposal_id = numbered_id(0x903);
    let proposed =
        json!([{ "op": "table.add", "table": { "id": "maps", "name": PROPOSED_TABLE_NAME } }]);
    add_proposal_with_patch(server, &proposal_id, PROPOSAL_TITLE, &proposed.to_string()).await;
    let changed = server
        .database
        .execute(
            "UPDATE proposals SET message = ?, sent_by = ? WHERE id = ?",
            &[PROPOSAL_MESSAGE, MEMBER_USER_ID, &proposal_id],
        )
        .await;
    assert_eq!(changed, 1);
    let share_id = server.make_public().await;
    team_server
        .change(
            "UPDATE teams SET name = ? WHERE id = ?",
            &[PRIVATE_TEAM_NAME, &team_server.team_id],
        )
        .await;
    team_server.move_library_into_team().await;

    let known_texts = [
        SAMPLE_VALUE,
        OLD_TABLE_NAME,
        VERSION_NAME,
        VERSION_NOTE,
        DISCUSSION_TEXT,
        PROPOSAL_TITLE,
        PROPOSAL_MESSAGE,
        PROPOSED_TABLE_NAME,
        PRIVATE_TEAM_NAME,
        OWNER_NAME,
        OWNER_EMAIL,
        "Grace Hopper",
        MEMBER_EMAIL,
        "Mary Shaw",
        "mary@example.com",
        "invited@example.com",
        LIBRARY_ID,
        MEMBER_USER_ID,
        COLLEAGUE_USER_ID,
        "Schema script",
        TOKEN_HASH,
    ]
    .map(str::to_owned);
    let mut private_texts = known_texts.to_vec();
    private_texts.extend([
        version_id,
        thread_id,
        message_id,
        proposal_id,
        share_id,
        team_server.team_id.clone(),
        team_server.owner_user_id.clone(),
    ]);
    (team_server.server, private_texts)
}

// AC: AI-06.2
#[tokio::test]
async fn ai_06_2_a_provider_gets_nothing_of_what_is_around_a_schema() {
    for kind in ProviderKind::ALL {
        let (server, private_texts) = library_with_everything_around_it().await;
        let tables = format!("{:?}", server.database.contents().await);
        for private_text in &private_texts {
            assert!(tables.contains(private_text), "stored: {private_text}");
        }

        // The model reads the table with the sample row, and is told what was wrong with its patch.
        let read_books = json!({ "names": ["books"] }).to_string();
        let misfit = json!({ "version": 1, "ops": [{ "op": "table.delete", "id": "no-table" }] });
        let mut reading_answer = AnswerWriter::new(kind)
            .call("call_0", "read_tables", &[&read_books])
            .call("call_1", "suggest_changes", &[&misfit.to_string()])
            .end(AnswerEnd::ToolsCalled);
        let mut last_answer = AnswerWriter::new(kind)
            .text("They have a title.")
            .end(AnswerEnd::Finished);
        let provider = FakeAssistantProvider::start([
            FakeAnswer::stream(&reading_answer.take()),
            FakeAnswer::stream(&last_answer.take()),
        ])
        .await;
        let server = AskingServer::on(server, kind, provider, http_client()).await;
        let mut question = server.question();
        question["selected_table_ids"] = json!(["books"]);
        // A review has the counts and the issues too.
        question["is_review"] = json!(true);
        let owner_token = server.live.server.owner_token.as_str();
        let response = server.ask_with(&question, Some(owner_token)).await;
        let events = OpenAnswer::of(response).rest().await;
        assert!(events.contains(&text_event("They have a title.")));
        assert!(failure_codes(&events).is_empty(), "{kind:?}");

        let requests = server.provider.questions();
        assert_eq!(requests.len(), 2, "{kind:?}");
        for request in requests {
            let sent = format!(
                "{} {} {:?} {}",
                request.method, request.path, request.headers, request.body
            );
            assert!(sent.contains("- table books: `books`"), "it has the schema");
            assert!(sent.contains("Names of tables: "), "it has the counts");
            for private_text in &private_texts {
                assert!(!sent.contains(private_text), "{kind:?} got {private_text}");
            }
            assert!(!sent.contains(owner_token), "{kind:?} got the session");
        }
    }
}

const EARLIER_QUESTION: &str = "Where do the harbor ferries belong?";
const EARLIER_ANSWER: &str = "The ferries belong beside the piers.";
const QUESTION: &str = "Add the lighthouse keepers, please.";
const THOUGHT: &str = "The person seems to run a lighthouse.";
const ANSWER: &str = "Every lighthouse gets its keepers.";
const SUGGESTED_TABLE: &str = "lighthouse_keepers";
const MISFIT_ID: &str = "id_of_no_lighthouse";
const FINDING_TITLE: &str = "Nobody keeps the foghorn";
const FINDING_REASON: &str = "A foghorn without a keeper stays silent.";
const CUT_OFF_WORDS: &str = "And then the lamps are";
const CONTINUING: &str = "Go on about the lamps.";
const LAST_WORDS: &str = "The lamps are lit at dusk.";
const REFUSED_QUESTION: &str = "A question about seagulls that nobody answers";
const PROVIDER_WORDS: &str = "Your organization of seagulls may not do this.";

/// Every text of a chat, of both sides. No log line and no table may hold one.
const CHAT_TEXTS: [&str; 14] = [
    EARLIER_QUESTION,
    EARLIER_ANSWER,
    QUESTION,
    THOUGHT,
    ANSWER,
    SUGGESTED_TABLE,
    MISFIT_ID,
    FINDING_TITLE,
    FINDING_REASON,
    CUT_OFF_WORDS,
    CONTINUING,
    LAST_WORDS,
    REFUSED_QUESTION,
    PROVIDER_WORDS,
];

/// What a model thought, in the events of its kind. Servers of the first kind that show it use a field
/// of their own, which is passed over.
fn thinking_events(kind: ProviderKind) -> String {
    match kind {
        ProviderKind::OpenaiCompatible => {
            completion_chunk(json!({ "reasoning_content": THOUGHT }), None)
        }
        ProviderKind::Anthropic => [
            block_start(
                0,
                json!({ "type": "thinking", "thinking": "", "signature": "" }),
            ),
            block_delta(0, json!({ "type": "thinking_delta", "thinking": THOUGHT })),
            block_delta(
                0,
                json!({ "type": "signature_delta", "signature": "EqQBCgIYAhIM" }),
            ),
            block_stop(0),
        ]
        .concat(),
    }
}

fn patch(operation: &Value) -> String {
    json!({ "version": 1, "ops": [operation] }).to_string()
}

/// What the provider says in the chat: an answer with everything one can have, which is cut off, one
/// that goes on with it, and an error.
fn answers_of_a_chat(kind: ProviderKind) -> Vec<FakeAnswer> {
    let finding = json!({ "findings": [{
        "title": FINDING_TITLE,
        "reason": FINDING_REASON,
        "tables": ["books"],
    }] });
    let suggested_table = json!({ "op": "table.add", "table": {
        "id": "new_keepers",
        "name": SUGGESTED_TABLE,
    } });
    let misfit = json!({ "op": "table.delete", "id": MISFIT_ID });
    let mut whole_answer = AnswerWriter::new(kind)
        .raw(&thinking_events(kind))
        .text(ANSWER)
        .call("call_0", "report_findings", &[&finding.to_string()])
        .call("call_1", "suggest_changes", &[&patch(&suggested_table)])
        .call("call_2", "suggest_changes", &[&patch(&misfit)])
        .end(AnswerEnd::ToolsCalled);
    let mut cut_off_answer = AnswerWriter::new(kind)
        .text(CUT_OFF_WORDS)
        .end(AnswerEnd::CutOff);
    let mut last_answer = AnswerWriter::new(kind)
        .text(LAST_WORDS)
        .end(AnswerEnd::Finished);
    let error = error_body(kind, "invalid_request_error", None, PROVIDER_WORDS);
    vec![
        FakeAnswer::stream(&whole_answer.take()),
        FakeAnswer::stream(&cut_off_answer.take()),
        FakeAnswer::stream(&last_answer.take()),
        FakeAnswer::json(400, &error),
    ]
}

fn event_types(events: &[Value]) -> Vec<&str> {
    events
        .iter()
        .map(|event| event["type"].as_str().expect("an event has a type"))
        .collect()
}

// AC: AI-09.2
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn ai_09_2_no_table_and_no_log_line_holds_anything_of_a_chat() {
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary that sets one, so it owns the process-wide subscriber.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");

    for kind in ProviderKind::ALL {
        let server =
            AskingServer::start_as("chat-kept-nowhere", kind, answers_of_a_chat(kind)).await;
        let owner_token = server.live.server.owner_token.as_str();
        let person = |text: &str| json!({ "author": "person", "text": text });
        let assistant = |text: &str| json!({ "author": "assistant", "text": text });

        let mut question = server.question();
        question["messages"] = json!([
            person(EARLIER_QUESTION),
            assistant(EARLIER_ANSWER),
            person(QUESTION),
        ]);
        let response = server.ask_with(&question, Some(owner_token)).await;
        let first_events = OpenAnswer::of(response).rest().await;
        assert_eq!(
            event_types(&first_events),
            [
                "text",
                "findings",
                "part",
                "text",
                "text",
                "suggestion",
                "left_out",
                "cut_off",
                "ended"
            ],
            "{kind:?}"
        );

        // Continue, which sends the suggestion back.
        let mut continuing = question.clone();
        continuing["messages"] = json!([person(QUESTION), assistant(ANSWER), person(CONTINUING)]);
        continuing["suggested_ops"] = first_events[5]["ops"].clone();
        let response = server.ask_with(&continuing, Some(owner_token)).await;
        let next_events = OpenAnswer::of(response).rest().await;
        assert!(next_events.contains(&text_event(LAST_WORDS)), "{kind:?}");
        assert!(failure_codes(&next_events).is_empty(), "{kind:?}");

        // A question that fails at the provider, and three that are refused here.
        let response = server.ask_with(&question, Some(owner_token)).await;
        let failed_events = OpenAnswer::of(response).rest().await;
        assert_eq!(
            failure_codes(&failed_events),
            ["assistant_request_refused"],
            "{kind:?}"
        );
        assert_eq!(failed_events.last(), Some(&ended_event()));
        assert!(!json!(failed_events).to_string().contains(PROVIDER_WORDS));
        let mut misfit = continuing.clone();
        misfit["suggested_ops"] = json!([{ "op": "table.delete", "id": MISFIT_ID }]);
        let mut too_long = question.clone();
        too_long["messages"] = json!([person(&REFUSED_QUESTION.repeat(300))]);
        for (refused, status) in [
            (json!(REFUSED_QUESTION), StatusCode::BAD_REQUEST),
            (misfit, StatusCode::UNPROCESSABLE_ENTITY),
            (too_long, StatusCode::UNPROCESSABLE_ENTITY),
        ] {
            let response = server.ask_with(&refused, Some(owner_token)).await;
            assert_eq!(refusal_of(response).await.0, status, "{kind:?}");
        }

        // All of it went over this server.
        let requests = server.provider.questions();
        assert_eq!(requests.len(), 4, "{kind:?}");
        let mut said = json!([first_events, next_events]).to_string();
        for request in &requests {
            said.push_str(&request.body.to_string());
        }
        // The rest is what a provider says to nobody but the server, and what was refused.
        for text in &CHAT_TEXTS[..12] {
            let is_dropped = *text == THOUGHT && kind == ProviderKind::OpenaiCompatible;
            assert!(is_dropped || said.contains(text), "{kind:?} said {text}");
        }

        let contents = server.live.server.database.contents().await;
        assert_eq!(contents["assistant_usage"].len(), 1, "it was counted");
        let failure_code = server.last_failure_code().await;
        assert_eq!(failure_code.as_deref(), Some("assistant_request_refused"));
        for (table_name, rows) in &contents {
            let rows = rows.join("\n");
            for text in CHAT_TEXTS {
                assert!(!rows.contains(text), "{table_name} holds {text}");
            }
        }
    }

    let logs = captured_logs.lines_with("").join("\n");
    assert!(logs.contains(REQUEST_LOG_TARGET), "requests are captured");
    assert!(
        logs.contains("TRACE") || logs.contains("DEBUG"),
        "the capture runs below info"
    );
    for text in CHAT_TEXTS {
        assert!(!logs.contains(text), "a log line holds {text}");
    }
}
