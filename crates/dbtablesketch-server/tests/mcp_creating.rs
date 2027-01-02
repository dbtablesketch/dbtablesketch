//! `create_diagram` at `/mcp` (MC-04.1, MC-04.2): an agent stores a new diagram in the token's place, and a
//! refusal stores nothing, over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). The same call sent twice is in `mcp_equal_calls.rs`. No
//! assertion message prints a token.

mod common;

use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::http::{Method, StatusCode};
use dbtablesketch_core::import::LARGEST_IMPORT_BYTES;
use dbtablesketch_server::features::diagram_making::import_places::ImportPlaces;
use dbtablesketch_server::state::AppState;
use serde_json::{Value, json};

use common::mcp_answers::{
    assert_refused_arguments, call_tool, call_tool_in_state, marked_answer, quoted_line,
    refused_names,
};
use common::mcp_requests::{NEWEST_REVISION, mcp_message, tool_list_request};
use common::sharing_server::{SharingServer, answer_of};
use common::team_server::{MEMBER_USER_ID, TeamServer};
use common::v1_new_diagrams::{diagram_count, opened_in_editor};
use common::v1_requests::{make_api_token, v1_get};

const TOOL_NAME: &str = "create_diagram";
const PUBLIC_URL: &str = "https://diagrams.example.com";
const SMALL_SQL: &str = "CREATE TABLE users (id int PRIMARY KEY);";
const SMALL_DBML: &str = "Table users {\n  id int [pk]\n}\nTable posts {\n  id int [pk]\n}\n";

/// Longer than any test waits for its place. No test waits for this to pass.
const LONG_PATIENCE: Duration = Duration::from_secs(600);

fn small_patch() -> Value {
    json!({ "ops": [
        { "op": "table.add", "table": { "id": "users", "name": "users", "columns": [{ "id": "id", "name": "id" }] } },
    ] })
}

/// A server with one import place that is taken, so that whatever gets as far as an import waits.
fn state_with_places(server: &SharingServer, places: &Arc<ImportPlaces>) -> AppState {
    AppState {
        import_places: places.clone(),
        ..server.state()
    }
}

async fn read_write_token(server: &SharingServer) -> String {
    make_api_token(server, &server.owner_token, None, "read_write")
        .await
        .token
}

async fn key_count(server: &SharingServer) -> i64 {
    let count_keys = "SELECT COUNT(*) FROM api_idempotency_keys";
    server.database.count(count_keys, &[]).await
}

// AC: MC-04.1, MC-04.2
#[tokio::test]
async fn mc_04_1_each_kind_of_input_makes_a_diagram_that_is_there_with_the_answer() {
    let server = SharingServer::start("mcp-creating").await;
    let token = read_write_token(&server).await;
    for (arguments, name, dialect, counted) in [
        (
            json!({ "ddl": SMALL_SQL }),
            "Imported diagram",
            "mysql",
            "1 table.",
        ),
        (
            json!({ "dbml": SMALL_DBML, "name": "Blog", "dialect": "postgresql", "ddl": null }),
            "Blog",
            "postgresql",
            "2 tables.",
        ),
        (
            json!({ "patch": small_patch(), "name": "Shop", "dialect": "sqlite" }),
            "Shop",
            "sqlite",
            "1 table.",
        ),
    ] {
        let case = arguments.to_string();
        let count_before = diagram_count(&server).await;
        let state = server.state().with_public_url(Some(PUBLIC_URL.to_owned()));
        let answer = call_tool_in_state(state, TOOL_NAME, arguments, Some(&token)).await;
        let answer = marked_answer(&answer.success(&case));
        assert!(answer.outside.contains(counted), "{}", answer.outside);
        assert!(answer.outside.contains("It is private"), "{case}");
        assert!(!answer.outside.contains("as you wrote it"), "{case}");
        assert!(!answer.outside.contains("are paths"), "{case}");
        assert_eq!(quoted_line(&answer, "name"), name, "{case}");
        let database = format!("- database: {dialect}");
        assert!(answer.inside.contains(&database), "{}", answer.inside);

        let diagram_id = quoted_line(&answer, "id");
        let address = format!("- address: {PUBLIC_URL}/d/{diagram_id}");
        assert!(answer.inside.contains(&address), "{}", answer.inside);
        assert_eq!(diagram_count(&server).await, count_before + 1, "{case}");
        let opened = opened_in_editor(&server, &server.owner_token, &diagram_id).await;
        let tables = opened["document"]["schema"]["tables"].as_array();
        let table_names: Vec<&Value> = tables
            .expect("tables")
            .iter()
            .map(|table| &table["name"])
            .collect();
        assert!(table_names.contains(&&json!("users")), "{case}");
        let read = v1_get(&server, &format!("/v1/diagrams/{diagram_id}"), Some(&token)).await;
        assert_eq!(read.json()["data"]["visibility"], "private", "{case}");
    }
    let answer = call_tool(&server, TOOL_NAME, json!({ "ddl": SMALL_SQL }), &token).await;
    let answer = marked_answer(&answer.success("without a public URL"));
    assert!(answer.outside.contains("are paths"), "{}", answer.outside);
    assert!(
        answer.inside.contains("- address: /d/"),
        "{}",
        answer.inside
    );
}

// AC: MC-04.1, MC-07.5
#[tokio::test]
async fn mc_04_1_what_was_not_kept_is_told_between_the_marks_up_to_twenty() {
    let server = SharingServer::start("mcp-creating-notes").await;
    let token = read_write_token(&server).await;
    for (view_count, shown_count, sentence) in [
        (1, 1, "Each place is named below"),
        (23, 20, "there are 3 more"),
    ] {
        let views: String = (0..view_count)
            .map(|number| format!("\nCREATE VIEW ignore_this_{number} AS SELECT id FROM users;"))
            .collect();
        let arguments = json!({ "ddl": format!("{SMALL_SQL}{views}"), "dialect": "mysql" });
        let answer = call_tool(&server, TOOL_NAME, arguments, &token).await;
        let answer = marked_answer(&answer.success(sentence));
        assert!(answer.outside.contains(sentence), "{}", answer.outside);
        assert!(!answer.outside.contains("ignore_this"), "{sentence}");
        let notes: Vec<&str> = answer
            .inside
            .lines()
            .filter(|line| line.starts_with("- line "))
            .collect();
        assert_eq!(notes.len(), shown_count, "{notes:?}");
        assert!(notes[0].starts_with("- line 2: \"Left out: "), "{notes:?}");
        assert!(notes[0].contains("ignore_this_0"), "{notes:?}");
    }
}

// AC: MC-04.1
#[tokio::test]
async fn mc_04_1_an_input_that_makes_no_diagram_stores_nothing() {
    let server = SharingServer::start("mcp-creating-unreadable").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let mut unknown_table = small_patch();
    let deleting = json!({ "op": "table.delete", "id": "nobody" });
    unknown_table["ops"]
        .as_array_mut()
        .expect("a list")
        .push(deleting);
    for (arguments, place) in [
        (
            json!({ "dbml": "Table users {\n  id int\n" }),
            Some("line: "),
        ),
        (json!({ "ddl": "SELECT 1;" }), None),
        (
            json!({ "patch": unknown_table, "dialect": "mysql" }),
            Some("op_index: 1"),
        ),
    ] {
        let case = arguments.to_string();
        let answer = call_tool(&server, TOOL_NAME, arguments, &token).await;
        let text = answer.refusal("invalid_schema", &case);
        if let Some(place) = place {
            assert!(text.contains(place), "{case}: {text}");
        }
        assert!(text.ends_with("Correct this and call create_diagram again."));
    }
    assert_eq!(diagram_count(&server).await, count_before);
    assert_eq!(key_count(&server).await, 0, "every key is free again");
}

// AC: MC-04.1, MC-07.4
#[tokio::test]
async fn mc_04_1_wrong_arguments_are_named_and_store_nothing() {
    let server = SharingServer::start("mcp-creating-arguments").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let cases: [(Value, &[&str]); 5] = [
        (
            json!({ "ddl": SMALL_SQL, "name": 7, "dialect": "oracle" }),
            &["name", "dialect"],
        ),
        (json!({ "ddl": 7 }), &["ddl"]),
        (json!({ "dbml": ["Table"] }), &["dbml"]),
        (json!({ "patch": "ops", "dialect": "mysql" }), &["patch"]),
        (
            json!({ "ddl": SMALL_SQL, "document": {}, "team_id": "a" }),
            &["document", "team_id"],
        ),
    ];
    assert_refused_arguments(&server, TOOL_NAME, &token, &cases).await;

    // What the schema of the input does not say.
    let one_of_three = "ddl, dbml, patch";
    for (arguments, wrong_name) in [
        (json!({ "name": "Shop" }), one_of_three),
        (
            json!({ "ddl": SMALL_SQL, "dbml": SMALL_DBML }),
            one_of_three,
        ),
        (json!({ "ddl": SMALL_SQL, "name": "  " }), "name"),
        (json!({ "ddl": SMALL_SQL, "name": "a\0b" }), "name"),
        (json!({ "patch": small_patch() }), "dialect"),
    ] {
        let case = arguments.to_string();
        let answer = call_tool(&server, TOOL_NAME, arguments, &token).await;
        let text = answer.refusal("invalid_fields", &case);
        assert_eq!(refused_names(&text), [wrong_name], "{case}");
    }
    assert_eq!(diagram_count(&server).await, count_before);
    assert_eq!(key_count(&server).await, 0);

    let right = json!({ "ddl": SMALL_SQL, "dbml": null, "name": null, "dialect": null });
    assert_refused_arguments(&server, TOOL_NAME, &token, &[(right, &[])]).await;
    assert_eq!(diagram_count(&server).await, count_before + 1);
}

// AC: MC-04.1, MC-04.2, MC-06.3
#[tokio::test]
async fn mc_04_2_too_large_an_input_or_too_long_a_wait_stores_nothing() {
    let server = SharingServer::start("mcp-creating-bounds").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let places = Arc::new(ImportPlaces::new(1, Duration::from_millis(20)));
    let taken_place = places.take().await.expect("a place");
    let call = |arguments: Value| {
        let state = state_with_places(&server, &places);
        call_tool_in_state(state, TOOL_NAME, arguments, Some(&token))
    };
    let over_the_limit = "a".repeat(LARGEST_IMPORT_BYTES + 1);
    let operation = json!({ "op": "diagram.update", "set": { "description": over_the_limit } });
    for arguments in [
        json!({ "ddl": over_the_limit }),
        json!({ "dbml": over_the_limit }),
        json!({ "patch": { "ops": [operation] }, "dialect": "mysql" }),
    ] {
        let answer = call(arguments).await;
        answer.refusal("schema_too_large", "over the import's limit");
    }
    let busy = call(json!({ "ddl": SMALL_SQL })).await;
    let text = busy.refusal("busy", "no place");
    assert!(
        text.ends_with("Call create_diagram again in 30 seconds."),
        "{text}"
    );
    assert_eq!(diagram_count(&server).await, count_before);
    assert_eq!(key_count(&server).await, 0, "the call can be sent again");
    drop(taken_place);
    call(json!({ "ddl": SMALL_SQL })).await.success("a place");
    assert_eq!(diagram_count(&server).await, count_before + 1);

    // The message fits, and the diagram made from it does not.
    let tables: String = (0..20)
        .map(|number| format!("CREATE TABLE t{number} (a int, b int);"))
        .collect();
    let arguments = json!({ "ddl": tables });
    let call = json!({ "name": TOOL_NAME, "arguments": arguments });
    let message = mcp_message(NEWEST_REVISION, "tools/call", call);
    let small_state = server
        .state()
        .with_max_diagram_bytes(message.to_string().len());
    let answer = call_tool_in_state(small_state, TOOL_NAME, arguments, Some(&token)).await;
    answer.refusal("diagram_too_large", "over the server's limit");
    assert_eq!(diagram_count(&server).await, count_before + 1);
    server.settle_api_token_uses().await;
}

// AC: MC-04.1
#[tokio::test]
async fn mc_04_1_nested_inputs_store_nothing_and_the_next_call_is_answered() {
    let server = SharingServer::start("mcp-creating-nested").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let (open, close) = ("(".repeat(100_000), ")".repeat(100_000));
    for arguments in [
        json!({ "ddl": format!("CREATE TABLE deep (id int, total int DEFAULT {open}1{close});") }),
        json!({ "dbml": "Table deep {\n".repeat(100_000) }),
    ] {
        let answer = call_tool(&server, TOOL_NAME, arguments, &token).await;
        answer.refusal("invalid_schema", "100,000 levels");
    }
    assert_eq!(diagram_count(&server).await, count_before);
    let answer = call_tool(&server, TOOL_NAME, json!({ "ddl": SMALL_SQL }), &token).await;
    answer.success("the next call");
}

// AC: MC-04.1
#[tokio::test]
async fn mc_04_1_a_teams_token_makes_it_in_the_team_with_the_grants_of_a_new_one() {
    let team_server = TeamServer::start("mcp-creating-team").await;
    let server = &team_server.server;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let everyone = team_server.everyone_group_id().await;
    let team_id = Some(team_server.team_id.as_str());
    let of_team = make_api_token(server, &server.member_token, team_id, "read_write").await;

    let answer = call_tool(
        server,
        TOOL_NAME,
        json!({ "ddl": SMALL_SQL }),
        &of_team.token,
    )
    .await;
    let diagram_id = quoted_line(&marked_answer(&answer.success("in the team")), "id");
    let in_team =
        "SELECT COUNT(*) FROM diagrams WHERE id = ? AND team_id = ? AND owner_user_id IS NULL";
    let values = [diagram_id.as_str(), team_server.team_id.as_str()];
    assert_eq!(server.database.count(in_team, &values).await, 1);
    let grants_of = async |sql: &'static str| server.database.text_rows(sql, &[&diagram_id]).await;
    let to_people = "SELECT user_id, level FROM diagram_user_grants WHERE diagram_id = ?";
    assert_eq!(grants_of(to_people).await, [[MEMBER_USER_ID, "admin"]]);
    let to_groups = "SELECT group_id, level FROM diagram_group_grants WHERE diagram_id = ?";
    assert_eq!(grants_of(to_groups).await, [[everyone.as_str(), "edit"]]);
}

// AC: MC-04.1
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn mc_04_1_who_has_left_the_team_makes_none_there_also_when_the_import_waited() {
    let team_server = TeamServer::start("mcp-creating-left").await;
    let server = &team_server.server;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let team_id = Some(team_server.team_id.as_str());
    let of_team = make_api_token(server, &server.member_token, team_id, "read_write").await;
    let count_before = diagram_count(server).await;
    let places = Arc::new(ImportPlaces::new(1, LONG_PATIENCE));
    let taken_place = places.take().await.expect("a place");
    let waiting = tokio::spawn({
        let (state, token) = (state_with_places(server, &places), of_team.token.clone());
        let arguments = json!({ "ddl": SMALL_SQL });
        async move { call_tool_in_state(state, TOOL_NAME, arguments, Some(&token)).await }
    });
    let started_at = Instant::now();
    while places.waiting_count() == 0 {
        assert!(started_at.elapsed() < Duration::from_secs(60), "it waits");
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
    let left_path = team_server.team_path("/members/me");
    let left = server
        .send(Method::DELETE, &left_path, None, Some(&server.member_token))
        .await;
    assert_eq!(left.status, StatusCode::NO_CONTENT);
    drop(taken_place);
    let answer = waiting.await.expect("the call is answered");
    let text = answer.refusal("not_found", "left while the import waited");
    assert!(text.contains("Nothing was stored."), "{text}");

    let next = answer_of(server.state(), tool_list_request(Some(&of_team.token))).await;
    assert_eq!(next.status, StatusCode::UNAUTHORIZED, "the token has ended");
    assert_eq!(diagram_count(server).await, count_before);
}
