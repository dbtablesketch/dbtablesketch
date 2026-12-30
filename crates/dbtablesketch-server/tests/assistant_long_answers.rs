//! Answers that are long (AI-03.4 to AI-03.6): a schema of 200 tables in ten parts, an answer that was
//! cut off anywhere, and one that goes on with what was kept, over the real adapters and a provider
//! inside the test. Those with a server have a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use std::collections::BTreeSet;

use axum::http::StatusCode;
use dbtablesketch_server::features::assistant::provider::{AnswerEnd, AnswerEvent};
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use dbtablesketch_server::features::assistant::suggestion::{
    LARGEST_SUGGESTION_BYTES, MOST_ADDED_TABLES,
};
use dbtablesketch_server::features::assistant::tools::{
    QuestionTools, READ_TABLES, SUGGEST_CHANGES,
};
use serde_json::{Value, json};

use common::assistant_answers::{
    AskingServer, OpenAnswer, ended_event, failure_codes, refusal_of, text_event,
};
use common::assistant_steps::{
    LIBRARY_DIAGRAM, answer_to_call, document_after, marked_json, suggest, suggested_operations,
    tools_for,
};
use common::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use common::provider_answers::{AnswerWriter, error_body};
use common::provider_questions::{ask_with, ended, http_client, read_answer};
use common::v1_diagrams::read_repository_json;

const PART_COUNT: usize = 10;
const TABLES_OF_A_PART: usize = 20;

/// Where the fixture is cut: after every so many characters.
const CUT_STEP: usize = 1_000;

/// How the arguments of a call are divided.
const PIECE_CHARACTERS: usize = 500;

fn patch(operations: &Value) -> String {
    json!({ "version": 1, "ops": operations }).to_string()
}

fn add_table(name: &str) -> Value {
    json!({ "op": "table.add", "table": { "id": format!("new_{name}"), "name": name } })
}

fn column(id: &str, name: &str, is_primary_key: bool) -> Value {
    json!({
        "id": id,
        "name": name,
        "type": { "name": "bigint", "params": [], "array_dims": 0 },
        "nullable": false,
        "primary_key": is_primary_key,
    })
}

/// The arguments of ten calls that make a schema of 200 tables, each of which refers to the one before
/// it, also when that one came with another part.
fn parts_of_200_tables() -> Vec<String> {
    (0..PART_COUNT)
        .map(|part| {
            let first = part * TABLES_OF_A_PART;
            let operations = (first..first + TABLES_OF_A_PART).flat_map(|number| {
                let id = format!("new_table_{number}");
                let columns = json!([
                    column(&format!("{id}_id"), "id", true),
                    column(&format!("{id}_before"), "before_id", false),
                ]);
                let table = json!({
                    "op": "table.add",
                    "table": { "id": id, "name": format!("table_{number}"), "columns": columns },
                });
                let relationship = number.checked_sub(1).map(|before| {
                    json!({ "op": "relationship.add", "relationship": {
                        "id": format!("new_link_{number}"),
                        "name": format!("link_{number}"),
                        "kind": "many_to_one",
                        "from": { "table_id": id, "column_ids": [format!("{id}_before")] },
                        "to": {
                            "table_id": format!("new_table_{before}"),
                            "column_ids": [format!("new_table_{before}_id")],
                        },
                    } })
                });
                std::iter::once(table).chain(relationship)
            });
            patch(&operations.collect())
        })
        .collect()
}

fn in_pieces(arguments: &str) -> Vec<&str> {
    arguments
        .as_bytes()
        .chunks(PIECE_CHARACTERS)
        .map(|piece| std::str::from_utf8(piece).expect("the fixture is ASCII"))
        .collect()
}

/// An answer with these calls of `suggest_changes`, each whole.
fn suggesting(kind: ProviderKind, parts: &[String]) -> AnswerWriter {
    let writer = AnswerWriter::new(kind).text("I add them.");
    parts
        .iter()
        .enumerate()
        .fold(writer, |writer, (number, part)| {
            writer.call(&format!("call_{number}"), SUGGEST_CHANGES, &in_pieces(part))
        })
}

/// The arguments of the calls among these events.
fn arguments_of_calls(events: &[AnswerEvent]) -> Vec<&str> {
    events
        .iter()
        .filter_map(|event| match event {
            AnswerEvent::ToolCall(call) => Some(call.arguments.as_str()),
            _ => None,
        })
        .collect()
}

fn table_names(document: &Value) -> Vec<&str> {
    let tables = document["schema"]["tables"].as_array().expect("tables");
    tables
        .iter()
        .map(|table| table["name"].as_str().expect("a name"))
        .collect()
}

fn types_of(events: &[Value]) -> Vec<&str> {
    events
        .iter()
        .map(|event| event["type"].as_str().expect("an event has a type"))
        .collect()
}

fn suggestion_of(events: &[Value]) -> &Value {
    events
        .iter()
        .find(|event| event["type"] == "suggestion")
        .expect("a suggestion")
}

fn operations_of(suggestion: &Value) -> &[Value] {
    suggestion["ops"].as_array().expect("operations")
}

// AC: AI-03.4
#[tokio::test]
async fn ai_03_4_200_tables_in_ten_parts_are_all_there_once() {
    let parts = parts_of_200_tables();
    let finished = |kind| {
        let mut writer = AnswerWriter::new(kind)
            .text("All are new.")
            .end(AnswerEnd::Finished);
        FakeAnswer::stream(&writer.take())
    };
    let answer_with = |kind, parts: &[String]| {
        let mut writer = suggesting(kind, parts).end(AnswerEnd::ToolsCalled);
        FakeAnswer::stream(&writer.take())
    };
    // A turn for each part, and all parts in one turn.
    let kind = ProviderKind::OpenaiCompatible;
    let mut one_by_one: Vec<FakeAnswer> = parts
        .iter()
        .map(|part| answer_with(kind, std::slice::from_ref(part)))
        .collect();
    one_by_one.push(finished(kind));
    let kind = ProviderKind::Anthropic;
    let together = vec![answer_with(kind, &parts), finished(kind)];
    for (test_name, kind, answers) in [
        ("long-turns", ProviderKind::OpenaiCompatible, one_by_one),
        ("long-together", ProviderKind::Anthropic, together),
    ] {
        let server = AskingServer::start_as(test_name, kind, answers).await;
        let events = server.owner_asks().await.rest().await;

        let counts: Vec<(&Value, &Value)> = events
            .iter()
            .filter(|event| event["type"] == "part")
            .map(|event| (&event["part_count"], &event["added_table_count"]))
            .collect();
        assert_eq!(counts.len(), PART_COUNT, "{test_name}");
        for (position, (part_count, added_table_count)) in counts.into_iter().enumerate() {
            assert_eq!(*part_count, position + 1);
            assert_eq!(*added_table_count, (position + 1) * TABLES_OF_A_PART);
        }
        let suggestions = types_of(&events)
            .into_iter()
            .filter(|event_type| *event_type == "suggestion");
        assert_eq!(suggestions.count(), 1, "all parts are one");
        assert!(failure_codes(&events).is_empty());
        let suggestion = suggestion_of(&events);
        assert_eq!(suggestion["added_table_count"], 200);

        let (_, stored) = server.live.stored().await;
        let after = document_after(&stored, operations_of(suggestion));
        let names = table_names(&after);
        assert_eq!(names.len(), table_names(&stored).len() + 200);
        let distinct_names: BTreeSet<&str> = names.into_iter().collect();
        for number in 0..200 {
            assert!(distinct_names.contains(format!("table_{number}").as_str()));
        }
    }
}

// AC: AI-03.5
#[tokio::test]
async fn ai_03_5_an_answer_cut_at_every_1000th_character_gives_its_whole_parts_only() {
    let parts = parts_of_200_tables();
    let character_count: usize = parts.iter().map(String::len).sum();
    let mut seen_part_counts = BTreeSet::new();
    for kind in ProviderKind::ALL {
        // The model reached its longest answer.
        for cut in (CUT_STEP..character_count).step_by(CUT_STEP) {
            let mut left = cut;
            let whole_count = parts
                .iter()
                .take_while(|part| {
                    let is_whole = part.len() <= left;
                    if is_whole {
                        left -= part.len();
                    }
                    is_whole
                })
                .count();
            let mut writer = suggesting(kind, &parts[..whole_count]);
            if left > 0 {
                let begun = &parts[whole_count][..left];
                writer = writer.call("call_cut", SUGGEST_CHANGES, &in_pieces(begun));
            }
            let stream = writer.end(AnswerEnd::CutOff).take();

            let provider = FakeAssistantProvider::start([FakeAnswer::stream(&stream)]).await;
            let answer = ask_with(http_client(), kind, &provider).await;
            let (events, failure) = read_answer(answer.expect("the answer begins")).await;

            assert_eq!(failure, None, "{kind:?} at {cut}");
            assert_eq!(
                arguments_of_calls(&events),
                parts[..whole_count],
                "{kind:?} at {cut}"
            );
            assert_eq!(events.last(), Some(&ended(AnswerEnd::CutOff)));
            seen_part_counts.insert(whole_count);
        }

        // The connection broke, which can be in the middle of an event.
        let stream = suggesting(kind, &parts).end(AnswerEnd::ToolsCalled).take();
        for cut in (CUT_STEP..stream.len()).step_by(CUT_STEP) {
            let broken = FakeAnswer::stream(&stream[..cut]).then_break_off();
            let provider = FakeAssistantProvider::start([broken]).await;
            let answer = ask_with(http_client(), kind, &provider).await;
            let (events, failure) = read_answer(answer.expect("the answer begins")).await;
            let calls = arguments_of_calls(&events);
            assert_eq!(calls, parts[..calls.len()], "{kind:?} at {cut}");
            assert!(
                failure.is_some() || calls.len() == PART_COUNT,
                "{kind:?} at {cut}"
            );
        }
    }
    let every_count_below_ten: BTreeSet<usize> = (0..PART_COUNT).collect();
    assert_eq!(seen_part_counts, every_count_below_ten);

    // Whichever of these parts came, they are offered, and nothing else is.
    let library = read_repository_json(LIBRARY_DIAGRAM);
    let mut tools = tools_for(&library);
    assert!(suggested_operations(&tools).await.is_none());
    for (position, part) in parts.iter().enumerate() {
        answer_to_call(&mut tools, SUGGEST_CHANGES, part).await;
        let suggestion = tools.suggestion().finish().await;
        let suggestion = suggestion.expect("the server does not fail");
        let added_table_count = suggestion.expect("a suggestion").added_table_count;
        assert_eq!(added_table_count, (position + 1) * TABLES_OF_A_PART);
    }
}

/// What a fake answer has where the id of a kept table belongs.
const KEPT_TABLE_ID: &str = "the-id-of-publishers";

/// The id of the table `publishers` in the last message of a request, of either kind.
fn id_of_publishers(body: &Value) -> String {
    let messages = body["messages"].as_array().expect("messages");
    let last_message = messages.last().expect("a message")["content"]
        .as_str()
        .expect("a text");
    let (_, behind) = last_message
        .split_once("- table publishers: `")
        .expect("the model is told the table that was kept");
    let (id, _) = behind.split_once('`').expect("the whole id");
    id.to_owned()
}

/// The question of somebody who chose Continue after this answer.
fn continuing(server: &AskingServer, suggested_operations: &[Value]) -> Value {
    let mut question = server.question();
    question["messages"] = json!([
        { "author": "person", "text": "Add publishers and awards." },
        { "author": "assistant", "text": "I add them." },
        { "author": "person", "text": "Continue" },
    ]);
    question["suggested_ops"] = json!(suggested_operations);
    question
}

// AC: AI-03.5
#[tokio::test]
async fn ai_03_5_continue_asks_for_the_rest_and_uses_what_was_kept() {
    for kind in ProviderKind::ALL {
        let first_part = patch(&json!([add_table("publishers")]));
        let cut_part = patch(&json!([add_table("awards")]));
        let mut cut_answer = suggesting(kind, &[first_part])
            .call("call_cut", SUGGEST_CHANGES, &[&cut_part[..40]])
            .end(AnswerEnd::CutOff);
        let rest = patch(&json!([
            add_table("awards"),
            { "op": "table.update", "id": KEPT_TABLE_ID, "set": { "comment": "Who prints" } },
        ]));
        let mut rest_answer = AnswerWriter::new(kind)
            .call("call_1", SUGGEST_CHANGES, &[&rest])
            .end(AnswerEnd::ToolsCalled);
        let mut last_answer = AnswerWriter::new(kind)
            .text("Both are there.")
            .end(AnswerEnd::Finished);
        let server = AskingServer::start_as(
            "continue",
            kind,
            [
                FakeAnswer::stream(&cut_answer.take()),
                FakeAnswer::stream(&rest_answer.take()).filling_in(KEPT_TABLE_ID, id_of_publishers),
                FakeAnswer::stream(&last_answer.take()),
            ],
        )
        .await;

        let events = server.owner_asks().await.rest().await;
        assert_eq!(
            types_of(&events),
            ["text", "part", "suggestion", "cut_off", "ended"],
            "{kind:?}"
        );
        let first_suggestion = suggestion_of(&events);
        assert_eq!(first_suggestion["added_table_count"], 1);

        let question = continuing(&server, operations_of(first_suggestion));
        let owner_token = server.live.server.owner_token.as_str();
        let response = server.ask_with(&question, Some(owner_token)).await;
        let events = OpenAnswer::of(response).rest().await;
        assert_eq!(events[0]["type"], "part", "{kind:?}");
        assert_eq!(events[0]["part_count"], 2, "what came back is one part");
        assert_eq!(events[0]["added_table_count"], 2);
        let new_operations = events[0]["ops"].as_array().map(Vec::len);
        assert_eq!(new_operations, Some(2), "what came back is not sent again");
        assert_eq!(events[1], text_event("Both are there."));
        assert_eq!(types_of(&events[2..]), ["suggestion", "ended"], "{kind:?}");

        // One suggestion with all of it, for the diagram as it is stored.
        let (_, stored) = server.live.stored().await;
        let operations = operations_of(suggestion_of(&events));
        let after = document_after(&stored, operations);
        let mut names = table_names(&stored);
        names.extend(["publishers", "awards"]);
        assert_eq!(table_names(&after), names);
        let tables = after["schema"]["tables"].as_array().expect("tables");
        let publishers = &tables[tables.len() - 2];
        assert_eq!(publishers["comment"], "Who prints");
        for table in &tables[tables.len() - 2..] {
            let id = table["id"].as_str().expect("an id");
            assert!(
                after["layout"]["tables"][id].is_object(),
                "{id} has a place"
            );
        }

        let questions = server.provider.questions();
        let texts: Vec<String> = questions
            .iter()
            .map(|question| question.body["messages"].to_string())
            .collect();
        assert!(!texts[0].contains("you go on with it now"));
        assert!(texts[1].contains("you go on with it now"));
    }
}

// AC: AI-03.5
#[tokio::test]
async fn ai_03_5_what_was_kept_stays_when_the_rest_never_comes() {
    let kind = ProviderKind::OpenaiCompatible;
    let error = error_body(
        kind,
        "invalid_request_error",
        Some("invalid_api_key"),
        "No.",
    );
    let server = AskingServer::start("continue-failed", [FakeAnswer::json(401, &error)]).await;
    // More than the body of a question without parts may have.
    let comment = "a".repeat(3 * 1024 * 1024);
    let mut operation = add_table("publishers");
    operation["table"]["comment"] = json!(comment);
    let question = continuing(&server, &[operation]);
    let owner_token = server.live.server.owner_token.as_str();
    let response = server.ask_with(&question, Some(owner_token)).await;
    let events = OpenAnswer::of(response).rest().await;
    assert_eq!(types_of(&events), ["suggestion", "failed", "ended"]);
    assert_eq!(failure_codes(&events), ["assistant_key_refused"]);
    assert_eq!(suggestion_of(&events)["added_table_count"], 1);
    assert_eq!(events.last(), Some(&ended_event()));
}

// AC: AI-03.5, AI-05.4
#[tokio::test]
async fn ai_03_5_parts_from_the_browser_are_trusted_in_nothing() {
    let server = AskingServer::start("continue-refused", []).await;
    let owner_token = server.live.server.owner_token.as_str();
    let (_, stored) = server.live.stored().await;
    let taken_id = stored["schema"]["tables"][0]["id"].clone();
    for operations in [
        json!([1]),
        json!([{}]),
        json!([{ "op": "table.delete", "id": "no-such-table" }]),
        json!([{ "op": "table.add", "table": { "id": taken_id, "name": "again" } }]),
        json!([add_table("publishers"), { "op": "diagram.update", "set": { "name": "Mine" } }]),
        json!([{ "op": "document.replace", "document": stored }]),
    ] {
        let question = continuing(&server, operations.as_array().expect("operations"));
        let refused = server.ask_with(&question, Some(owner_token)).await;
        let expected = (
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_fields".to_owned(),
        );
        assert_eq!(refusal_of(refused).await, expected);
    }
    let mut no_list = server.question();
    no_list["suggested_ops"] = json!("ops");
    let refused = server.ask_with(&no_list, Some(owner_token)).await;
    let expected = (StatusCode::BAD_REQUEST, "invalid_json".to_owned());
    assert_eq!(refusal_of(refused).await, expected);

    assert!(server.provider.questions().is_empty());
    assert_eq!(server.live.state().open_answers.count(), 0);
    assert_eq!(server.live.stored().await.1, stored);
}

/// The tools of an answer that goes on with these operations.
async fn tools_going_on_after(operations: Vec<Value>) -> QuestionTools {
    let mut tools = tools_for(&read_repository_json(LIBRARY_DIAGRAM));
    let kept = tools.go_on_after(operations).await;
    let kept = kept.expect("the server does not fail");
    assert!(kept.is_ok(), "the parts fit");
    tools
}

// AC: AI-03.6
#[tokio::test]
async fn ai_03_6_parts_that_came_back_count_for_the_bounds() {
    let most_tables = (0..MOST_ADDED_TABLES).map(|number| add_table(&format!("table_{number}")));
    let mut tools = tools_going_on_after(most_tables.collect()).await;
    let one_more = suggest(&mut tools, &json!([add_table("one_more")])).await;
    let message = marked_json(&one_more)["message"].to_string();
    assert!(message.contains("at most 500 tables"), "{message}");

    let with_comment = |letter: &str| {
        let comment = letter.repeat(LARGEST_SUGGESTION_BYTES / 2);
        json!({ "op": "table.update", "id": "table-books", "set": { "comment": comment } })
    };
    let mut tools = tools_going_on_after(vec![with_comment("a")]).await;
    let too_large = suggest(&mut tools, &json!([with_comment("b")])).await;
    assert_eq!(
        marked_json(&too_large)["message"],
        "All changes together are larger than 10 MB."
    );
}

// AC: AI-03.5
#[tokio::test]
async fn ai_03_5_the_model_reads_the_tables_it_made_before() {
    let mut tools = tools_going_on_after(vec![add_table("publishers")]).await;
    let names = json!({ "names": ["publishers"] }).to_string();
    let text = answer_to_call(&mut tools, READ_TABLES, &names).await;
    assert!(
        text.contains("- table publishers: `new_publishers`"),
        "{text}"
    );
}
