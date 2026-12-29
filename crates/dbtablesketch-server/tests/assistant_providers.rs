//! The adapters of the assistant's provider port, against a provider inside the test (AI-11.2, AI-11.9):
//! one list of tests for every kind of API, then what only Chat Completions has. What only the Messages
//! API has is in `assistant_messages_api.rs`.
//!
//! What the provider says is copied from the documentation and the sources named at each answer, read on
//! 2026-12-30. No test needs the network or a key.

mod common;

use std::time::Duration;

use common::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use common::provider_answers::{
    AnswerWriter, DONE, completion_chunk, error_body, error_event, last_event, reason_of,
};
use common::provider_questions::{
    USER_AGENT, answer_to, ask_with, asked_provider, ended, failed, failure_of, http_client,
    impatient_client, provider_key, read_answer, short_question, text, tool_call,
};
use dbtablesketch_server::features::assistant::provider::{
    AnswerEnd, AnswerEvent, AssistantMessage, AssistantProvider, AssistantRequest, AssistantTool,
    FailureKind, ProviderFailure, TokenUsage, ToolCall, ToolResult,
};
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use dbtablesketch_server::infrastructure::assistant_providers::ProviderOfEachKind;
use futures_util::StreamExt;
use serde_json::{Value, json};
use tokio::net::TcpListener;

/// An event with pieces of calls, each `{index, id, type, function: {name, arguments}}`.
fn calls_chunk(tool_calls: Value) -> String {
    completion_chunk(json!({"tool_calls": tool_calls}), None)
}

// AC: AI-11.2
#[tokio::test]
async fn ai_11_2_a_redirect_is_not_followed() {
    for kind in ProviderKind::ALL {
        let other_server = FakeAssistantProvider::start([]).await;
        for status in [301, 302, 303, 307, 308] {
            let redirect = FakeAnswer::json(status, &Value::Null)
                .with_header("location", &other_server.address);

            let failure = failure_of(kind, redirect).await;

            assert_eq!(failure.kind, FailureKind::Redirected, "{kind:?}");
            assert_eq!(failure.status, Some(status), "{kind:?}");
        }
        assert!(other_server.questions().is_empty(), "{kind:?}");
    }
}

// AC: AI-11.2
#[tokio::test]
async fn ai_11_2_a_certificate_is_checked_before_anything_is_sent() {
    for kind in ProviderKind::ALL {
        let answers = || [FakeAnswer::stream(&last_event(kind))];
        let trusted =
            FakeAssistantProvider::start_with_certificate_for("localhost", answers()).await;
        let client = http_client().trusting_only(trusted.authority());
        let answer = ask_with(client, kind, &trusted).await;
        read_answer(answer.expect("the certificate is good")).await;
        assert_eq!(trusted.questions().len(), 1, "{kind:?}");

        let of_unknown_authority =
            FakeAssistantProvider::start_with_certificate_for("localhost", answers()).await;
        let answer = ask_with(http_client(), kind, &of_unknown_authority).await;
        assert_eq!(answer.err(), Some(failed(FailureKind::TlsRefused)));
        assert!(of_unknown_authority.questions().is_empty(), "{kind:?}");

        let for_other_host =
            FakeAssistantProvider::start_with_certificate_for("example.com", answers()).await;
        let client = http_client().trusting_only(for_other_host.authority());
        let answer = ask_with(client, kind, &for_other_host).await;
        assert_eq!(answer.err(), Some(failed(FailureKind::TlsRefused)));
        assert!(for_other_host.questions().is_empty(), "{kind:?}");
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_a_text_is_the_same_wherever_its_pieces_end() {
    for kind in ProviderKind::ALL {
        let stream = AnswerWriter::new(kind)
            // llama.cpp's sign of life (`tools/server/server-context.cpp`).
            .raw(":\n\n")
            .text("Caf\u{e9} ")
            .raw("event: ping\ndata: {\"type\": \"ping\"}\n\n")
            // An event that a later version adds.
            .raw("event: news\ndata: {\"type\": \"news\", \"delta\": 7, \"index\": \"a\"}\n\n")
            .text("\u{1f5c2} \u{995}")
            .end(AnswerEnd::Finished)
            // Nothing after the last event counts.
            .raw(DONE)
            .text("Too late.")
            .take();
        for piece_bytes in [1, 2, 3, 7, 64, stream.len()] {
            let fake_answer = FakeAnswer::stream_in_pieces(&stream, piece_bytes);

            let (mut events, failure) = answer_to(kind, fake_answer).await;

            // Chat Completions tells its tokens in an event of its own, which has its own test.
            events.retain(|event| !matches!(event, AnswerEvent::Usage(_)));
            let expected = [
                text("Caf\u{e9} "),
                text("\u{1f5c2} \u{995}"),
                ended(AnswerEnd::Finished),
            ];
            assert_eq!(
                events, expected,
                "{kind:?} in pieces of {piece_bytes} bytes"
            );
            assert_eq!(failure, None);
        }
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_a_text_comes_while_the_rest_is_still_written() {
    for kind in ProviderKind::ALL {
        let mut writer = AnswerWriter::new(kind).text("First");
        let beginning = writer.take();
        let rest = writer.text(" second").end(AnswerEnd::Finished).take();
        let held = FakeAnswer::stream(&beginning).then_hold().then(&rest);
        let provider = FakeAssistantProvider::start([held]).await;
        let mut answer = ask_with(http_client(), kind, &provider)
            .await
            .expect("the answer begins");

        assert_eq!(answer.next().await, Some(Ok(text("First"))), "{kind:?}");
        provider.release();

        let (events, failure) = read_answer(answer).await;
        assert_eq!(events.first(), Some(&text(" second")), "{kind:?}");
        assert_eq!(events.last(), Some(&ended(AnswerEnd::Finished)));
        assert_eq!(failure, None);
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_a_call_comes_whole_although_its_arguments_come_in_pieces() {
    for kind in ProviderKind::ALL {
        let stream = AnswerWriter::new(kind)
            .text("I add two.")
            .call("call_a", "add_table", &["", "{\"name\":", "\"cities\"}"])
            .call("call_b", "add_table", &["{\"name\":\"caf\u{e9}s\"}"])
            .call("call_c", "list_tables", &[])
            .end(AnswerEnd::ToolsCalled)
            .take();

        let (events, failure) = answer_to(kind, FakeAnswer::stream_in_pieces(&stream, 5)).await;

        let expected = [
            text("I add two."),
            tool_call("call_a", "add_table", r#"{"name":"cities"}"#),
            tool_call("call_b", "add_table", "{\"name\":\"caf\u{e9}s\"}"),
            // A call without arguments has none in any piece.
            tool_call("call_c", "list_tables", "{}"),
        ];
        assert_eq!(events[..expected.len()], expected, "{kind:?}");
        assert_eq!(events.last(), Some(&ended(AnswerEnd::ToolsCalled)));
        assert_eq!(failure, None);
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_only_a_finished_answer_has_a_call_that_is_not_whole() {
    for kind in ProviderKind::ALL {
        let calls = || {
            AnswerWriter::new(kind)
                .call("call_a", "first", &["{\"a\":1}"])
                .call("call_b", "second", &["{\"b\":"])
        };
        let first = tool_call("call_a", "first", "{\"a\":1}");
        let calls_of = |events: Vec<AnswerEvent>| -> Vec<AnswerEvent> {
            let is_call = |event: &AnswerEvent| matches!(event, AnswerEvent::ToolCall(_));
            events.into_iter().filter(is_call).collect()
        };

        let cut_off = calls().end(AnswerEnd::CutOff).take();
        let (events, failure) = answer_to(kind, FakeAnswer::stream(&cut_off)).await;
        assert_eq!(events.last(), Some(&ended(AnswerEnd::CutOff)), "{kind:?}");
        assert_eq!(calls_of(events), std::slice::from_ref(&first), "{kind:?}");
        assert_eq!(failure, None);

        let broken_off = FakeAnswer::stream(&calls().take()).then_break_off();
        let (events, failure) = answer_to(kind, broken_off).await;
        assert_eq!(events, std::slice::from_ref(&first), "{kind:?}");
        assert_eq!(failure, Some(failed(FailureKind::BrokenOff)));

        let finished = calls().end(AnswerEnd::ToolsCalled).take();
        let (events, _) = answer_to(kind, FakeAnswer::stream(&finished)).await;
        assert_eq!(events.last(), Some(&ended(AnswerEnd::ToolsCalled)));
        let broken = tool_call("call_b", "second", "{\"b\":");
        assert_eq!(calls_of(events), [first, broken], "{kind:?}");
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_the_reason_of_the_end_is_read() {
    for kind in ProviderKind::ALL {
        let mut reasons: Vec<(&str, AnswerEnd)> =
            [AnswerEnd::Finished, AnswerEnd::CutOff, AnswerEnd::Declined]
                .map(|end| (reason_of(kind, end), end))
                .to_vec();
        reasons.push(("a_new_reason", AnswerEnd::Finished));
        if kind == ProviderKind::Anthropic {
            reasons.push(("stop_sequence", AnswerEnd::Finished));
            reasons.push(("model_context_window_exceeded", AnswerEnd::CutOff));
        }
        for (reason, end) in reasons {
            let mut writer = AnswerWriter::new(kind).reason(reason);
            let without_mark = FakeAnswer::stream(&writer.take());
            // The answer is whole without the last event too, however the connection ends.
            for fake_answer in [
                without_mark.clone().then(&last_event(kind)),
                without_mark.clone(),
                without_mark.clone().then_break_off(),
                without_mark.then_silence(),
            ] {
                let (events, failure) = answer_to(kind, fake_answer).await;
                assert_eq!(events.last(), Some(&ended(end)), "{kind:?}: {reason}");
                assert_eq!(failure, None, "{kind:?}: {reason}");
            }
        }
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_an_answer_that_stops_midway_is_a_failure() {
    for kind in ProviderKind::ALL {
        let half = FakeAnswer::stream(&AnswerWriter::new(kind).text("Half").take());
        for (fake_answer, failure_kind) in [
            (half.clone(), FailureKind::BrokenOff),
            (half.clone().then_break_off(), FailureKind::BrokenOff),
            (half.clone().then_silence(), FailureKind::TimedOut),
            (
                half.then("data: no JSON\n\n").then(&last_event(kind)),
                FailureKind::NotUnderstood,
            ),
        ] {
            let (events, failure) = answer_to(kind, fake_answer).await;

            assert_eq!(events, [text("Half")], "{kind:?}");
            assert_eq!(failure, Some(failed(failure_kind)), "{kind:?}");
        }
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_an_error_can_come_after_the_stream_began() {
    for kind in ProviderKind::ALL {
        let error = error_body(kind, "overloaded_error", None, "secret words");
        let stream = AnswerWriter::new(kind)
            .text("Half")
            .raw(&error_event(kind, &error))
            .last_event()
            .take();

        let (events, failure) = answer_to(kind, FakeAnswer::stream(&stream)).await;

        assert_eq!(events, [text("Half")], "{kind:?}");
        let expected = ProviderFailure {
            code: Some("overloaded_error".to_owned()),
            ..failed(FailureKind::Refused)
        };
        assert_eq!(failure, Some(expected), "{kind:?}");
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_an_error_keeps_its_status_and_code_and_nothing_else() {
    for kind in ProviderKind::ALL {
        let key = provider_key();
        for (status, body, code) in [
            (
                429,
                error_body(kind, "rate_limit_error", Some("slow_down"), &key),
                Some("slow_down"),
            ),
            (
                429,
                error_body(kind, "rate_limit_error", None, &key),
                Some("rate_limit_error"),
            ),
            // A text that is no code could be a piece of the key.
            (401, error_body(kind, "no such key", Some(&key), &key), None),
            (502, json!("not an object"), None),
        ] {
            let failure = failure_of(kind, FakeAnswer::json(status, &body)).await;

            let expected = ProviderFailure {
                status: Some(status),
                code: code.map(str::to_owned),
                ..failed(FailureKind::Refused)
            };
            assert_eq!(failure, expected, "{kind:?}");
            assert!(!format!("{failure:?} {failure}").contains(&key));
        }

        let busy = FakeAnswer::json(503, &Value::Null).with_header("retry-after", "7");
        let failure = failure_of(kind, busy).await;
        assert_eq!(failure.retry_after, Some(Duration::from_secs(7)));
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_an_answer_that_is_no_stream_is_not_understood() {
    for kind in ProviderKind::ALL {
        let whole_answer = FakeAnswer::json(200, &json!({"object": "chat.completion"}));
        let failure = failure_of(kind, whole_answer).await;
        assert_eq!(failure, failed(FailureKind::NotUnderstood), "{kind:?}");

        let page = FakeAnswer::stream("<!doctype html>").with_header("content-type", "text/html");
        let failure = failure_of(kind, page).await;
        assert_eq!(failure, failed(FailureKind::NotUnderstood), "{kind:?}");
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_a_provider_that_cannot_be_reached_or_is_silent_is_given_up() {
    for kind in ProviderKind::ALL {
        let closed_port = TcpListener::bind("127.0.0.1:0").await.expect("a free port");
        let port = closed_port.local_addr().expect("its address").port();
        drop(closed_port);
        let nobody = asked_provider(kind, &format!("http://127.0.0.1:{port}"));
        let answer = ProviderOfEachKind::new(impatient_client())
            .ask(&nobody, &short_question())
            .await;
        assert_eq!(answer.err(), Some(failed(FailureKind::NotConnected)));

        let silent_handshake = FakeAssistantProvider::start_with_silent_handshake().await;
        let answer = ask_with(impatient_client(), kind, &silent_handshake).await;
        assert_eq!(answer.err(), Some(failed(FailureKind::NotConnected)));

        let failure = failure_of(kind, FakeAnswer::never()).await;
        assert_eq!(failure, failed(FailureKind::TimedOut), "{kind:?}");
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_a_sign_of_life_keeps_a_slow_answer() {
    for kind in ProviderKind::ALL {
        // Longer than the client's 500 ms in all, and never that long without a byte.
        let mut slow = FakeAnswer::stream("");
        for _ in 0..8 {
            slow = slow.then(":\n\n").then_wait(Duration::from_millis(100));
        }
        let rest = AnswerWriter::new(kind)
            .text("Here")
            .end(AnswerEnd::Finished)
            .take();

        let (events, failure) = answer_to(kind, slow.then(&rest)).await;

        assert_eq!(events.first(), Some(&text("Here")), "{kind:?}");
        assert_eq!(events.last(), Some(&ended(AnswerEnd::Finished)));
        assert_eq!(failure, None);
    }
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_an_answer_nobody_reads_any_more_closes_its_connection() {
    for kind in ProviderKind::ALL {
        let beginning = AnswerWriter::new(kind).text("First").take();
        let endless = FakeAnswer::stream(&beginning).then_silence();
        let provider = FakeAssistantProvider::start([endless]).await;
        let mut answer = ask_with(http_client(), kind, &provider)
            .await
            .expect("the answer begins");
        assert_eq!(answer.next().await, Some(Ok(text("First"))), "{kind:?}");

        drop(answer);

        tokio::time::timeout(Duration::from_secs(10), provider.hang_up())
            .await
            .expect("the provider sees the connection close");
    }
}

// AC: AI-11.2
#[tokio::test]
async fn ai_11_2_what_is_not_set_is_not_sent() {
    for (kind, key_header) in [
        (ProviderKind::OpenaiCompatible, "authorization"),
        (ProviderKind::Anthropic, "x-api-key"),
    ] {
        let provider = FakeAssistantProvider::start([FakeAnswer::stream(&last_event(kind))]).await;
        let mut asked = asked_provider(kind, &provider.address);
        asked.provider_key = None;

        let answer = ProviderOfEachKind::new(http_client())
            .ask(&asked, &short_question())
            .await;
        read_answer(answer.expect("the answer begins")).await;

        let question = &provider.questions()[0];
        assert!(!question.headers.contains_key(key_header), "{kind:?}");
        assert_eq!(question.body.get("tools"), None);
        assert_eq!(question.body.get("reasoning_effort"), None);
    }
}

// AC: AI-11.2
// AC: AI-11.9
#[tokio::test]
async fn ai_11_2_a_chat_completions_request_holds_what_the_api_needs_and_nothing_else() {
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
                answered_turn: None,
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
                answered_turn: None,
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
    let mut asked = asked_provider(ProviderKind::OpenaiCompatible, &provider.address);
    asked.reasoning_effort = "none".to_owned();

    let answer = ProviderOfEachKind::new(http_client())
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
        let stream = [
            calls,
            completion_chunk(json!({}), Some("stop")),
            DONE.to_owned(),
        ]
        .concat();

        let (events, failure) =
            answer_to(ProviderKind::OpenaiCompatible, FakeAnswer::stream(&stream)).await;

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
async fn ai_11_9_chat_completions_tell_their_tokens_after_the_reason_of_the_end() {
    // The usage event: `choices` is empty.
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
    let stream = AnswerWriter::new(ProviderKind::OpenaiCompatible)
        // Ollama's reasoning, which is no part of the answer (`openai/openai.go`).
        .raw(&completion_chunk(
            json!({"content": "", "reasoning": "Hidden."}),
            None,
        ))
        .text("Here")
        .reason("stop")
        .raw(&format!("data: {usage}\n\n"))
        .last_event()
        .take();

    let fake_answer = FakeAnswer::stream(&stream);
    let (events, failure) = answer_to(ProviderKind::OpenaiCompatible, fake_answer).await;

    let expected = [
        text("Here"),
        AnswerEvent::Usage(TokenUsage {
            input_tokens: 1117,
            output_tokens: 46,
        }),
        ended(AnswerEnd::Finished),
    ];
    assert_eq!(events, expected);
    assert_eq!(failure, None);
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_a_refusal_of_chat_completions_is_no_text() {
    let refusal = json!({"refusal": "I cannot help with that."});
    let stream = AnswerWriter::new(ProviderKind::OpenaiCompatible)
        .raw(&completion_chunk(refusal, None))
        .reason("stop")
        .last_event()
        .take();

    let fake_answer = FakeAnswer::stream(&stream);
    let (events, failure) = answer_to(ProviderKind::OpenaiCompatible, fake_answer).await;

    assert_eq!(events, [ended(AnswerEnd::Declined)]);
    assert_eq!(failure, None);
}

// AC: AI-11.9
#[tokio::test]
async fn ai_11_9_local_servers_give_a_status_as_the_code() {
    // llama.cpp (`format_error` in `tools/server/server-context.cpp`), inside a stream.
    let error = json!({"error": {"code": 500, "message": "secret words", "type": "server_error"}});
    let stream = AnswerWriter::new(ProviderKind::OpenaiCompatible)
        .raw(&format!("data: {error}\n\n"))
        .take();
    let fake_answer = FakeAnswer::stream(&stream);
    let (events, failure) = answer_to(ProviderKind::OpenaiCompatible, fake_answer).await;
    assert!(events.is_empty());
    let expected = ProviderFailure {
        status: Some(500),
        code: Some("server_error".to_owned()),
        ..failed(FailureKind::Refused)
    };
    assert_eq!(failure, Some(expected));

    // vLLM, before one.
    let error = json!({"error": {"message": "secret words", "type": "NotFoundError", "code": 404}});
    let fake_answer = FakeAnswer::json(404, &error);
    let failure = failure_of(ProviderKind::OpenaiCompatible, fake_answer).await;
    let expected = ProviderFailure {
        status: Some(404),
        code: Some("NotFoundError".to_owned()),
        ..failed(FailureKind::Refused)
    };
    assert_eq!(failure, expected);
}
