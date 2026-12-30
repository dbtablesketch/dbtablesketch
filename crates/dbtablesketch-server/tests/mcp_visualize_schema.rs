//! `visualize_schema` at `/mcp` (MC-02): a schema becomes a link that holds it, and nothing of it stays, over
//! the real router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is
//! set). That the links open as diagrams is in `apps/web/tests/server/mcp-link.spec.ts`, the log in
//! `mcp_log.rs`, requests without a token in `mcp_anonymous.rs`.

mod common;

use std::sync::Arc;
use std::time::Duration;

use axum::http::HeaderValue;
use axum::http::header::HOST;
use dbtablesketch_core::import::LARGEST_IMPORT_BYTES;
use dbtablesketch_core::model::Dialect;
use dbtablesketch_server::features::diagram_making::import_places::ImportPlaces;
use dbtablesketch_server::features::mcp::schema_link::LONGEST_LINK;
use dbtablesketch_server::state::AppState;
use serde_json::{Value, json};

use common::mcp_answers::{
    assert_refused_arguments, call_tool, call_tool_in_state, marked_answer, refused_names,
    tool_answer_of,
};
use common::mcp_requests::{NEWEST_REVISION, mcp_message, mcp_request};
use common::sharing_server::{SharingServer, answer_of};
use common::v1_diagrams::read_repository_file;
use common::v1_requests::make_api_token;

const TOOL_NAME: &str = "visualize_schema";
const PUBLIC_URL: &str = "https://diagrams.example.com";
const SMALL_SQL: &str = "CREATE TABLE users (id int PRIMARY KEY);";

/// Where the rules of a link are written for the app and the prompts.
const LINK_RULES_FILE: &str = "packages/core-protocol/src/link-prompts/link-rules.ts";

fn public_state(server: &SharingServer) -> AppState {
    server.state().with_public_url(Some(PUBLIC_URL.to_owned()))
}

/// The parts of the link in an answer.
#[derive(Debug, PartialEq, Eq)]
struct Link {
    /// Everything up to the question mark.
    page: String,
    driver: String,
    /// `ddl`, `dbml` or `patch`.
    key: String,
    /// The text as it stands in the link.
    encoded: String,
}

impl Link {
    /// The one link of an answer, which stands between the marks.
    fn of_answer(answer: &str) -> Self {
        let marked = marked_answer(answer);
        assert!(!marked.outside.contains("driver="), "{}", marked.outside);
        let link = marked.inside.strip_prefix("- link: ").expect("a link");
        let (page, rest) = link.split_once("?driver=").expect("a database");
        let (driver, hash) = rest.split_once('#').expect("a hash");
        let (key, encoded) = hash.split_once('=').expect("a key");
        Self {
            page: page.to_owned(),
            driver: driver.to_owned(),
            key: key.to_owned(),
            encoded: encoded.to_owned(),
        }
    }

    /// The text as a browser decodes it.
    fn text(&self) -> String {
        let mut bytes = Vec::new();
        let mut rest = self.encoded.as_bytes();
        while let Some((&first, behind)) = rest.split_first() {
            rest = behind;
            if first == b'%' {
                let (digits, behind) = rest.split_at(2);
                let digits = std::str::from_utf8(digits).expect("two digits");
                bytes.push(u8::from_str_radix(digits, 16).expect("two digits"));
                rest = behind;
            } else {
                bytes.push(first);
            }
        }
        String::from_utf8(bytes).expect("the text is UTF-8")
    }
}

fn two_table_patch() -> Value {
    json!({ "ops": [
        { "op": "table.add", "table": { "id": "users", "name": "users", "columns": [{ "id": "id", "name": "id" }] } },
        { "op": "table.add", "table": { "id": "posts", "name": "posts", "columns": [{ "id": "user_id", "name": "user_id" }] } },
    ] })
}

// AC: MC-02.1, MC-02.6
#[tokio::test]
async fn mc_02_1_each_kind_of_input_becomes_a_link_with_its_database_and_number_of_tables() {
    let server = SharingServer::start("mcp-link-kinds").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let token = Some(made.token.as_str());
    let postgresql = "CREATE TABLE users (id serial, data jsonb DEFAULT '{}'::jsonb);";
    let dbml =
        "Table users {\n  id int [pk]\n}\nTable posts {\n  user_id int [ref: > users.id]\n}\n";
    for (key, arguments, driver, counted) in [
        (
            "ddl",
            json!({ "ddl": SMALL_SQL }),
            "mysql",
            "1 table for MySQL",
        ),
        (
            "ddl",
            json!({ "ddl": postgresql }),
            "pgsql",
            "1 table for PostgreSQL",
        ),
        (
            "ddl",
            json!({ "ddl": SMALL_SQL, "dialect": "sqlite", "dbml": null, "patch": null }),
            "sqlite",
            "1 table for SQLite",
        ),
        (
            "dbml",
            json!({ "dbml": dbml, "dialect": "mariadb" }),
            "mariadb",
            "2 tables for MariaDB",
        ),
        (
            "patch",
            json!({ "patch": two_table_patch(), "dialect": "sqlserver" }),
            "sqlsrv",
            "2 tables for SQL Server",
        ),
    ] {
        let case = arguments.to_string();
        let state = public_state(&server);
        let answer = call_tool_in_state(state, TOOL_NAME, arguments.clone(), token).await;
        let text = answer.success(&case);
        assert!(text.contains(counted), "{case}: {text}");
        assert!(!text.contains("DBTABLESKETCH_PUBLIC_URL"), "{case}");
        assert!(!text.contains("as you wrote it"), "{case}: {text}");
        let link = Link::of_answer(&text);
        assert_eq!(link.page, format!("{PUBLIC_URL}/"), "{case}");
        assert_eq!(
            (link.key.as_str(), link.driver.as_str()),
            (key, driver),
            "{case}"
        );
        if key == "patch" {
            let patch: Value = serde_json::from_str(&link.text()).expect("the patch is JSON");
            assert_eq!(patch, arguments["patch"], "{case}");
        } else {
            assert_eq!(json!(link.text()), arguments[key], "{case}");
        }
    }
    server.settle_api_token_uses().await;
}

// AC: MC-02.1
#[tokio::test]
async fn mc_02_1_a_link_names_each_database_as_the_app_does() {
    let server = SharingServer::start("mcp-link-drivers").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let rules = read_repository_file(LINK_RULES_FILE);
    let (_, drivers) = rules.split_once("driverOfDialect").expect("the names");
    let (drivers, _) = drivers.split_once("};").expect("the end of the names");
    for dialect in Dialect::ALL {
        let arguments = json!({ "ddl": SMALL_SQL, "dialect": dialect });
        let answer = call_tool(&server, TOOL_NAME, arguments, &made.token).await;
        let link = Link::of_answer(&answer.success("a link"));
        let dialect = json!(dialect);
        let line = format!("{}: \"{}\"", dialect.as_str().expect("a text"), link.driver);
        assert!(drivers.contains(&line), "{line}");
    }
}

// AC: MC-02.1
#[tokio::test]
async fn mc_02_1_what_the_diagram_does_not_have_is_told_by_its_line() {
    let server = SharingServer::start("mcp-link-left-out").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let sql = format!("{SMALL_SQL}\n\nCREATE VIEW names AS SELECT id FROM users;");
    let answer = call_tool(&server, TOOL_NAME, json!({ "ddl": sql }), &made.token).await;
    let marked = marked_answer(&answer.success("a view"));
    assert!(marked.outside.contains("see line 3."), "{}", marked.outside);
    assert!(!marked.outside.contains("names"), "{}", marked.outside);
}

// AC: MC-02.2
#[tokio::test]
async fn mc_02_2_the_characters_that_end_a_link_in_markdown_are_encoded_and_read_back() {
    let server = SharingServer::start("mcp-link-characters").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let comment = "(a) 'b' *c* & #d + 100% [e](f) <g> \"h\" \\ ` 😀 é";
    let sql = format!("-- {comment}\r\n{SMALL_SQL}\n");
    let dbml = format!("// {comment}\nTable users {{\n  id int [note: 'x']\n}}\n");
    let mut patch = two_table_patch();
    patch["ops"][0]["table"]["comment"] = json!(comment);
    for (arguments, expected) in [
        (json!({ "ddl": sql }), sql.clone()),
        (json!({ "dbml": dbml }), dbml.clone()),
        (
            json!({ "patch": patch, "dialect": "mysql" }),
            patch.to_string(),
        ),
    ] {
        let answer = call_tool(&server, TOOL_NAME, arguments, &made.token).await;
        let link = Link::of_answer(&answer.success("a link"));
        assert_eq!(link.text(), expected);
        let is_plain = |byte: u8| byte.is_ascii_alphanumeric() || b"-._~%".contains(&byte);
        assert!(link.encoded.bytes().all(is_plain), "{}", link.encoded);
    }
}

// AC: MC-02.3
#[tokio::test]
async fn mc_02_3_a_link_that_is_too_long_is_not_given() {
    let server = SharingServer::start("mcp-link-length").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let link_length = |text: &str| {
        let marked = marked_answer(text);
        let link = marked.inside.strip_prefix("- link: ").expect("a link");
        link.len()
    };
    let sql_with =
        |filling: usize| json!({ "ddl": format!("{SMALL_SQL}--{}", "a".repeat(filling)) });
    let answer = call_tool(&server, TOOL_NAME, sql_with(0), &made.token).await;
    let room = LONGEST_LINK - link_length(&answer.success("a short link"));

    let answer = call_tool(&server, TOOL_NAME, sql_with(room), &made.token).await;
    assert_eq!(
        link_length(&answer.success("the longest link")),
        LONGEST_LINK
    );
    let answer = call_tool(&server, TOOL_NAME, sql_with(room + 1), &made.token).await;
    let text = answer.refusal("link_too_long", "one character more");
    assert!(text.contains("create_diagram"), "{text}");
    assert!(text.contains("File > Import"), "{text}");
}

// AC: MC-02.3
#[tokio::test]
async fn mc_02_3_what_cannot_be_read_or_has_no_table_is_told_with_its_place() {
    let server = SharingServer::start("mcp-link-unreadable").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let mut unknown_table = two_table_patch();
    unknown_table["ops"][1] = json!({ "op": "table.delete", "id": "nobody" });
    for (arguments, place) in [
        (
            json!({ "dbml": "Table users {\n  id int\n" }),
            Some("line: "),
        ),
        (
            json!({ "ddl": "\nCREATE TABLE broken (id int DEFAULT (1 +);" }),
            Some("line: 2"),
        ),
        (json!({ "ddl": "SELECT 1;" }), None),
        (json!({ "ddl": "" }), None),
        (json!({ "dbml": "// nothing" }), None),
        (
            json!({ "patch": unknown_table, "dialect": "mysql" }),
            Some("op_index: 1"),
        ),
    ] {
        let case = arguments.to_string();
        let answer = call_tool(&server, TOOL_NAME, arguments, &made.token).await;
        let text = answer.refusal("invalid_schema", &case);
        if let Some(place) = place {
            assert!(text.contains(place), "{case}: {text}");
        }
        assert!(text.ends_with("Correct this and call visualize_schema again."));
    }
}

// AC: MC-02.1, MC-07.4
#[tokio::test]
async fn mc_02_1_arguments_that_are_no_single_schema_are_named() {
    let server = SharingServer::start("mcp-link-arguments").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let cases: [(Value, &[&str]); 7] = [
        (json!({ "ddl": SMALL_SQL, "dialect": null }), &[]),
        (json!({ "ddl": 7 }), &["ddl"]),
        (json!({ "dbml": ["Table"] }), &["dbml"]),
        (json!({ "patch": "ops", "dialect": "mysql" }), &["patch"]),
        (
            json!({ "ddl": SMALL_SQL, "dialect": "oracle" }),
            &["dialect"],
        ),
        (
            json!({ "ddl": SMALL_SQL, "dialect": { "mysql": null } }),
            &["dialect"],
        ),
        (
            json!({ "ddl": SMALL_SQL, "name": "Shop", "document": {} }),
            &["document", "name"],
        ),
    ];
    assert_refused_arguments(&server, TOOL_NAME, &made.token, &cases).await;

    // What the schema of the input cannot say, since some programs take no combination at its top.
    let one_of_three = "ddl, dbml, patch";
    for (arguments, wrong_name) in [
        (json!({}), one_of_three),
        (json!({ "dialect": "mysql" }), one_of_three),
        (
            json!({ "ddl": SMALL_SQL, "dbml": "Table a {\n id int\n}" }),
            one_of_three,
        ),
        (json!({ "patch": two_table_patch() }), "dialect"),
        (
            json!({ "patch": { "ops": [] }, "dialect": "mysql" }),
            "patch",
        ),
    ] {
        let case = arguments.to_string();
        let answer = call_tool(&server, TOOL_NAME, arguments, &made.token).await;
        let text = answer.refusal("invalid_fields", &case);
        assert_eq!(refused_names(&text), [wrong_name], "{case}");
        assert!(!text.contains("document"), "{case}: {text}");
    }
}

// AC: MC-02.3, MC-06.3
#[tokio::test]
async fn mc_02_3_it_waits_in_the_queue_of_the_imports_and_what_is_too_large_does_not() {
    let server = SharingServer::start("mcp-link-queue").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let places = Arc::new(ImportPlaces::new(1, Duration::from_millis(20)));
    let state = || AppState {
        import_places: places.clone(),
        ..server.state()
    };
    let call =
        |arguments: Value| call_tool_in_state(state(), TOOL_NAME, arguments, Some(&made.token));
    let taken_place = places.take().await.expect("a place");

    let text = call(json!({ "ddl": SMALL_SQL }))
        .await
        .refusal("busy", "no place");
    assert!(
        text.ends_with("Call visualize_schema again in 30 seconds."),
        "{text}"
    );
    let over_the_limit = "a".repeat(LARGEST_IMPORT_BYTES + 1);
    let operation = json!({ "op": "diagram.update", "set": { "description": over_the_limit } });
    for (arguments, code) in [
        (json!({ "ddl": over_the_limit }), "schema_too_large"),
        (json!({ "dbml": over_the_limit }), "schema_too_large"),
        (
            json!({ "patch": { "ops": [operation] }, "dialect": "mysql" }),
            "schema_too_large",
        ),
        // No link could hold it, so nobody reads it.
        (json!({ "ddl": over_the_limit[1..] }), "link_too_long"),
    ] {
        call(arguments).await.refusal(code, code);
    }

    drop(taken_place);
    call(json!({ "ddl": SMALL_SQL })).await.success("a place");
    // The place is free again.
    drop(places.take().await.expect("the place is free again"));
    server.settle_api_token_uses().await;
}

// AC: MC-06.3
#[tokio::test]
async fn mc_06_3_no_nested_input_ends_the_process() {
    let server = SharingServer::start("mcp-link-nested").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let sql = |levels: usize| {
        let (open, close) = ("(".repeat(levels), ")".repeat(levels));
        json!({ "ddl": format!("CREATE TABLE deep (id int, total int DEFAULT {open}1{close});") })
    };
    let dbml = |levels: usize| json!({ "dbml": "Table deep {\n".repeat(levels) });
    for arguments in [sql(100_000), dbml(100_000)] {
        let answer = call_tool(&server, TOOL_NAME, arguments, &made.token).await;
        answer.refusal("link_too_long", "100,000 levels");
    }
    // As deep as a link can hold. Whether it is read is up to the import.
    call_tool(&server, TOOL_NAME, sql(7_000), &made.token).await;
    let answer = call_tool(&server, TOOL_NAME, dbml(1_500), &made.token).await;
    answer.refusal("invalid_schema", "1,500 levels");
    let nested = (0..70).fold(json!(1), |inner, _| json!([inner]));
    let patch = json!({ "ops": [{ "op": "table.add", "table": nested }] });
    let arguments = json!({ "patch": patch, "dialect": "mysql" });
    let answer = call_tool(&server, TOOL_NAME, arguments, &made.token).await;
    answer.refusal("invalid_fields", "a nested patch");

    let answer = call_tool(&server, TOOL_NAME, json!({ "ddl": SMALL_SQL }), &made.token).await;
    answer.success("the next call");
}

// AC: MC-02.4
#[tokio::test]
async fn mc_02_4_no_table_of_the_database_holds_anything_of_a_call() {
    const MARKER: &str = "customer_secret_table";
    let server = SharingServer::start("mcp-link-stores-nothing").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let right_sql = json!({ "ddl": format!("CREATE TABLE {MARKER} (id int);") });
    // The first use of a token is stored, and the clock stands still after it.
    call_tool(&server, TOOL_NAME, json!({ "ddl": SMALL_SQL }), &made.token).await;
    let contents_before = server.database.contents().await;
    let patch =
        json!({ "ops": [{ "op": "table.add", "table": { "id": MARKER, "name": MARKER } }] });
    for arguments in [
        right_sql,
        json!({ "dbml": format!("Table {MARKER} {{\n  id int\n}}") }),
        json!({ "patch": patch, "dialect": "mysql" }),
    ] {
        let answer = call_tool(&server, TOOL_NAME, arguments, &made.token).await;
        assert!(answer.success("a link").contains(MARKER));
    }
    let broken = json!({ "dbml": format!("Table {MARKER} {{") });
    let answer = call_tool(&server, TOOL_NAME, broken, &made.token).await;
    answer.refusal("invalid_schema", "a broken schema");
    let contents = server.database.contents().await;
    assert!(contents == contents_before, "a call changed the database");
    let mut rows = contents.values().flatten();
    assert!(!rows.any(|row| row.contains(MARKER)));
}

// AC: MC-02.6
#[tokio::test]
async fn mc_02_6_without_a_public_address_there_is_a_path_and_never_the_host_of_the_request() {
    let server = SharingServer::start("mcp-link-path").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let call = json!({ "name": TOOL_NAME, "arguments": { "ddl": SMALL_SQL } });
    let message = mcp_message(NEWEST_REVISION, "tools/call", call);
    for (state, page) in [
        (server.state(), "/".to_owned()),
        (public_state(&server), format!("{PUBLIC_URL}/")),
    ] {
        let mut request = mcp_request(Some(NEWEST_REVISION), &message, Some(&made.token));
        let host = HeaderValue::from_static("elsewhere.example.org");
        request.headers_mut().insert(HOST, host);
        let answer = tool_answer_of(&answer_of(state, request).await);
        let text = answer.success(&page);
        assert_eq!(Link::of_answer(&text).page, page);
        assert!(!text.contains("elsewhere"), "{text}");
        let tells_the_admin = text.contains("DBTABLESKETCH_PUBLIC_URL");
        assert_eq!(tells_the_admin, page == "/", "{text}");
    }
    server.settle_api_token_uses().await;
}
