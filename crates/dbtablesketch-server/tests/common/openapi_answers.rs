//! The API's description, and the check that an answer of `/v1` is one it has (AP-11).

use std::sync::LazyLock;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::api::openapi_document::OPENAPI_DOCUMENT;
use jsonschema::Validator;
use serde_json::{Map, Value, json};

use super::sharing_server::Answer;

/// The document with every object closed to fields it does not have. The published one leaves them
/// open, since a later version may add some.
static STRICT_DOCUMENT: LazyLock<Value> = LazyLock::new(|| {
    let mut document = openapi_document();
    refuse_unknown_fields(&mut document["components"]["schemas"]);
    document
});

pub fn openapi_document() -> Value {
    serde_json::from_str(OPENAPI_DOCUMENT).expect("the document is JSON")
}

/// Closes each schema at or below this value that names its properties.
fn refuse_unknown_fields(schema: &mut Value) {
    match schema {
        Value::Object(fields) => {
            if fields.get("type") == Some(&json!("object")) && fields.contains_key("properties") {
                fields.insert("additionalProperties".to_owned(), json!(false));
            }
            fields.values_mut().for_each(refuse_unknown_fields);
        }
        Value::Array(entries) => entries.iter_mut().for_each(refuse_unknown_fields),
        _ => {}
    }
}

/// The value itself, or what its `$ref` names in the document.
pub fn resolved<'document>(
    document: &'document Value,
    value: &'document Value,
) -> &'document Value {
    let Some(reference) = value["$ref"].as_str() else {
        return value;
    };
    let pointer = reference.trim_start_matches('#');
    let found = document.pointer(pointer);
    found.unwrap_or_else(|| panic!("the document has no {reference}"))
}

/// What checks a value against the schema of this answer's content, unknown fields refused.
pub fn content_validator(content: &Value) -> Validator {
    let mut schema = content["schema"].clone();
    schema["components"] = STRICT_DOCUMENT["components"].clone();
    jsonschema::options()
        .offline()
        .should_validate_formats(true)
        .build(&schema)
        .expect("the schema is valid")
}

/// Whether this path is one of the template's, `/v1/diagrams/{diagram_id}` for example.
fn is_path_of(template: &str, path: &str) -> bool {
    let template_parts: Vec<&str> = template.split('/').collect();
    let path_parts: Vec<&str> = path.split('/').collect();
    template_parts.len() == path_parts.len()
        && template_parts
            .iter()
            .zip(&path_parts)
            .all(|(expected, part)| expected.starts_with('{') || expected == part)
}

/// What the document says about this request, `None` when it does not have it.
fn described_operation(method: &Method, path: &str) -> Option<&'static Value> {
    let paths: &Map<String, Value> = STRICT_DOCUMENT["paths"].as_object()?;
    let (_, path_item) = paths
        .iter()
        .find(|(template, _)| is_path_of(template, path))?;
    path_item.get(method.as_str().to_ascii_lowercase())
}

/// Checks that the document has this answer to this request: its status, the headers it always has, every
/// field and its code, or no body where the document has none. A request it does not have is answered as one that `/v1` does not take.
pub fn assert_described(method: &Method, path_and_query: &str, answer: &Answer) {
    let path = path_and_query.split('?').next().unwrap_or_default();
    let status = answer.status;
    let case = format!("{method} {path} with {status}");
    let Some(operation) = described_operation(method, path) else {
        assert!(
            [StatusCode::NOT_FOUND, StatusCode::METHOD_NOT_ALLOWED].contains(&status),
            "{case} is not described"
        );
        return;
    };
    let response = &operation["responses"][status.as_str()];
    assert!(response.is_object(), "{case} is not described");
    let response = resolved(&STRICT_DOCUMENT, response);
    for (name, header) in response["headers"].as_object().into_iter().flatten() {
        let is_required = resolved(&STRICT_DOCUMENT, header)["required"] == true;
        let is_there = answer.headers.contains_key(name);
        assert!(is_there || !is_required, "{case} has no {name}");
    }
    if response["content"].is_null() {
        assert!(answer.body.is_empty(), "{case} has a body");
        return;
    }
    let content = &response["content"]["application/json"];
    let body = answer.json();
    let problems: Vec<String> = content_validator(content)
        .iter_errors(&body)
        .map(|problem| format!("{}: {problem}", problem.instance_path()))
        .collect();
    assert!(problems.is_empty(), "{case}: {problems:?}");
}
