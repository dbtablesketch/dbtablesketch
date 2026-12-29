//! The adapters of the assistant's provider port, against a provider inside the test (AI-11.2, AI-11.9).
//!
//! What the provider says is copied from the documentation and the sources named at each answer, read on
//! 2026-12-30. No test needs the network or a key.

mod common;

use std::time::Duration;

use common::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use dbtablesketch_server::config::SecretSetting;
use dbtablesketch_server::features::assistant::provider::{
    AnswerEnd, AnswerEvent, AnswerStream, AskedProvider, AssistantMessage, AssistantProvider,
    AssistantRequest, AssistantTool, FailureKind, ProviderFailure, TokenUsage, ToolCall,
    ToolResult,
};
use dbtablesketch_server::features::assistant::settings::{ProviderKind, ProviderServer};
use dbtablesketch_server::infrastructure::assistant_providers::http_client::{
    ProviderHttpClient, TimeLimits,
};
use dbtablesketch_server::infrastructure::assistant_providers::openai_compatible::OpenaiCompatibleProvider;
use futures_util::StreamExt;
use serde_json::{Value, json};
use tokio::net::TcpListener;

const USER_AGENT: &str = "dbtablesketch/1.2.3";

/// The end of a stream: <https://developers.openai.com/api/reference/resources/chat/subresources/completions/streaming-events>.
const DONE: &str = "data: [DONE]\n\n";

fn provider_key() -> String {
    "sk-test-".repeat(4)
}

fn http_client() -> ProviderHttpClient {
    ProviderHttpClient::new(USER_AGENT.to_owned())
}

/// A client that gives up soon.
fn impatient_client() -> ProviderHttpClient {
    http_client().with_time_limits(TimeLimits {
        connecting: Duration::from_millis(500),
        silence: Duration::from_millis(500),
    })
}

fn asked_provider(address: &str) -> AskedProvider {
    AskedProvider {
        server: ProviderServer {
            kind: ProviderKind::OpenaiCompatible,
            address: format!("{address}/v1"),
        },
        model: "example-model".to_owned(),
        provider_key: Some(SecretSetting::new(provider_key())),
        max_answer_tokens: 16_000,
        reasoning_effort: String::new(),
    }
}

fn short_question() -> AssistantRequest {
    AssistantRequest {
        instructions: "Help with the diagram.".to_owned(),
        messages: vec![AssistantMessage::Person(
            "Which tables are there?".to_owned(),
        )],
        tools: Vec::new(),
    }
}

async fn ask_with(
    http_client: ProviderHttpClient,
    provider: &FakeAssistantProvider,
) -> Result<AnswerStream, ProviderFailure> {
    OpenaiCompatibleProvider::new(http_client)
        .ask(&asked_provider(&provider.address), &short_question())
        .await
}

/// The whole answer, with the failure that ended it.
async fn read_answer(answer: AnswerStream) -> (Vec<AnswerEvent>, Option<ProviderFailure>) {
    let mut events = Vec::new();
    let mut failure = None;
    for piece in answer.collect::<Vec<_>>().await {
        assert_eq!(failure, None, "nothing comes after a failure");
        match piece {
            Ok(event) => events.push(event),
            Err(error) => failure = Some(error),
        }
    }
    (events, failure)
}

/// The answer to a stream of these events.
async fn answer_to(fake_answer: FakeAnswer) -> (Vec<AnswerEvent>, Option<ProviderFailure>) {
    let provider = FakeAssistantProvider::start([fake_answer]).await;
    let answer = ask_with(impatient_client(), &provider).await;
    read_answer(answer.expect("the answer begins")).await
}

/// Why the provider's first answer was no stream.
async fn failure_of(fake_answer: FakeAnswer) -> ProviderFailure {
    let provider = FakeAssistantProvider::start([fake_answer]).await;
    let answer = ask_with(impatient_client(), &provider).await;
    answer.err().expect("the request fails")
}

/// An event with one choice: <https://developers.openai.com/api/reference/resources/chat/subresources/completions/streaming-events>.
fn chunk(delta: Value, finish_reason: Option<&str>) -> String {
    let chunk = json!({
        "id": "chatcmpl-123",
        "object": "chat.completion.chunk",
        "created": 1_694_268_190,
        "model": "example-model",
        "system_fingerprint": "fp_44709d6fcb",
        "choices": [{
            "index": 0,
            "delta": delta,
            "logprobs": null,
            "finish_reason": finish_reason,
        }],
        "obfuscation": "r4N7vQ2m",
    });
    format!("data: {chunk}\n\n")
}

fn text_chunk(text: &str) -> String {
    chunk(json!({"content": text}), None)
}

/// An event with pieces of calls, each `{index, id, type, function: {name, arguments}}`.
fn calls_chunk(tool_calls: Value) -> String {
    chunk(json!({"tool_calls": tool_calls}), None)
}

fn text(text: &str) -> AnswerEvent {
    AnswerEvent::Text(text.to_owned())
}

fn tool_call(id: &str, name: &str, arguments: &str) -> AnswerEvent {
    AnswerEvent::ToolCall(ToolCall {
        id: id.to_owned(),
        name: name.to_owned(),
        arguments: arguments.to_owned(),
    })
}

fn ended(end: AnswerEnd) -> AnswerEvent {
    AnswerEvent::Ended(end)
}

fn failed(kind: FailureKind) -> ProviderFailure {
    kind.into()
}

// AC: AI-11.2
// AC: AI-11.9
#[tokio::test]
async fn ai_11_2_a_request_holds_what_the_api_needs_and_nothing_else() {
    let provider = FakeAssistantProvider::start([FakeAnswer::stream(DONE)]).await;
    let request = AssistantRequest {
        instructions: "Help with the diagram.".to_owned(),
        messages: vec![
            AssistantMessage::Person("Add a table for caf\u{e9}s.".to_owned()),
            AssistantMessage::Model {
                text: String::new(),
                tool_calls: vec![
                    ToolCall {
                        id: "call_1".to_owned(),
                        name: "read_table".to_owned(),
                        arguments: r#"{"name":"cities"}"#.to_owned(),
                    },
                    ToolCall {
                        id: "call_2".to_owned(),
                        name: "read_table".to_owned(),
                        arguments: r#"{"name":"#.to_owned(),
                    },
                ],
            },
            AssistantMessage::ToolResults(vec![
                ToolResult {
                    call_id: "call_1".to_owned(),
                    content: "cities: id, name".to_owned(),
                },
                ToolResult {
                    call_id: "call_2".to_owned(),
                    content: "The arguments are no JSON object.".to_owned(),
                },
            ]),
            AssistantMessage::Model {
                text: "Shall I link it to cities?".to_owned(),
                tool_calls: Vec::new(),
            },
            AssistantMessage::Person("Yes.".to_owned()),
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
    let mut asked = asked_provider(&provider.address);
    asked.reasoning_effort = "none".to_owned();

    let answer = OpenaiCompatibleProvider::new(http_client())
        .ask(&asked, &request)
        .await
        .expect("the answer begins");
    let (events, failure) = read_answer(answer).await;

    assert_eq!(events, [ended(AnswerEnd::Finished)]);
    assert_eq!(failure, None);
    let questions = provider.questions();
    assert_eq!(questions.len(), 1);
    let question = &questions[0];
    assert_eq!(question.method, "POST");
    assert_eq!(question.path, "/v1/chat/completions");
    let expected_body = json!({
        "model": "example-model",
        "stream": true,
        "stream_options": {"include_usage": true},
        "max_completion_tokens": 16_000,
        "reasoning_effort": "none",
        "messages": [
            {"role": "system", "content": "Help with the diagram."},
            {"role": "user", "content": "Add a table for caf\u{e9}s."},
            {
                "role": "assistant",
                "content": null,
                "tool_calls": [
                    {
                        "id": "call_1",
                        "type": "function",
                        "function": {"name": "read_table", "arguments": r#"{"name":"cities"}"#},
                    },
                    {
                        "id": "call_2",
                        "type": "function",
                        "function": {"name": "read_table", "arguments": "{}"},
                    },
                ],
            },
            {"role": "tool", "tool_call_id": "call_1", "content": "cities: id, name"},
            {
                "role": "tool",
                "tool_call_id": "call_2",
                "content": "The arguments are no JSON object.",
            },
            {"role": "assistant", "content": "Shall I link it to cities?"},
            {"role": "user", "content": "Yes."},
        ],
        "tools": [{
            "type": "function",
            "function": {
                "name": "read_table",
                "description": "Reads a table.",
                "parameters": {
                    "type": "object",
                    "properties": {"name": {"type": "string"}},
                    "required": ["name"],
                },
            },
        }],
    });
    assert_eq!(question.body, expected_body);

    let header_names: Vec<&str> = question.headers.keys().map(String::as_str).collect();
    assert_eq!(
        header_names,
        [
            "accept",
            "authorization",
            "content-length",
            "content-type",
            "host",
            "user-agent",
        ]
    );
    let host = provider.address.trim_start_matches("http://");
    assert_eq!(question.headers["host"], host);
    assert_eq!(question.headers["user-agent"], USER_AGENT);
    assert_eq!(question.headers["content-type"], "application/json");
    assert_eq!(question.headers["accept"], "text/event-stream");
    let has_the_key = question.headers["authorization"] == format!("Bearer {}", provider_key());
    assert!(has_the_key, "the key is sent as a bearer token");
}

// AC: AI-11.2
#[tokio::test]
async fn ai_11_2_what_is_not_set_is_not_sent() {
    let provider = FakeAssistantProvider::start([FakeAnswer::stream(DONE)]).await;
    let mut asked = asked_provider(&provider.address);
    asked.provider_key = None;

    let answer = OpenaiCompatibleProvider::new(http_client())
        .ask(&asked, &short_question())
        .await;
    read_answer(answer.expect("the answer begins")).await;

    let question = &provider.questions()[0];
    assert!(!question.headers.contains_key("authorization"));
    assert_eq!(question.body.get("tools"), None);
    assert_eq!(question.body.get("reasoning_effort"), None);
}

// AC: AI-11.2
#[tokio::test]
async fn ai_11_2_a_redirect_is_not_followed() {
    let other_server = FakeAssistantProvider::start([FakeAnswer::stream(DONE)]).await;
    for status in [301, 302, 303, 307, 308] {
        let redirect =
            FakeAnswer::json(status, &Value::Null).with_header("location", &other_server.address);

        let failure = failure_of(redirect).await;

        assert_eq!(failure.kind, FailureKind::Redirected);
        assert_eq!(failure.status, Some(status));
    }
    assert!(other_server.questions().is_empty());
}

// AC: AI-11.2
#[tokio::test]
async fn ai_11_2_a_certificate_is_checked_before_anything_is_sent() {
    let answers = || [FakeAnswer::stream(DONE)];
    let trusted = FakeAssistantProvider::start_with_certificate_for("localhost", answers()).await;
    let client = http_client().trusting_only(trusted.authority());
    let answer = ask_with(client, &trusted).await;
    read_answer(answer.expect("the certificate is good")).await;
    assert_eq!(trusted.questions().len(), 1);

    let of_unknown_authority =
        FakeAssistantProvider::start_with_certificate_for("localhost", answers()).await;
    let failure = ask_with(http_client(), &of_unknown_authority).await.err();
    assert_eq!(failure, Some(failed(FailureKind::TlsRefused)));
    assert!(of_unknown_authority.questions().is_empty());

    let for_other_host =
        FakeAssistantProvider::start_with_certificate_for("example.com", answers()).await;
    let client = http_client().trusting_only(for_other_host.authority());
    let failure = ask_with(client, &for_other_host).await.err();
    assert_eq!(failure, Some(failed(FailureKind::TlsRefused)));
    assert!(for_other_host.questions().is_empty());
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_a_text_is_the_same_wherever_its_pieces_end() {
    // The usage event: `choices` is empty and comes after the reason of the end.
    let usage = json!({
        "id": "chatcmpl-123",
        "object": "chat.completion.chunk",
        "created": 1_694_268_190,
        "model": "example-model",
        "choices": [],
        "usage": {
            "prompt_tokens": 1117,
            "completion_tokens": 46,
            "total_tokens": 1163,
            "prompt_tokens_details": {"cached_tokens": 0},
        },
    });
    let stream = [
        // llama.cpp's sign of life (`tools/server/server-context.cpp`).
        ":\n\n".to_owned(),
        chunk(json!({"role": "assistant", "content": ""}), None),
        text_chunk("Caf\u{e9} "),
        // Events this API does not have.
        "event: ping\ndata: {\"type\": \"ping\"}\n\n".to_owned(),
        // Ollama's reasoning, which is no part of the answer (`openai/openai.go`).
        chunk(json!({"content": "", "reasoning": "Hidden."}), None),
        text_chunk("\u{1f5c2} \u{995}"),
        chunk(json!({}), Some("stop")),
        format!("data: {usage}\n\n"),
        DONE.to_owned(),
    ]
    .concat();
    for piece_bytes in [1, 2, 3, 7, 64, stream.len()] {
        let (events, failure) = answer_to(FakeAnswer::stream_in_pieces(&stream, piece_bytes)).await;

        let expected = [
            text("Caf\u{e9} "),
            text("\u{1f5c2} \u{995}"),
            AnswerEvent::Usage(TokenUsage {
                input_tokens: 1117,
                output_tokens: 46,
            }),
            ended(AnswerEnd::Finished),
        ];
        assert_eq!(events, expected, "in pieces of {piece_bytes} bytes");
        assert_eq!(failure, None);
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_a_text_comes_while_the_rest_is_still_written() {
    let held = FakeAnswer::stream(&text_chunk("First"))
        .then_hold()
        .then(&text_chunk(" second"))
        .then(&chunk(json!({}), Some("stop")))
        .then(DONE);
    let provider = FakeAssistantProvider::start([held]).await;
    let mut answer = ask_with(http_client(), &provider)
        .await
        .expect("the answer begins");

    assert_eq!(answer.next().await, Some(Ok(text("First"))));
    provider.release();

    let (events, failure) = read_answer(answer).await;
    assert_eq!(events, [text(" second"), ended(AnswerEnd::Finished)]);
    assert_eq!(failure, None);
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_a_call_comes_whole_although_its_arguments_come_in_pieces() {
    // The first piece has the id and the name, the next ones only the index and more of the arguments.
    let stream = [
        text_chunk("I add two."),
        calls_chunk(json!([{
            "index": 0,
            "id": "call_a",
            "type": "function",
            "function": {"name": "add_table", "arguments": ""},
        }])),
        calls_chunk(json!([{"index": 0, "function": {"arguments": "{\"name\":"}}])),
        calls_chunk(json!([{"index": 0, "function": {"arguments": "\"cities\"}"}}])),
        calls_chunk(json!([{
            "index": 1,
            "id": "call_b",
            "type": "function",
            "function": {"name": "add_table", "arguments": ""},
        }])),
        calls_chunk(json!([{"index": 1, "function": {"arguments": "{\"name\":\"caf\u{e9}s\"}"}}])),
        chunk(json!({}), Some("tool_calls")),
        DONE.to_owned(),
    ]
    .concat();

    let (events, failure) = answer_to(FakeAnswer::stream_in_pieces(&stream, 5)).await;

    let expected = [
        text("I add two."),
        tool_call("call_a", "add_table", r#"{"name":"cities"}"#),
        tool_call("call_b", "add_table", "{\"name\":\"caf\u{e9}s\"}"),
        ended(AnswerEnd::ToolsCalled),
    ];
    assert_eq!(events, expected);
    assert_eq!(failure, None);
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_calls_of_local_servers_are_told_apart() {
    let whole = |index: Option<u64>, id: Option<&str>, name: &str, arguments: Value| {
        let mut call = json!({"function": {"name": name, "arguments": arguments}});
        if let Some(index) = index {
            call["index"] = json!(index);
        }
        if let Some(id) = id {
            call["id"] = json!(id);
        }
        call
    };
    // Ollama sends a call whole (`ToToolCalls` in `openai/openai.go`); the others are what servers
    // that keep less to the documentation could send.
    let streams = [
        (
            "whole in one event",
            calls_chunk(json!([
                whole(Some(0), Some("call_a"), "first", json!("{\"a\":1}")),
                whole(Some(1), Some("call_b"), "second", json!("{\"b\":2}")),
            ])),
        ),
        (
            "with the same index",
            [
                calls_chunk(json!([whole(
                    Some(0),
                    Some("call_a"),
                    "first",
                    json!("{\"a\":1}")
                )])),
                calls_chunk(json!([whole(
                    Some(0),
                    Some("call_b"),
                    "second",
                    json!("{\"b\":2}")
                )])),
            ]
            .concat(),
        ),
        (
            "without an index",
            calls_chunk(json!([
                whole(None, Some("call_a"), "first", json!("{\"a\":1}")),
                whole(None, Some("call_b"), "second", json!("{\"b\":2}")),
            ])),
        ),
        (
            "without an index and an id, and with an object",
            calls_chunk(json!([
                whole(None, None, "first", json!({"a": 1})),
                whole(None, None, "second", json!({"b": 2})),
            ])),
        ),
    ];
    for (description, calls) in streams {
        // Not every server says `tool_calls` at the end.
        let stream = [calls, chunk(json!({}), Some("stop")), DONE.to_owned()].concat();

        let (events, failure) = answer_to(FakeAnswer::stream(&stream)).await;

        assert_eq!(failure, None, "{description}");
        let [
            AnswerEvent::ToolCall(first),
            AnswerEvent::ToolCall(second),
            AnswerEvent::Ended(AnswerEnd::ToolsCalled),
        ] = events.as_slice()
        else {
            panic!("{description}: {events:?}");
        };
        assert_eq!(
            (first.name.as_str(), first.arguments.as_str()),
            ("first", "{\"a\":1}")
        );
        assert_eq!(
            (second.name.as_str(), second.arguments.as_str()),
            ("second", "{\"b\":2}")
        );
        assert!(!first.id.is_empty() && !second.id.is_empty());
        assert_ne!(first.id, second.id, "{description}");
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_only_a_finished_answer_has_a_call_that_is_not_whole() {
    let calls = [
        calls_chunk(json!([{
            "index": 0,
            "id": "call_a",
            "function": {"name": "first", "arguments": "{\"a\":1}"},
        }])),
        calls_chunk(json!([{
            "index": 1,
            "id": "call_b",
            "function": {"name": "second", "arguments": "{\"b\":"},
        }])),
    ]
    .concat();
    let first = tool_call("call_a", "first", "{\"a\":1}");

    let cut_off = [calls.as_str(), &chunk(json!({}), Some("length")), DONE].concat();
    let (events, failure) = answer_to(FakeAnswer::stream(&cut_off)).await;
    assert_eq!(events, [first.clone(), ended(AnswerEnd::CutOff)]);
    assert_eq!(failure, None);

    let (events, failure) = answer_to(FakeAnswer::stream(&calls).then_break_off()).await;
    assert_eq!(events, std::slice::from_ref(&first));
    assert_eq!(failure, Some(failed(FailureKind::BrokenOff)));

    let finished = [calls.as_str(), &chunk(json!({}), Some("tool_calls")), DONE].concat();
    let (events, _) = answer_to(FakeAnswer::stream(&finished)).await;
    let broken = tool_call("call_b", "second", "{\"b\":");
    assert_eq!(events, [first, broken, ended(AnswerEnd::ToolsCalled)]);
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_the_reason_of_the_end_is_read() {
    let refusal = chunk(json!({"refusal": "I cannot help with that."}), None);
    for (before, finish_reason, end) in [
        ("", "stop", AnswerEnd::Finished),
        ("", "length", AnswerEnd::CutOff),
        ("", "content_filter", AnswerEnd::Declined),
        (refusal.as_str(), "stop", AnswerEnd::Declined),
        ("", "a_new_reason", AnswerEnd::Finished),
    ] {
        let last_chunk = chunk(json!({}), Some(finish_reason));
        let stream = [before, &last_chunk, DONE].concat();
        let (events, failure) = answer_to(FakeAnswer::stream(&stream)).await;
        assert_eq!(events, [ended(end)], "{finish_reason}");
        assert_eq!(failure, None);

        // The answer is whole without the mark too, however the connection ends.
        let without_mark = FakeAnswer::stream(before).then(&last_chunk);
        for fake_answer in [
            without_mark.clone(),
            without_mark.clone().then_break_off(),
            without_mark.then_silence(),
        ] {
            let (events, failure) = answer_to(fake_answer).await;
            assert_eq!(events, [ended(end)], "{finish_reason} without the mark");
            assert_eq!(failure, None);
        }
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_an_answer_that_stops_midway_is_a_failure() {
    let half = FakeAnswer::stream(&text_chunk("Half"));
    for (fake_answer, kind) in [
        (half.clone(), FailureKind::BrokenOff),
        (half.clone().then_break_off(), FailureKind::BrokenOff),
        (half.clone().then_silence(), FailureKind::TimedOut),
        (
            half.clone().then("data: no JSON\n\n").then(DONE),
            FailureKind::NotUnderstood,
        ),
    ] {
        let (events, failure) = answer_to(fake_answer).await;

        assert_eq!(events, [text("Half")]);
        assert_eq!(failure, Some(failed(kind)));
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_an_error_can_come_after_the_stream_began() {
    // llama.cpp (`format_error` in `tools/server/server-context.cpp`), with a number as the code, and
    // Ollama (`writeMidStreamError` in `middleware/openai.go`), with `null` there and the end mark.
    let with_number =
        json!({"error": {"code": 500, "message": "secret words", "type": "server_error"}});
    let with_null = json!({
        "error": {"message": "secret words", "type": "api_error", "param": null, "code": null},
    });
    for (error, status, code) in [
        (with_number, Some(500), "server_error"),
        (with_null, None, "api_error"),
    ] {
        let stream = [
            text_chunk("Half"),
            format!("data: {error}\n\n"),
            DONE.to_owned(),
        ]
        .concat();

        let (events, failure) = answer_to(FakeAnswer::stream(&stream)).await;

        assert_eq!(events, [text("Half")]);
        let expected = ProviderFailure {
            status,
            code: Some(code.to_owned()),
            ..failed(FailureKind::Refused)
        };
        assert_eq!(failure, Some(expected));
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_an_error_keeps_its_status_and_code_and_nothing_else() {
    // <https://developers.openai.com/api/docs/guides/error-codes>, and the headers named there.
    let error = |code: Value, error_type: &str| json!({"error": {"message": provider_key(), "type": error_type, "param": null, "code": code}});
    for (status, body, code) in [
        (
            429,
            error(json!("credit_balance_exhausted"), "insufficient_quota"),
            Some("credit_balance_exhausted"),
        ),
        (
            429,
            error(Value::Null, "rate_limit_error"),
            Some("rate_limit_error"),
        ),
        // vLLM and llama.cpp give the status as the code.
        (
            404,
            error(json!(404), "NotFoundError"),
            Some("NotFoundError"),
        ),
        // A text that is no code could be a piece of the key.
        (401, error(json!(provider_key()), "no such key"), None),
        (502, json!("not an object"), None),
    ] {
        let failure = failure_of(FakeAnswer::json(status, &body)).await;

        let expected = ProviderFailure {
            status: Some(status),
            code: code.map(str::to_owned),
            ..failed(FailureKind::Refused)
        };
        assert_eq!(failure, expected);
    }

    let busy = FakeAnswer::json(503, &Value::Null).with_header("retry-after", "7");
    let failure = failure_of(busy).await;
    assert_eq!(failure.retry_after, Some(Duration::from_secs(7)));
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_an_answer_that_is_no_stream_is_not_understood() {
    let whole_answer = FakeAnswer::json(200, &json!({"object": "chat.completion"}));
    assert_eq!(
        failure_of(whole_answer).await,
        failed(FailureKind::NotUnderstood)
    );

    let page = FakeAnswer::stream("<!doctype html>").with_header("content-type", "text/html");
    assert_eq!(failure_of(page).await, failed(FailureKind::NotUnderstood));
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_a_provider_that_cannot_be_reached_or_is_silent_is_given_up() {
    let closed_port = TcpListener::bind("127.0.0.1:0").await.expect("a free port");
    let port = closed_port.local_addr().expect("its address").port();
    drop(closed_port);
    let failure = OpenaiCompatibleProvider::new(impatient_client())
        .ask(
            &asked_provider(&format!("http://127.0.0.1:{port}")),
            &short_question(),
        )
        .await
        .err();
    assert_eq!(failure, Some(failed(FailureKind::NotConnected)));

    let silent_handshake = FakeAssistantProvider::start_with_silent_handshake().await;
    let failure = ask_with(impatient_client(), &silent_handshake).await.err();
    assert_eq!(failure, Some(failed(FailureKind::NotConnected)));

    let failure = failure_of(FakeAnswer::never()).await;
    assert_eq!(failure, failed(FailureKind::TimedOut));
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_a_sign_of_life_keeps_a_slow_answer() {
    // Longer than the client's 500 ms in all, and never that long without a byte.
    let mut slow = FakeAnswer::stream("");
    for _ in 0..8 {
        slow = slow.then(":\n\n").then_wait(Duration::from_millis(100));
    }
    let slow = slow
        .then(&text_chunk("Here"))
        .then(&chunk(json!({}), Some("stop")))
        .then(DONE);

    let (events, failure) = answer_to(slow).await;

    assert_eq!(events, [text("Here"), ended(AnswerEnd::Finished)]);
    assert_eq!(failure, None);
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_an_answer_nobody_reads_any_more_closes_its_connection() {
    let endless = FakeAnswer::stream(&text_chunk("First")).then_silence();
    let provider = FakeAssistantProvider::start([endless]).await;
    let mut answer = ask_with(http_client(), &provider)
        .await
        .expect("the answer begins");
    assert_eq!(answer.next().await, Some(Ok(text("First"))));

    drop(answer);

    tokio::time::timeout(Duration::from_secs(10), provider.hang_up())
        .await
        .expect("the provider sees the connection close");
}
