//! What a program needs to write input, at `/v1` (AP-08), over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::StatusCode;
use axum::http::header::CONTENT_TYPE;
use dbtablesketch_core::model::Dialect;
use serde_json::{Value, json};

use common::sharing_server::SharingServer;
use common::v1_diagrams::{read_repository_file, read_repository_json};
use common::v1_requests::{make_api_token, v1_get};

fn dialect_names() -> [String; 5] {
    Dialect::ALL.map(|dialect| {
        let name = json!(dialect);
        name.as_str().expect("a dialect is a text").to_owned()
    })
}

/// A type of the editor's list with the fields `/v1` has.
fn expected_type(editor_type: &Value) -> Value {
    let params = editor_type["params"].as_array().expect("a list");
    let params: Vec<Value> = params
        .iter()
        .map(|param| {
            json!({
                "name": param["name"],
                "required": param["required"],
                "default": param["default"],
                "words": param.get("words").cloned().unwrap_or_else(|| json!([])),
            })
        })
        .collect();
    json!({
        "name": editor_type["name"],
        "aliases": editor_type["aliases"],
        "family": editor_type["family"],
        "params": params,
        "supports": editor_type["supports"],
        "description": editor_type["description"],
    })
}

// AC: AP-08.1
#[tokio::test]
async fn ap_08_1_each_dialect_has_the_types_of_the_editors_list() {
    let server = SharingServer::start("v1-data-types").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    for dialect in dialect_names() {
        let path = format!("/v1/data-types?dialect={dialect}");
        let answer = v1_get(&server, &path, Some(&made.token)).await;
        assert_eq!(answer.status, StatusCode::OK, "{dialect}");
        let data = answer.json()["data"].clone();
        assert_eq!(data["dialect"], json!(dialect));

        // What both cores give the editor for its list.
        let catalog = read_repository_json(&format!(
            "packages/core-protocol/fixtures/catalog/{dialect}.json"
        ));
        let editor_types = catalog["types"].as_array().expect("a list");
        let answered_types = data["types"].as_array().expect("a list");
        assert!(!editor_types.is_empty(), "{dialect}");
        assert_eq!(answered_types.len(), editor_types.len(), "{dialect}");
        for (answered, editor_type) in answered_types.iter().zip(editor_types) {
            assert_eq!(*answered, expected_type(editor_type), "{dialect}");
        }
    }
}

// AC: AP-08.2
#[tokio::test]
async fn ap_08_2_without_a_dialect_the_app_has_the_answer_names_them() {
    let server = SharingServer::start("v1-data-types-refused").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    for (query, field) in [
        ("", "dialect"),
        ("?dialect=", "dialect"),
        ("?dialect=marmalade", "dialect"),
        ("?dialect=PostgreSQL", "dialect"),
        ("?driver=mysql", "dialect"),
        ("?dialect=mysql&dialect=sqlite", "query"),
    ] {
        let path = format!("/v1/data-types{query}");
        let answer = v1_get(&server, &path, Some(&made.token)).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{query}");
        assert_eq!(answer.error_code(), "invalid_fields", "{query}");
        let fields = answer.json()["error"]["fields"].clone();
        assert_eq!(fields.as_object().map(serde_json::Map::len), Some(1));
        assert_eq!(fields[field]["code"], json!(format!("{field}_invalid")));
        let message = fields[field]["message"].as_str().expect("a text");
        for dialect in dialect_names() {
            assert!(message.contains(&dialect), "{query}: {dialect}");
        }
        assert!(!message.contains("marmalade"), "{message}");
    }
}

// AC: AP-08.3, AL-03.1
#[tokio::test]
async fn ap_08_3_the_format_of_a_patch_has_the_bytes_of_the_published_file() {
    let server = SharingServer::start("v1-patch-contract").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let path = "/v1/schema-patch-contract";
    let answer = v1_get(&server, path, Some(&made.token)).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert_eq!(answer.header(CONTENT_TYPE), Some("application/json"));
    let published = read_repository_file("packages/core-protocol/schema-patch-contract.json");
    assert!(answer.body == published.as_bytes(), "the published bytes");
}
