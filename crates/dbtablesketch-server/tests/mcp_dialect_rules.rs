//! `get_dialect_rules` at `/mcp` (MC-03.5), over the real router and a real database (SQLite, or PostgreSQL
//! when `DBTABLESKETCH_TEST_DATABASE_URL` is set). That no answer is too long is checked for every one in
//! `common/mcp_answers.rs`.

mod common;

use dbtablesketch_core::model::Dialect;
use serde_json::{Value, json};

use common::mcp_answers::{argument_validator, call_tool, tool_answer_of};
use common::mcp_requests::{NEWEST_REVISION, send_mcp};
use common::sharing_server::SharingServer;
use common::v1_diagrams::{read_repository_file, read_repository_json};
use common::v1_requests::{make_api_token, v1_get};

const TOOL_NAME: &str = "get_dialect_rules";

fn dialect_names() -> [String; 5] {
    Dialect::ALL.map(|dialect| {
        let name = json!(dialect);
        name.as_str().expect("a dialect is a text").to_owned()
    })
}

// AC: MC-03.5
#[tokio::test]
async fn mc_03_5_the_types_are_those_of_the_api_one_a_line() {
    let server = SharingServer::start("mcp-types").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    for dialect in dialect_names() {
        let arguments = json!({ "dialect": dialect, "part": "types" });
        let answer = call_tool(&server, TOOL_NAME, arguments, &made.token).await;
        let text = answer.success(&dialect);
        let lines: Vec<&str> = text.lines().filter(|line| line.starts_with("- ")).collect();

        let path = format!("/v1/data-types?dialect={dialect}");
        let of_api = v1_get(&server, &path, Some(&made.token)).await.json();
        let types = of_api["data"]["types"].as_array().expect("a list");
        assert_eq!(lines.len(), types.len(), "{dialect}");
        for (line, data_type) in lines.iter().zip(types) {
            let text_of = |field: &str| data_type[field].as_str().expect("a text");
            let beginning = format!("- {}: {}.", text_of("name"), text_of("description"));
            assert!(line.starts_with(&beginning), "{dialect}: {line}");
        }
    }
}

// AC: MC-03.5, MC-07.6
#[tokio::test]
async fn mc_03_5_the_format_of_a_patch_is_the_published_one_with_its_limits() {
    let server = SharingServer::start("mcp-patch-rules").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let contract = read_repository_file("packages/core-protocol/schema-patch-contract.json");
    // The file the editor's own tool reads: the server's limits are the same.
    let limits = read_repository_json("packages/core-protocol/proposal-limits.json");
    let limit = |name: &str| limits[name].as_u64().expect("a number");
    let expected_limits = format!(
        "a title has 1 to {} characters, a message at most {}, and an input at most {} MB.",
        limit("longest_title"),
        limit("longest_message"),
        limit("largest_input_bytes") / (1024 * 1024),
    );
    for dialect in dialect_names() {
        let arguments = json!({ "dialect": dialect, "part": "patch" });
        let answer = call_tool(&server, TOOL_NAME, arguments, &made.token).await;
        let text = answer.success(&dialect);
        let introduction = text.strip_suffix(&contract).expect("the published bytes");
        assert!(introduction.contains(&expected_limits), "{introduction}");
    }
}

// AC: MC-03.5, MC-07.4
#[tokio::test]
async fn mc_03_5_the_schema_and_the_tool_refuse_the_same_arguments() {
    let server = SharingServer::start("mcp-rules-refused").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let validator = argument_validator(TOOL_NAME);
    let cases: [(Value, &[&str]); 13] = [
        (json!({ "dialect": "sqlite", "part": "types" }), &[]),
        (json!({}), &["dialect", "part"]),
        (json!({ "part": "patch" }), &["dialect"]),
        (json!({ "dialect": "mysql" }), &["part"]),
        (json!({ "dialect": null, "part": "types" }), &["dialect"]),
        (
            json!({ "dialect": "oracle", "part": "types" }),
            &["dialect"],
        ),
        (json!({ "dialect": "MySQL", "part": "types" }), &["dialect"]),
        (
            json!({ "dialect": ["mysql"], "part": "types" }),
            &["dialect"],
        ),
        (
            json!({ "dialect": { "mysql": null }, "part": "types" }),
            &["dialect"],
        ),
        (
            json!({ "dialect": "mysql", "part": "marmalade" }),
            &["part"],
        ),
        (json!({ "dialect": "mysql", "part": 1 }), &["part"]),
        (
            json!({ "dialect": "mysql", "part": "types", "driver": "mysql" }),
            &["driver"],
        ),
        (
            json!({ "dialect": "mysql", "part": "types", "driver": null }),
            &["driver"],
        ),
    ];
    for (arguments, wrong_names) in cases {
        let case = arguments.to_string();
        assert_eq!(
            validator.is_valid(&arguments),
            wrong_names.is_empty(),
            "{case}"
        );
        let answer = call_tool(&server, TOOL_NAME, arguments, &made.token).await;
        if wrong_names.is_empty() {
            answer.success(&case);
            continue;
        }
        let text = answer.refusal("invalid_fields", &case);
        let lines: Vec<&str> = text.lines().filter(|line| line.starts_with("- ")).collect();
        assert_eq!(lines.len(), wrong_names.len(), "{case}: {text}");
        for (line, name) in lines.iter().zip(wrong_names) {
            assert!(
                line.starts_with(&format!("- \"{name}\": ")),
                "{case}: {line}"
            );
            let values = match *name {
                "dialect" => dialect_names().to_vec(),
                "part" => vec!["types".to_owned(), "patch".to_owned()],
                _ => Vec::new(),
            };
            assert!(values.iter().all(|value| line.contains(value)), "{line}");
        }
        assert!(!text.contains("marmalade"), "{text}");
    }

    // A call without any arguments is one with none of them.
    let call = json!({ "name": TOOL_NAME });
    let answer = send_mcp(
        &server,
        NEWEST_REVISION,
        "tools/call",
        call,
        Some(&made.token),
    )
    .await;
    tool_answer_of(&answer).refusal("invalid_fields", "no arguments");
}
