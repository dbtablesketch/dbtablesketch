//! What only the Messages API has, against a provider inside the test (AI-11.2, AI-11.9). What it shares
//! with Chat Completions is in `assistant_providers.rs`.
//!
//! The shapes are copied from <https://platform.claude.com/docs/en/build-with-claude/streaming>,
//! <https://platform.claude.com/docs/en/api/messages/create> and
//! <https://platform.claude.com/docs/en/build-with-claude/thinking/reference/blocks>, read on
//! 2026-12-30. No test needs the network or a key.

mod common;

use common::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use common::provider_answers::{
    AnswerWriter, block_delta, block_start, block_stop, last_event, message_event,
};
use common::provider_questions::{
    USER_AGENT, answer_to, asked_provider, ended, http_client, provider_key, read_answer,
    short_question, text, tool_call,
};
use dbtablesketch_server::features::assistant::provider::{
    AnswerEnd, AnswerEvent, AnsweredTurn, AssistantMessage, AssistantProvider, AssistantRequest,
    AssistantTool, TokenUsage, ToolCall, ToolResult,
};
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use dbtablesketch_server::infrastructure::assistant_providers::ProviderOfEachKind;
use serde_json::{Value, json};

/// The body and headers a request arrives with.
async fn sent(request: &AssistantRequest) -> common::fake_assistant_provider::ReceivedQuestion {
    let kind = ProviderKind::Anthropic;
    let provider = FakeAssistantProvider::start([FakeAnswer::stream(&last_event(kind))]).await;
    let mut asked = asked_provider(kind, &provider.address);
    // A setting of the other kind, which may still be stored.
    asked.reasoning_effort = "none".to_owned();
    let answer = ProviderOfEachKind::new(http_client())
        .ask(&asked, request)
        .await;
    let (events, failure) = read_answer(answer.expect("the answer begins")).await;
    assert_eq!(events, [ended(AnswerEnd::Finished)]);
    assert_eq!(failure, None);
    let questions = provider.questions();
    assert_eq!(questions.len(), 1);
    questions[0].clone()
}

fn turn_in(events: &[AnswerEvent]) -> Option<&AnsweredTurn> {
    events.iter().find_map(|event| match event {
        AnswerEvent::Turn(answered_turn) => Some(answered_turn),
        _ => None,
    })
}

/// A block of thinking, with its text left out as current models do, then its signature.
fn thinking_block(index: u64, signature: &str) -> String {
    [
        block_start(
            index,
            json!({"type": "thinking", "thinking": "", "signature": ""}),
        ),
        block_delta(index, json!({"type": "thinking_delta", "thinking": ""})),
        block_delta(
            index,
            json!({"type": "signature_delta", "signature": signature}),
        ),
        block_stop(index),
    ]
    .concat()
}

// AC: AI-11.2
// AC: AI-11.9
#[tokio::test]
async fn ai_11_2_a_messages_request_holds_what_the_api_needs_and_nothing_else() {
    let request = AssistantRequest {
        instructions: "Help with the diagram.".to_owned(),
        messages: vec![
            AssistantMessage::Person("Add a table for caf\u{e9}s.".to_owned()),
            // An answer that said nothing.
            AssistantMessage::Model {
                text: String::new(),
                tool_calls: Vec::new(),
                answered_turn: None,
            },
            AssistantMessage::Model {
                text: "I look.".to_owned(),
                tool_calls: vec![
                    ToolCall {
                        id: "toolu_1".to_owned(),
                        name: "read_table".to_owned(),
                        arguments: r#"{"name":"cities"}"#.to_owned(),
                    },
                    ToolCall {
                        id: "toolu_2".to_owned(),
                        name: "read_table".to_owned(),
                        arguments: r#"{"name":"#.to_owned(),
                    },
                ],
                answered_turn: None,
            },
            AssistantMessage::ToolResults(vec![
                ToolResult {
                    call_id: "toolu_1".to_owned(),
                    content: "cities: id, name".to_owned(),
                },
                ToolResult {
                    call_id: "toolu_2".to_owned(),
                    content: "The arguments are no JSON object.".to_owned(),
                },
            ]),
        ],
        tools: vec![AssistantTool {
            name: "read_table".to_owned(),
            description: "Reads a table.".to_owned(),
            argument_schema: json!({
                "type": "object",
                "properties": {"name": {"type": "string"}},
                "required": ["name"],
            }),
        }],
    };

    let question = sent(&request).await;

    assert_eq!(question.method, "POST");
    assert_eq!(question.path, "/v1/messages");
    let expected_body = json!({
        "model": "example-model",
        "max_tokens": 16_000,
        "stream": true,
        "system": [{
            "type": "text",
            "text": "Help with the diagram.",
            "cache_control": {"type": "ephemeral"},
        }],
        "messages": [
            {"role": "user", "content": "Add a table for caf\u{e9}s."},
            {
                "role": "assistant",
                "content": [
                    {"type": "text", "text": "I look."},
                    {
                        "type": "tool_use",
                        "id": "toolu_1",
                        "name": "read_table",
                        "input": {"name": "cities"},
                    },
                    {"type": "tool_use", "id": "toolu_2", "name": "read_table", "input": {}},
                ],
            },
            {
                "role": "user",
                "content": [
                    {
                        "type": "tool_result",
                        "tool_use_id": "toolu_1",
                        "content": "cities: id, name",
                    },
                    {
                        "type": "tool_result",
                        "tool_use_id": "toolu_2",
                        "content": "The arguments are no JSON object.",
                    },
                ],
            },
        ],
        "tools": [{
            "name": "read_table",
            "description": "Reads a table.",
            "input_schema": {
                "type": "object",
                "properties": {"name": {"type": "string"}},
                "required": ["name"],
            },
        }],
    });
    assert_eq!(question.body, expected_body);

    let header_names: Vec<&str> = question.headers.keys().map(String::as_str).collect();
    assert_eq!(
        header_names,
        [
            "accept",
            "anthropic-version",
            "content-length",
            "content-type",
            "host",
            "user-agent",
            "x-api-key",
        ]
    );
    assert_eq!(question.headers["anthropic-version"], "2026-10-21");
    assert_eq!(question.headers["user-agent"], USER_AGENT);
    let has_the_key = question.headers["x-api-key"] == provider_key();
    assert!(has_the_key, "the key is sent as it is");
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_thinking_goes_back_unchanged_and_is_no_text() {
    let redacted = json!({"type": "redacted_thinking", "data": "EmwKAhgBEgy3va3pzix"});
    let stream = [
        thinking_block(0, "EqQBCgIYAhIM1gbcDa9GJwZA2b"),
        block_start(1, redacted.clone()),
        block_stop(1),
        block_start(2, json!({"type": "text", "text": ""})),
        block_delta(2, json!({"type": "text_delta", "text": "I add "})),
        block_delta(2, json!({"type": "text_delta", "text": "one."})),
        block_stop(2),
        block_start(
            3,
            json!({"type": "tool_use", "id": "toolu_1", "name": "add_table", "input": {}}),
        ),
        block_delta(
            3,
            json!({"type": "input_json_delta", "partial_json": "{\"name\":"}),
        ),
        block_delta(
            3,
            json!({"type": "input_json_delta", "partial_json": "\"cities\"}"}),
        ),
        block_stop(3),
    ]
    .concat();
    let stream = AnswerWriter::new(ProviderKind::Anthropic)
        .raw(&stream)
        .end(AnswerEnd::ToolsCalled)
        .take();

    let (events, failure) = answer_to(ProviderKind::Anthropic, FakeAnswer::stream(&stream)).await;

    let content = json!([
        {"type": "thinking", "thinking": "", "signature": "EqQBCgIYAhIM1gbcDa9GJwZA2b"},
        redacted,
        {"type": "text", "text": "I add one."},
        {"type": "tool_use", "id": "toolu_1", "name": "add_table", "input": {"name": "cities"}},
    ]);
    let answered_turn = AnsweredTurn(content.clone());
    let call = tool_call("toolu_1", "add_table", r#"{"name":"cities"}"#);
    let expected = [
        text("I add "),
        text("one."),
        call.clone(),
        AnswerEvent::Turn(answered_turn.clone()),
        AnswerEvent::Usage(TokenUsage {
            input_tokens: 1117,
            output_tokens: 46,
        }),
        ended(AnswerEnd::ToolsCalled),
    ];
    assert_eq!(events, expected);
    assert_eq!(failure, None);
    let printed = format!("{answered_turn:?}");
    assert!(!printed.contains("EqQB"), "a log line cannot hold a turn");

    let mut request = short_question();
    request.messages.push(AssistantMessage::Model {
        text: "I add one.".to_owned(),
        tool_calls: Vec::new(),
        answered_turn: Some(answered_turn),
    });
    let question = sent(&request).await;
    let expected_message = json!({"role": "assistant", "content": content});
    assert_eq!(question.body["messages"][1], expected_message);
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_a_turn_that_was_cut_off_goes_back_with_its_whole_blocks_only() {
    let whole_call =
        json!({"type": "tool_use", "id": "toolu_1", "name": "add_table", "input": {"name": "a"}});
    let first_blocks = [
        thinking_block(0, "EqQB"),
        // A server may give the arguments at once.
        block_start(1, whole_call.clone()),
        block_stop(1),
    ]
    .concat();
    let cut_off_call = [
        block_start(
            2,
            json!({"type": "tool_use", "id": "toolu_2", "name": "add_table", "input": {}}),
        ),
        block_delta(
            2,
            json!({"type": "input_json_delta", "partial_json": "{\"name\":"}),
        ),
        block_stop(2),
    ]
    .concat();
    let cut_off_thinking = [
        block_start(
            2,
            json!({"type": "thinking", "thinking": "", "signature": ""}),
        ),
        block_stop(2),
    ]
    .concat();
    for last_block in [cut_off_call, cut_off_thinking] {
        let stream = AnswerWriter::new(ProviderKind::Anthropic)
            .raw(&first_blocks)
            .raw(&last_block)
            .end(AnswerEnd::CutOff)
            .take();

        let (events, _) = answer_to(ProviderKind::Anthropic, FakeAnswer::stream(&stream)).await;

        assert_eq!(
            events[0],
            tool_call("toolu_1", "add_table", r#"{"name":"a"}"#)
        );
        let content = json!([
            {"type": "thinking", "thinking": "", "signature": "EqQB"},
            whole_call.clone(),
        ]);
        assert_eq!(turn_in(&events), Some(&AnsweredTurn(content)));
        assert_eq!(events.last(), Some(&ended(AnswerEnd::CutOff)));
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_only_thinking_makes_a_turn_and_never_a_refused_one() {
    let kind = ProviderKind::Anthropic;
    let without_thinking = AnswerWriter::new(kind)
        .text("Here")
        .end(AnswerEnd::Finished)
        .take();
    let refused = AnswerWriter::new(kind)
        .raw(&thinking_block(0, "EqQB"))
        .end(AnswerEnd::Declined)
        .take();
    for stream in [without_thinking, refused] {
        let (events, failure) = answer_to(kind, FakeAnswer::stream(&stream)).await;
        assert_eq!(turn_in(&events), None);
        assert_eq!(failure, None);
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_tokens_are_totals_and_count_what_went_through_the_cache() {
    let delta = |stop_reason: Value, usage: Value| {
        message_event(json!({
            "type": "message_delta",
            "delta": {"stop_reason": stop_reason, "stop_sequence": null},
            "usage": usage,
        }))
    };
    let start = message_event(json!({
        "type": "message_start",
        "message": {
            "id": "msg_01G",
            "type": "message",
            "role": "assistant",
            "model": "example-model",
            "content": [],
            "stop_reason": null,
            "stop_sequence": null,
            "usage": {
                "input_tokens": 100,
                "cache_creation_input_tokens": 20,
                "cache_read_input_tokens": 3000,
                "output_tokens": 3,
            },
        },
    }));
    let stream = [
        start,
        delta(Value::Null, json!({"output_tokens": 40})),
        delta(
            json!("end_turn"),
            json!({"input_tokens": 110, "output_tokens": 510}),
        ),
        last_event(ProviderKind::Anthropic),
    ]
    .concat();

    let (events, failure) = answer_to(ProviderKind::Anthropic, FakeAnswer::stream(&stream)).await;

    let usage = TokenUsage {
        input_tokens: 3130,
        output_tokens: 510,
    };
    assert_eq!(
        events,
        [AnswerEvent::Usage(usage), ended(AnswerEnd::Finished)]
    );
    assert_eq!(failure, None);
}
