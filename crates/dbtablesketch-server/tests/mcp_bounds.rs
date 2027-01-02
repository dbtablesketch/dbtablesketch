//! What holds for every tool of `mcp/tools.json`: no answer is too long (MC-07.6), an import waits in the one
//! queue (MC-06.3), and an unknown argument or a broken database is told as MC-07.4 says. Over the real
//! router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). That an
//! answer has at most 48,000 characters is checked for every one in `common/mcp_answers.rs`; here are the
//! calls that make each tool answer as much as it can. No assertion message prints a token.

mod common;

use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::http::{Method, StatusCode};
use dbtablesketch_server::error::INTERNAL_ERROR_MESSAGE;
use dbtablesketch_server::features::diagram_making::import_places::ImportPlaces;
use dbtablesketch_server::features::mcp::tool_list::{ToolDefinition, tool_definitions};
use dbtablesketch_server::state::AppState;
use large_diagram::large_diagram;
use serde_json::{Value, json};
use tokio::task::JoinSet;

use common::discussion_steps::owner_user_id;
use common::mcp_answers::{
    assert_refused_arguments, call_tool, call_tool_in_state, marked_answer, quoted_line,
};
use common::mcp_requests::{NEWEST_REVISION, example_arguments, send_mcp};
use common::proposal_steps::declined;
use common::sharing_server::{SharingServer, answer_of};
use common::v1_diagrams::create_diagram;
use common::v1_new_diagrams::{CREATE_PATH, diagram_count};
use common::v1_proposals::{add_example_proposal, proposal_count};
use common::v1_requests::{add_diagram, make_api_token, v1_request_with_body};

// The core's examples measure with the same diagram, and need more of it.
#[allow(dead_code)]
#[path = "../../dbtablesketch-core/examples/large_diagram/mod.rs"]
mod large_diagram;

const SMALL_SQL: &str = "CREATE TABLE users (id int PRIMARY KEY);";

/// The tools that import, and so list the code `busy`.
const IMPORTING_TOOL_NAMES: [&str; 3] = [
    "visualize_schema",
    "create_diagram",
    "propose_diagram_changes",
];

/// The tools that answer without the database, which only the check of the token asks then.
const TOOLS_WITHOUT_A_DATABASE: [&str; 2] = ["visualize_schema", "get_dialect_rules"];

/// Longer than any test waits for its place. No test waits for this to pass.
const LONG_PATIENCE: Duration = Duration::from_secs(600);

async fn read_write_token(server: &SharingServer) -> String {
    make_api_token(server, &server.owner_token, None, "read_write")
        .await
        .token
}

fn is_importing(definition: &ToolDefinition) -> bool {
    definition.error_codes.iter().any(|code| code == "busy")
}

/// The server's state with these places, which all its requests share.
fn state_with_places(server: &SharingServer, places: &Arc<ImportPlaces>) -> AppState {
    AppState {
        import_places: places.clone(),
        ..server.state()
    }
}

/// What the longest answers are about.
struct LongestSubjects {
    /// A diagram with 2,000 tables, one of them with a name longer than an answer.
    large_diagram_id: String,
    /// The name of that table.
    longest_table_name: String,
    /// A public diagram with the longest id the tools take, and a long name.
    longest_diagram_id: String,
    /// A declined proposal with the longest title and the longest reason.
    proposal_id: String,
}

/// Calls that make the tool answer as much as it can, with the code of those it refuses. A new tool needs
/// its own here.
fn longest_calls(
    tool_name: &str,
    subjects: &LongestSubjects,
) -> Vec<(Value, Option<&'static str>)> {
    let diagram_id = &subjects.large_diagram_id;
    let long_text = "a".repeat(100_000);
    let long_name = "\"".repeat(5_000);
    match tool_name {
        "visualize_schema" => {
            let filling = "a".repeat(46_800);
            vec![
                (json!({ "ddl": format!("{SMALL_SQL}\n-- {filling}") }), None),
                (json!({ "ddl": long_text }), Some("link_too_long")),
                (json!({ "ddl": "a".repeat(1_000) }), Some("invalid_schema")),
            ]
        }
        "list_diagrams" => vec![
            (json!({ "limit": 100 }), None),
            (json!({ "cursor": long_text }), Some("invalid_fields")),
        ],
        "get_schema" => {
            let known_names: Vec<String> =
                (1..=500).map(|table| format!("table_{table}")).collect();
            let unknown_names = vec!["\"".repeat(1_000); 500];
            vec![
                (json!({ "diagram_id": diagram_id, "with_ids": true }), None),
                (json!({ "diagram_id": diagram_id, "level": "simple" }), None),
                (
                    json!({ "diagram_id": diagram_id, "tables": known_names }),
                    None,
                ),
                (
                    json!({ "diagram_id": diagram_id, "tables": [subjects.longest_table_name] }),
                    None,
                ),
                (
                    json!({ "diagram_id": diagram_id, "tables": unknown_names }),
                    Some("invalid_fields"),
                ),
                (json!({ "diagram_id": long_text }), Some("not_found")),
            ]
        }
        "get_diagram_link" => vec![
            (json!({ "diagram_id": subjects.longest_diagram_id }), None),
            (json!({ "diagram_id": long_text }), Some("not_found")),
        ],
        "get_dialect_rules" => ["mysql", "mariadb", "postgresql", "sqlserver", "sqlite"]
            .into_iter()
            .flat_map(|dialect| {
                ["types", "patch"].map(|part| (json!({ "dialect": dialect, "part": part }), None))
            })
            .collect(),
        "get_proposal_status" => vec![
            (json!({ "proposal_id": subjects.proposal_id }), None),
            (json!({ "proposal_id": long_text }), Some("not_found")),
        ],
        "create_diagram" => {
            let columns = "\"a\", ".repeat(200);
            let view = format!("\nCREATE VIEW names AS SELECT {columns}id FROM users;");
            let deleting = json!({ "ops": [{ "op": "table.delete", "id": long_text }] });
            vec![
                (
                    json!({
                        "name": long_name,
                        "ddl": format!("{SMALL_SQL}{}", view.repeat(100)),
                        "dialect": "postgresql",
                    }),
                    None,
                ),
                (
                    json!({ "patch": deleting, "dialect": "mysql" }),
                    Some("invalid_schema"),
                ),
            ]
        }
        "propose_diagram_changes" => {
            let call = |operation: Value| {
                json!({
                    "diagram_id": diagram_id,
                    "title": "\"".repeat(80),
                    "message": "\"".repeat(2_000),
                    "patch": { "ops": [operation] },
                })
            };
            let table = json!({ "id": "new", "name": long_name });
            vec![
                (call(json!({ "op": "table.add", "table": table })), None),
                (
                    call(json!({ "op": "table.delete", "id": long_text })),
                    Some("invalid_schema"),
                ),
            ]
        }
        _ => panic!("{tool_name} lacks its longest answers"),
    }
}

/// Stores what the longest answers are about, and 100 diagrams with long names for the list.
async fn add_longest_subjects(server: &SharingServer, token: &str) -> LongestSubjects {
    let mut large = json!(large_diagram());
    let longest_table_name = "n".repeat(60_000);
    large["schema"]["tables"][0]["name"] = json!(longest_table_name);
    create_diagram(server, &large).await;

    let owner_id = owner_user_id(server).await;
    let created_at = "2026-12-29T10:00:00Z";
    for number in 0..100 {
        let id = format!("0193b8a0-0000-7000-9000-{number:012}");
        add_diagram(server, &id, &owner_id, None, created_at).await;
    }
    // Each letter is six characters of an address.
    let longest_diagram_id = "\u{e4}".repeat(200);
    add_diagram(server, &longest_diagram_id, &owner_id, None, created_at).await;
    let database = &server.database;
    let long_name = "\u{1}".repeat(5_000);
    database
        .execute("UPDATE diagrams SET name = ?", &[&long_name])
        .await;
    database
        .execute(
            "UPDATE diagrams SET visibility = 'public', share_id = ? WHERE id = ?",
            &["AAAAAAAAAAAAAAAAAAAAAQ", &longest_diagram_id],
        )
        .await;

    let mut proposal = example_arguments("propose_diagram_changes");
    proposal["title"] = json!("\"".repeat(80));
    let sent = call_tool(server, "propose_diagram_changes", proposal, token).await;
    let proposal_id = quoted_line(&marked_answer(&sent.success("the longest title")), "id");
    let reason = "\"".repeat(500);
    declined(server, &server.owner_token, &proposal_id, &reason).await;
    LongestSubjects {
        large_diagram_id: large["id"].as_str().expect("an id").to_owned(),
        longest_table_name,
        longest_diagram_id,
        proposal_id,
    }
}

// AC: MC-07.6
#[tokio::test]
async fn mc_07_6_no_tool_answers_more_than_fits() {
    let server = SharingServer::start("mcp-bounds-longest").await;
    let token = read_write_token(&server).await;
    let subjects = add_longest_subjects(&server, &token).await;
    let mut longest_length = 0;
    for definition in tool_definitions() {
        let tool_name = definition.name.as_str();
        let mut calls = longest_calls(tool_name, &subjects);
        // More unknown arguments than an answer names, with names longer than it repeats.
        let mut with_unknown = example_arguments(tool_name);
        for number in 0..100 {
            let name = format!("{number}{}", "\u{1}".repeat(1_000));
            with_unknown[name] = json!(1);
        }
        calls.push((with_unknown, Some("invalid_fields")));
        for (number, (arguments, refusal_code)) in calls.into_iter().enumerate() {
            let case = format!("{tool_name}, call {number}");
            // This also checks the length.
            let answer = call_tool(&server, tool_name, arguments, &token).await;
            let text = match refusal_code {
                Some(code) => answer.refusal(code, &case),
                None => answer.success(&case),
            };
            longest_length = longest_length.max(text.chars().count());
        }
    }
    assert!(longest_length > 46_800, "the calls reach for the limit");
}

// AC: MC-07.4
#[tokio::test]
async fn mc_07_4_every_tool_names_an_argument_it_does_not_have() {
    let server = SharingServer::start("mcp-bounds-arguments").await;
    add_example_proposal(&server).await;
    let token = read_write_token(&server).await;
    for definition in tool_definitions() {
        let tool_name = definition.name.as_str();
        let mut with_unknown = example_arguments(tool_name);
        with_unknown["colour"] = json!("green");
        let cases: [(Value, &[&str]); 2] = [
            (example_arguments(tool_name), &[]),
            (with_unknown, &["colour"]),
        ];
        assert_refused_arguments(&server, tool_name, &token, &cases).await;
    }
}

// AC: MC-07.4
#[tokio::test]
async fn mc_07_4_a_failing_database_is_told_without_its_cause_by_every_tool() {
    let server = SharingServer::start("mcp-bounds-failing").await;
    add_example_proposal(&server).await;
    let token = read_write_token(&server).await;
    server
        .database
        .execute("ALTER TABLE diagrams RENAME TO moved_diagrams", &[])
        .await;
    for definition in tool_definitions() {
        let tool_name = definition.name.as_str();
        let call = json!({ "name": tool_name, "arguments": example_arguments(tool_name) });
        let answer = send_mcp(&server, NEWEST_REVISION, "tools/call", call, Some(&token)).await;
        let answer = answer.json();
        if TOOLS_WITHOUT_A_DATABASE.contains(&tool_name) {
            assert_eq!(answer["result"]["isError"], false, "{tool_name}");
            continue;
        }
        assert_eq!(
            answer["error"],
            json!({ "code": -32603, "message": INTERNAL_ERROR_MESSAGE }),
            "{tool_name}"
        );
    }
}

// AC: MC-06.3
#[tokio::test]
async fn mc_06_3_every_tool_that_imports_needs_a_place_and_no_other_does() {
    let server = SharingServer::start("mcp-bounds-places").await;
    add_example_proposal(&server).await;
    let token = read_write_token(&server).await;
    let places = Arc::new(ImportPlaces::new(1, Duration::from_millis(20)));
    let taken_place = places.take().await.expect("a place");
    let call = |tool_name: &str| {
        let state = state_with_places(&server, &places);
        let arguments = example_arguments(tool_name);
        let (tool_name, token) = (tool_name.to_owned(), token.as_str());
        async move { call_tool_in_state(state, &tool_name, arguments, Some(token)).await }
    };
    let mut importing = Vec::new();
    for definition in tool_definitions() {
        let tool_name = definition.name.as_str();
        let answer = call(tool_name).await;
        if is_importing(definition) {
            let text = answer.refusal("busy", tool_name);
            let next_step = format!("Call {tool_name} again in 30 seconds.");
            assert!(text.ends_with(&next_step), "{text}");
            importing.push(tool_name);
        } else {
            answer.success(tool_name);
        }
    }
    assert_eq!(importing, IMPORTING_TOOL_NAMES);
    assert_eq!(diagram_count(&server).await, 1, "only the library");
    assert_eq!(proposal_count(&server).await, 1, "only the example");
    drop(taken_place);
    for tool_name in importing {
        call(tool_name).await.success(tool_name);
    }
    server.settle_api_token_uses().await;
}

/// Waits until this many imports wait, and fails the test when they never do.
async fn wait_for_waiting(places: &ImportPlaces, count: usize) {
    let started_at = Instant::now();
    while places.waiting_count() != count {
        assert!(
            started_at.elapsed() < Duration::from_secs(60),
            "{count} imports never wait"
        );
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
}

// AC: MC-06.3, AP-10.6
#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn mc_06_3_calls_wait_behind_the_imports_of_v1_with_or_without_a_token() {
    let server = SharingServer::start("mcp-bounds-queue").await;
    let token = read_write_token(&server).await;
    let allow_anonymous = json!({ "mcp_anonymous": true }).to_string();
    let admin = Some(server.owner_token.as_str());
    let saved = server
        .send(
            Method::PUT,
            "/api/instance/settings",
            Some(&allow_anonymous),
            admin,
        )
        .await;
    assert_eq!(saved.status, StatusCode::OK);

    let places = Arc::new(ImportPlaces::new(1, LONG_PATIENCE));
    let taken_place = places.take().await.expect("a place");
    let mut imports_of_v1 = JoinSet::new();
    let body = json!({ "ddl": SMALL_SQL }).to_string();
    for _ in 0..10 {
        let request = v1_request_with_body(Method::POST, CREATE_PATH, Some(&token), body.clone());
        imports_of_v1.spawn(answer_of(state_with_places(&server, &places), request));
    }
    wait_for_waiting(&places, 10).await;

    let with_token = IMPORTING_TOOL_NAMES.map(|tool_name| (tool_name, Some(token.clone())));
    let mut calls = JoinSet::new();
    for (tool_name, token) in with_token.into_iter().chain([("visualize_schema", None)]) {
        let state = state_with_places(&server, &places);
        calls.spawn(async move {
            let arguments = example_arguments(tool_name);
            call_tool_in_state(state, tool_name, arguments, token.as_deref()).await
        });
    }
    wait_for_waiting(&places, 14).await;
    assert!(calls.try_join_next().is_none(), "none is answered yet");

    drop(taken_place);
    for answer in calls.join_all().await {
        answer.success("once it has a place");
    }
    for answer in imports_of_v1.join_all().await {
        assert_eq!(answer.status, StatusCode::CREATED);
    }
    assert_eq!(places.waiting_count(), 0);
    // The library, ten through `/v1` and one through `/mcp`.
    assert_eq!(diagram_count(&server).await, 12);
    server.settle_api_token_uses().await;
}
