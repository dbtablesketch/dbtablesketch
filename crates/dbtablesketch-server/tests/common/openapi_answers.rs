//! The API's description, and the check that an answer of `/v1` is one it has (AP-11). Every answer a
//! test gets through `sharing_server::answer_of` is checked, so no test has to ask for it.

use std::collections::{HashMap, HashSet};
use std::io::Write;
use std::sync::{Arc, LazyLock, Mutex, PoisonError};

use axum::http::header::CONTENT_TYPE;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::api::openapi_document::OPENAPI_DOCUMENT;
use jsonschema::Validator;
use serde_json::{Map, Value, json};

use super::sharing_server::Answer;

/// The document with every object closed to fields it does not have. The published one leaves them
/// open, since a later version may add some.
static STRICT_DOCUMENT: LazyLock<Value> = LazyLock::new(|| {
    let mut document = openapi_document();
    refuse_unknown_fields(&mut document["components"]);
    refuse_unknown_fields(&mut document["paths"]);
    document
});

/// The variable that names a file to which each error code a test gets from `/v1` is appended, so that CI
/// can see that no listed one is never met (AP-11.3, `scripts/ci/openapi-codes-met.ts`). Each test file
/// is a program of its own, so a list in memory would not do.
const CODE_RECORD_VARIABLE: &str = "DBTABLESKETCH_V1_CODE_RECORD";

pub fn openapi_document() -> Value {
    serde_json::from_str(OPENAPI_DOCUMENT).expect("the document is JSON")
}

/// Closes each schema at or below this value that names its properties, but for one that says itself what
/// any other field is.
fn refuse_unknown_fields(schema: &mut Value) {
    match schema {
        Value::Object(fields) => {
            if fields.get("type") == Some(&json!("object")) && fields.contains_key("properties") {
                let unknown_fields = fields.entry("additionalProperties");
                unknown_fields.or_insert(json!(false));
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
            .all(|(expected, part)| {
                (expected.starts_with('{') && !part.is_empty()) || expected == part
            })
}

/// The template of the path and what the document says about this request, `None` when it does not have
/// it.
fn described_operation(method: &Method, path: &str) -> Option<(&'static str, &'static Value)> {
    let paths: &'static Map<String, Value> = STRICT_DOCUMENT["paths"].as_object()?;
    let (template, path_item) = paths
        .iter()
        .find(|(template, _)| is_path_of(template, path))?;
    let operation = path_item.get(method.as_str().to_ascii_lowercase())?;
    Some((template, operation))
}

/// The validator of the JSON of this answer, made once in each program: some tests send a thousand
/// requests.
fn cached_validator(case: &str, content: &Value) -> Arc<Validator> {
    static VALIDATORS: LazyLock<Mutex<HashMap<String, Arc<Validator>>>> =
        LazyLock::new(Mutex::default);
    let mut validators = VALIDATORS.lock().unwrap_or_else(PoisonError::into_inner);
    validators
        .entry(case.to_owned())
        .or_insert_with(|| Arc::new(content_validator(content)))
        .clone()
}

/// What is wrong with the answer to a request the document does not have. Its introduction names the
/// two errors of one, and before setup or in a failure every path answers alike.
fn problems_of_undescribed(answer: &Answer) -> Vec<String> {
    let expected_code = match answer.status {
        StatusCode::NOT_FOUND => "not_found",
        StatusCode::METHOD_NOT_ALLOWED => "method_not_allowed",
        StatusCode::CONFLICT => "setup_required",
        StatusCode::INTERNAL_SERVER_ERROR => "internal",
        _ => return vec!["the request is not described".to_owned()],
    };
    let body: Value = serde_json::from_slice(&answer.body).unwrap_or_default();
    let message = &body["error"]["message"];
    let expected = json!({ "error": { "code": expected_code, "message": message } });
    if message.is_string() && body == expected {
        return Vec::new();
    }
    vec![format!("{body} is not the error {expected_code}")]
}

/// Every way in which this answer is not the one the document has for the request: its status, a header
/// it always has, its form, a field too many or too few, another type, or a code that is not listed.
pub fn description_problems(method: &Method, path: &str, answer: &Answer) -> Vec<String> {
    let Some((template, operation)) = described_operation(method, path) else {
        return problems_of_undescribed(answer);
    };
    let status = answer.status;
    let response = &operation["responses"][status.as_str()];
    if !response.is_object() {
        return vec!["the status is not described".to_owned()];
    }
    let response = resolved(&STRICT_DOCUMENT, response);
    let mut problems = Vec::new();
    for (name, header) in response["headers"].as_object().into_iter().flatten() {
        let is_required = resolved(&STRICT_DOCUMENT, header)["required"] == true;
        if is_required && !answer.headers.contains_key(name) {
            problems.push(format!("it has no {name}"));
        }
    }
    let Some(contents) = response["content"].as_object() else {
        if !answer.body.is_empty() {
            problems.push("it has a body".to_owned());
        }
        return problems;
    };
    let content_type = answer.header(CONTENT_TYPE).unwrap_or_default();
    let media_type = content_type.split(';').next().unwrap_or_default();
    let Some(content) = contents.get(media_type) else {
        problems.push(format!("the form {media_type:?} is not described"));
        return problems;
    };
    if media_type != "application/json" {
        return problems;
    }
    let Ok(body) = serde_json::from_slice::<Value>(&answer.body) else {
        problems.push("the body is not JSON".to_owned());
        return problems;
    };
    let validator = cached_validator(&format!("{method} {template} {status}"), content);
    let mismatches = validator.iter_errors(&body);
    problems.extend(mismatches.map(|problem| format!("{}: {problem}", problem.instance_path())));
    problems
}

/// Checks that the document has this answer to this request, and writes down the error codes it has.
/// Anything outside `/v1` is not looked at.
pub fn assert_described(method: &Method, path: &str, answer: &Answer) {
    if path != "/v1" && !path.starts_with("/v1/") {
        return;
    }
    let problems = description_problems(method, path, answer);
    let status = answer.status;
    assert!(
        problems.is_empty(),
        "{method} {path} with {status}: {problems:#?}"
    );
    if let Some((template, _)) = described_operation(method, path)
        && !status.is_success()
        && !answer.body.is_empty()
    {
        record_codes(&format!("{method} {template} {}", status.as_str()), answer);
    }
}

/// Appends a line for each code of an error, and of its fields, that this program has not written yet:
/// `GET /v1/diagrams 422 invalid_fields` and `GET /v1/diagrams 422 limit: limit_invalid`.
fn record_codes(request_and_status: &str, answer: &Answer) {
    let error = &answer.json()["error"];
    let mut lines = vec![format!("{request_and_status} {}\n", answer.error_code())];
    for (name, field) in error["fields"].as_object().into_iter().flatten() {
        let code = field["code"].as_str().expect("a field has a code");
        lines.push(format!("{request_and_status} {name}: {code}\n"));
    }
    append_new_lines(CODE_RECORD_VARIABLE, lines);
}

/// Appends each of these lines that this program has not written yet to the file that the variable
/// names, and does nothing without one. The lines of two variables are never the same.
pub fn append_new_lines(path_variable: &str, mut lines: Vec<String>) {
    static RECORDED_LINES: LazyLock<Mutex<HashSet<String>>> = LazyLock::new(Mutex::default);
    let Some(record_path) = std::env::var_os(path_variable) else {
        return;
    };
    let mut recorded_lines = RECORDED_LINES
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    lines.retain(|line| recorded_lines.insert(line.clone()));
    if lines.is_empty() {
        return;
    }
    // One write to the end of the file, so that programs beside this one do not mix their lines.
    std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&record_path)
        .and_then(|mut record| record.write_all(lines.concat().as_bytes()))
        .expect("the record of codes is written");
}
