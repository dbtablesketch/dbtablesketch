//! The tools of `/mcp` as `mcp/tools.json` describes them (MC-07.1 to MC-07.4), over the real router and a
//! real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message
//! prints a token.

mod common;

use axum::http::StatusCode;
use dbtablesketch_server::features::api_tokens::api_token::ApiTokenScope;
use dbtablesketch_server::features::mcp::tool_list::{TOOLS_FILE, tool_definitions};
use dbtablesketch_server::features::mcp::tools::registered_tools;
use serde_json::{Value, json};

use common::mcp_answers::{argument_validator, call_tool, tool_answer_of};
use common::mcp_requests::{NEWEST_REVISION, SPOKEN_REVISIONS, assert_mcp_error, send_mcp};
use common::sharing_server::SharingServer;
use common::v1_requests::make_api_token;

/// The eight tools, in the order an agent gets them.
const TOOL_NAMES: [&str; 8] = [
    "visualize_schema",
    "list_diagrams",
    "get_schema",
    "get_diagram_link",
    "get_dialect_rules",
    "get_proposal_status",
    "create_diagram",
    "propose_diagram_changes",
];

/// The tools that only a `read_write` token has.
const WRITING_TOOL_NAMES: [&str; 2] = ["create_diagram", "propose_diagram_changes"];

/// The tools that are described and not built yet. Each part of the plan takes its own out.
const TOOLS_WITHOUT_A_FUNCTION_YET: [&str; 7] = [
    "visualize_schema",
    "list_diagrams",
    "get_schema",
    "get_diagram_link",
    "get_proposal_status",
    "create_diagram",
    "propose_diagram_changes",
];

const INVALID_PARAMETERS: i64 = -32602;

fn is_offered(tool_name: &str) -> bool {
    !TOOLS_WITHOUT_A_FUNCTION_YET.contains(&tool_name)
}

/// The tools of the file as the protocol lists them: without the fields that are only ours.
fn expected_list(is_expected: impl Fn(&str) -> bool) -> Vec<Value> {
    let file: Value = serde_json::from_str(TOOLS_FILE).expect("the file is JSON");
    let mut tools = file["tools"].as_array().expect("a list").clone();
    tools.retain(|tool| is_expected(tool["name"].as_str().expect("a name")));
    for tool in &mut tools {
        let fields = tool.as_object_mut().expect("an object");
        for own_field in ["scope", "errorCodes"] {
            assert!(fields.remove(own_field).is_some(), "{own_field}");
        }
    }
    tools
}

async fn listed_tools(server: &SharingServer, revision: &str, token: &str) -> Value {
    let answer = send_mcp(server, revision, "tools/list", json!({}), Some(token)).await;
    assert_eq!(answer.status, StatusCode::OK, "{revision}");
    answer.json()["result"].clone()
}

// AC: MC-07.1
#[tokio::test]
async fn mc_07_1_the_list_is_the_file_and_each_tool_has_its_function() {
    let described: Vec<&str> = tool_definitions()
        .iter()
        .map(|definition| definition.name.as_str())
        .collect();
    assert_eq!(described, TOOL_NAMES);

    let mut functions: Vec<&str> = registered_tools().iter().map(|tool| tool.name()).collect();
    functions.extend(TOOLS_WITHOUT_A_FUNCTION_YET);
    functions.sort_unstable();
    let mut expected = TOOL_NAMES;
    expected.sort_unstable();
    assert_eq!(functions, expected, "one function for each tool");

    let server = SharingServer::start("mcp-tool-list").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    for revision in SPOKEN_REVISIONS {
        let listed = listed_tools(&server, revision, &made.token).await;
        assert_eq!(
            listed["tools"],
            json!(expected_list(is_offered)),
            "{revision}"
        );
        assert!(listed.get("nextCursor").is_none(), "{revision}");

        let next_page = json!({ "cursor": "2" });
        let answer = send_mcp(
            &server,
            revision,
            "tools/list",
            next_page,
            Some(&made.token),
        )
        .await;
        assert_mcp_error(&answer, StatusCode::OK, INVALID_PARAMETERS, revision);
    }
}

// AC: MC-07.1
#[tokio::test]
async fn mc_07_1_each_tool_says_what_it_takes_and_what_can_go_wrong() {
    for definition in tool_definitions() {
        let name = &definition.name;
        assert!(!definition.title.is_empty(), "{name}");
        assert!(definition.description.contains("Use it "), "{name}");
        assert!(!definition.error_codes.is_empty(), "{name}");
        let mut codes = definition.error_codes.clone();
        codes.sort_unstable();
        codes.dedup();
        assert_eq!(codes.len(), definition.error_codes.len(), "{name}");

        argument_validator(name);
        let schema = json!(definition.input_schema);
        assert_eq!(schema["type"], "object", "{name}");
        assert_eq!(schema["additionalProperties"], false, "{name}");
        // Some programs take no tool whose schema has one of these at the top.
        for combination in ["oneOf", "anyOf", "allOf"] {
            assert!(schema.get(combination).is_none(), "{name}");
        }
        let required = schema["required"].as_array().cloned().unwrap_or_default();
        for (argument, rules) in schema["properties"].as_object().expect("an object") {
            let description = rules["description"].as_str().unwrap_or_default();
            assert!(!description.is_empty(), "{name}: {argument}");
            // An optional argument that is null counts as left out.
            let types = rules["type"].as_array().cloned().unwrap_or_default();
            assert_eq!(
                types.contains(&json!("null")),
                !required.contains(&json!(argument)),
                "{name}: {argument}"
            );
        }
    }
}

// AC: MC-07.2
#[tokio::test]
async fn mc_07_2_the_list_depends_on_the_scope_alone() {
    for definition in tool_definitions() {
        let name = definition.name.as_str();
        let writes = WRITING_TOOL_NAMES.contains(&name);
        assert_eq!(
            definition.scope == ApiTokenScope::ReadWrite,
            writes,
            "{name}"
        );
        let codes = &definition.error_codes;
        let lists_scope = codes.iter().any(|code| code == "insufficient_scope");
        assert_eq!(lists_scope, writes, "{name}");
    }

    let server = SharingServer::start("mcp-tool-scopes").await;
    for session_token in [&server.owner_token, &server.member_token] {
        for scope in ["read", "read_write"] {
            let made = make_api_token(&server, session_token, None, scope).await;
            let listed = listed_tools(&server, NEWEST_REVISION, &made.token).await;
            let expected = expected_list(|name| {
                is_offered(name) && (scope == "read_write" || !WRITING_TOOL_NAMES.contains(&name))
            });
            assert_eq!(listed["tools"], json!(expected), "{scope}");
            assert_eq!(listed["cacheScope"], "private", "{scope}");
            assert_eq!(listed["ttlMs"], 300_000, "{scope}");
        }
    }
}

// AC: MC-07.2
#[tokio::test]
async fn mc_07_2_a_tool_outside_the_list_needs_another_scope_and_an_unknown_one_is_told_so() {
    let server = SharingServer::start("mcp-tool-outside").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    // The first use of a token is stored, and the clock stands still after it.
    listed_tools(&server, NEWEST_REVISION, &made.token).await;
    let contents_before = server.database.contents().await;
    let offered_writing = WRITING_TOOL_NAMES
        .into_iter()
        .filter(|name| is_offered(name));
    for name in offered_writing {
        // The scope counts before the arguments.
        let answer = call_tool(&server, name, json!({ "nothing": 1 }), &made.token).await;
        let text = answer.refusal("insufficient_scope", name);
        assert!(text.contains("read_write"), "{text}");
    }
    let unknown_names = [
        "no_such_tool",
        "",
        "Get_Dialect_Rules",
        "get_dialect_rules ",
    ];
    for name in unknown_names
        .into_iter()
        .chain(TOOLS_WITHOUT_A_FUNCTION_YET)
    {
        for revision in ["2025-11-25", "2025-06-18"] {
            let call = json!({ "name": name, "arguments": {} });
            let answer = send_mcp(&server, revision, "tools/call", call, Some(&made.token)).await;
            assert_mcp_error(&answer, StatusCode::OK, INVALID_PARAMETERS, name);
        }
    }
    assert!(
        server.database.contents().await == contents_before,
        "a refusal changed the database"
    );
}

// AC: MC-07.3
#[tokio::test]
async fn mc_07_3_the_annotations_say_which_tools_write() {
    let expected_hints = |name: &str| {
        if WRITING_TOOL_NAMES.contains(&name) {
            json!({
                "readOnlyHint": false,
                "destructiveHint": false,
                "idempotentHint": true,
                "openWorldHint": false,
            })
        } else {
            json!({ "readOnlyHint": true, "openWorldHint": false })
        }
    };
    for definition in tool_definitions() {
        let name = definition.name.as_str();
        assert_eq!(
            json!(definition.annotations),
            expected_hints(name),
            "{name}"
        );
    }
    let server = SharingServer::start("mcp-tool-hints").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let listed = listed_tools(&server, NEWEST_REVISION, &made.token).await;
    for tool in listed["tools"].as_array().expect("a list") {
        let name = tool["name"].as_str().expect("a name");
        assert_eq!(tool["annotations"], expected_hints(name), "{name}");
    }
}

// AC: MC-07.4
#[tokio::test]
async fn mc_07_4_what_a_call_got_wrong_is_a_result_in_every_revision() {
    let server = SharingServer::start("mcp-tool-refusals").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let mut texts = Vec::new();
    for revision in SPOKEN_REVISIONS {
        let call = json!({
            "name": "get_dialect_rules",
            "arguments": { "dialect": "mysql", "part": "types", "colour": "green" },
        });
        let answer = send_mcp(&server, revision, "tools/call", call, Some(&made.token)).await;
        texts.push(tool_answer_of(&answer).refusal("invalid_fields", revision));
    }
    assert_eq!(
        texts[0],
        "invalid_fields: Some fields need changes.\n\n\
         - \"colour\": This tool has no such argument. Leave it out.\n\n\
         Correct this and call get_dialect_rules again."
    );
    assert!(texts.iter().all(|text| *text == texts[0]));
}
