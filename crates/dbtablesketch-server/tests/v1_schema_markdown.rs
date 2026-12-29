//! A schema at `/v1` as Markdown (AP-04.3), over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The texts it is held to are those of the
//! app's own export, `packages/core-protocol/fixtures/export/`.

mod common;

use axum::http::header::{ACCEPT, CONTENT_TYPE, SET_COOKIE, VARY};
use axum::http::{HeaderValue, Method, StatusCode};
use serde_json::{Value, json};

use common::openapi_answers::{assert_described, openapi_document};
use common::sharing_server::{Answer, SharingServer};
use common::v1_diagrams::{
    EVERY_FIELD_PATH, create_diagram, delete_diagram, read_repository_file, read_repository_json,
    schema_path,
};
use common::v1_requests::{assert_v1_answer, make_api_token, v1_library_path, v1_request};

const EXPORT_FIXTURES: &str = "packages/core-protocol/fixtures/export";

/// Each case of the export's golden files with its diagram.
const GOLDEN_CASES: [(&str, &str); 7] = [
    ("every-field", EVERY_FIELD_PATH),
    (
        "markdown-hard-text",
        "packages/core-protocol/fixtures/export/diagrams/markdown-hard-text.dbts.json",
    ),
    (
        "online-shop-mariadb",
        "packages/core-protocol/fixtures/online-shop/mariadb.dbts.json",
    ),
    (
        "online-shop-mysql",
        "packages/core-protocol/fixtures/online-shop/mysql.dbts.json",
    ),
    (
        "online-shop-postgresql",
        "packages/core-protocol/fixtures/online-shop/postgresql.dbts.json",
    ),
    (
        "online-shop-sqlite",
        "packages/core-protocol/fixtures/online-shop/sqlite.dbts.json",
    ),
    (
        "online-shop-sqlserver",
        "packages/core-protocol/fixtures/online-shop/sqlserver.dbts.json",
    ),
];

/// The one case the short level has no golden file for.
const CASE_WITHOUT_SIMPLE: &str = "markdown-hard-text";

/// What the app exports as Markdown for AI for the case's whole diagram.
fn exported_markdown(case_name: &str) -> String {
    let entries = read_repository_json(&format!("{EXPORT_FIXTURES}/{case_name}.json"));
    let mut entries = entries.as_array().expect("a list").iter();
    let whole = entries
        .find(|entry| entry["format"] == "markdown_ai" && entry["scope"] == "all")
        .unwrap_or_else(|| panic!("{case_name} has Markdown for AI"));
    assert_eq!(whole["options"], json!({}));
    whole["text"].as_str().expect("a text").to_owned()
}

async fn get_accepting(
    server: &SharingServer,
    path: &str,
    accept: Option<&'static str>,
    token: Option<&str>,
) -> Answer {
    let mut request = v1_request(Method::GET, path, token);
    if let Some(accept) = accept {
        let headers = request.headers_mut();
        headers.insert(ACCEPT, HeaderValue::from_static(accept));
    }
    server.send_request(request).await
}

fn assert_varies_by_accept(answer: &Answer, case: &str) {
    let varies = answer
        .headers
        .get_all(VARY)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(','))
        .any(|name| name.trim().eq_ignore_ascii_case("accept"));
    assert!(varies, "{case} has Vary: Accept");
}

fn assert_markdown(answer: &Answer, expected: &str, case: &str) {
    assert_eq!(answer.status, StatusCode::OK, "{case}");
    assert_eq!(
        answer.header(CONTENT_TYPE),
        Some("text/markdown; charset=utf-8"),
        "{case}"
    );
    assert_eq!(answer.header(SET_COOKIE), None, "{case}");
    assert_varies_by_accept(answer, case);
    let text = String::from_utf8_lossy(&answer.body);
    assert!(text == expected, "{case} differs from the export:\n{text}");
}

/// Checks that the answer is JSON, as the description has it.
fn assert_json(answer: &Answer, path: &str, case: &str) {
    assert_v1_answer(answer, case);
    assert_described(&Method::GET, path, answer);
    assert_varies_by_accept(answer, case);
}

// AC: AP-04.3, AP-04.4
#[tokio::test]
async fn ap_04_3_markdown_has_the_bytes_of_the_apps_export() {
    let server = SharingServer::start("v1-markdown-golden").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let token = Some(made.token.as_str());
    for (case_name, diagram_path) in GOLDEN_CASES {
        let document = read_repository_json(diagram_path);
        create_diagram(&server, &document).await;
        let path = schema_path(&document);
        let detailed = exported_markdown(case_name);
        for (query, accept) in [
            ("", Some("text/markdown")),
            ("?format=markdown", None),
            ("?format=markdown&level=detailed", Some("application/json")),
        ] {
            let case = format!("{case_name}{query} accepting {accept:?}");
            let answer = get_accepting(&server, &format!("{path}{query}"), accept, token).await;
            assert_markdown(&answer, &detailed, &case);
        }
        if case_name != CASE_WITHOUT_SIMPLE {
            let simple = read_repository_file(&format!("{EXPORT_FIXTURES}/simple/{case_name}.md"));
            let short_path = format!("{path}?level=simple");
            let answer = get_accepting(&server, &short_path, Some("text/markdown"), token).await;
            assert_markdown(&answer, &simple, &format!("{case_name} in short"));
        }
        // The online shops have one id.
        delete_diagram(&server, &document).await;
    }
}

// AC: AP-04.3
#[tokio::test]
async fn ap_04_3_json_is_the_default_and_format_wins_over_accept() {
    let server = SharingServer::start("v1-markdown-choice").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let path = format!("{}/schema", v1_library_path());
    let mut bodies = Vec::new();
    for (query, accept) in [
        ("", None),
        ("", Some("*/*")),
        ("", Some("application/json, text/markdown;q=0.9")),
        ("", Some("image/png")),
        ("?format=json", None),
        ("?format=json", Some("text/markdown")),
    ] {
        let case = format!("{query} accepting {accept:?}");
        let path = format!("{path}{query}");
        let answer = get_accepting(&server, &path, accept, Some(&made.token)).await;
        assert_eq!(answer.status, StatusCode::OK, "{case}");
        assert_json(&answer, &path, &case);
        bodies.push(answer.body);
    }
    bodies.dedup();
    assert_eq!(bodies.len(), 1, "one answer for all of them");
}

// AC: AP-04.3, AP-04.4
#[tokio::test]
async fn ap_04_3_a_refusal_is_json_also_when_markdown_was_asked_for() {
    let server = SharingServer::start("v1-markdown-refusals").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let token = Some(made.token.as_str());
    let accept = Some("text/markdown");
    let path = format!("{}/schema", v1_library_path());
    for (query, expected_codes) in [
        ("format=html", json!({ "format": "format_invalid" })),
        ("format=Markdown", json!({ "format": "format_invalid" })),
        ("format=", json!({ "format": "format_invalid" })),
        (
            "format=markdown&level=short",
            json!({ "level": "level_invalid" }),
        ),
        (
            "format=html&level=short",
            json!({ "format": "format_invalid", "level": "level_invalid" }),
        ),
        (
            "format=json&format=markdown",
            json!({ "query": "query_invalid" }),
        ),
    ] {
        let path = format!("{path}?{query}");
        let answer = get_accepting(&server, &path, accept, token).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{query}");
        assert_json(&answer, &path, query);
        assert_eq!(answer.error_code(), "invalid_fields", "{query}");
        let fields = answer.json()["error"]["fields"].clone();
        let codes: Value = fields
            .as_object()
            .expect("an object")
            .iter()
            .map(|(name, field)| (name.clone(), field["code"].clone()))
            .collect();
        assert_eq!(codes, expected_codes, "{query}");
    }

    let missing_path = "/v1/diagrams/no-such-diagram/schema?format=markdown";
    let missing = get_accepting(&server, missing_path, accept, token).await;
    assert_eq!(missing.status, StatusCode::NOT_FOUND);
    assert_json(&missing, missing_path, "a missing diagram");

    // The door refuses before anything looks at the form, with one answer for everybody.
    let markdown_path = format!("{path}?format=markdown");
    let refused = get_accepting(&server, &markdown_path, accept, None).await;
    assert_eq!(refused.status, StatusCode::UNAUTHORIZED);
    assert_v1_answer(&refused, "no token");
    assert_described(&Method::GET, &markdown_path, &refused);
}

// AC: AP-04.3
#[tokio::test]
async fn ap_04_3_a_type_of_very_many_dimensions_does_not_fill_the_memory() {
    let server = SharingServer::start("v1-markdown-dimensions").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let mut document = read_repository_json(EVERY_FIELD_PATH);
    let column_type = &mut document["schema"]["tables"][0]["columns"][0]["type"];
    *column_type = json!({ "name": "point", "params": [], "array_dims": 4_000_000_000_u32 });
    create_diagram(&server, &document).await;

    let path = format!("{}?format=markdown", schema_path(&document));
    let answer = get_accepting(&server, &path, None, Some(&made.token)).await;
    assert_eq!(answer.status, StatusCode::OK);
    let text = String::from_utf8(answer.body).expect("the answer is UTF-8");
    assert!(text.contains(&format!("`point{}`", "[]".repeat(100))));
}

// AC: AP-04.3
#[test]
fn ap_04_3_the_description_has_both_forms() {
    let document = openapi_document();
    let operation = &document["paths"]["/v1/diagrams/{diagram_id}/schema"]["get"];
    let content = operation["responses"]["200"]["content"].as_object();
    let media_types: Vec<&String> = content.expect("the answer has forms").keys().collect();
    assert_eq!(media_types, ["application/json", "text/markdown"]);
    let parameters = operation["parameters"].as_array().expect("a list");
    let format = parameters
        .iter()
        .find(|parameter| parameter["name"] == "format")
        .expect("the parameter `format`");
    assert_eq!(format["schema"]["enum"], json!(["json", "markdown"]));
}
