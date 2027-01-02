//! The description of `/v1` (AP-11.1, AP-11.2): what the server answers for it, whether it is a valid
//! OpenAPI 3.1 document, and whether it has exactly the routes of the router's table. The answers of
//! those routes are compared with it where they are tested (`common::openapi_answers`).

mod common;

use std::collections::BTreeMap;

use axum::http::header::{CONTENT_TYPE, ETAG};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode};
use dbtablesketch_core::model::Dialect;
use dbtablesketch_server::features::api::openapi_document::OPENAPI_DOCUMENT;
use dbtablesketch_server::features::api::route_rules::{
    DIAGRAMS_PATH, TokenRightsRow, V1_ROUTE_RULES, V1Route,
};
use dbtablesketch_server::features::api::routes::V1_PATH;
use dbtablesketch_server::features::audit::kind::WRITES_NO_EVENT;
use jsonschema::{Registry, Validator};
use serde_json::{Value, json};

use common::openapi_answers::{
    content_validator, description_problems, openapi_document, resolved,
};
use common::sharing_server::{Answer, answer_of};
use common::v1_requests::v1_request;
use common::{FakeSetupState, fixture_state_with};

/// The published schemas of OpenAPI 3.1, whose first one takes a whole document, the schemas in it
/// included.
const PUBLISHED_SCHEMAS: [&str; 4] = [
    include_str!("fixtures/openapi-3.1/schema-base.json"),
    include_str!("fixtures/openapi-3.1/schema.json"),
    include_str!("fixtures/openapi-3.1/dialect.json"),
    include_str!("fixtures/openapi-3.1/meta.json"),
];

/// The methods a path of an OpenAPI 3.1 document can have.
const METHOD_NAMES: [&str; 8] = [
    "get", "put", "post", "delete", "options", "head", "patch", "trace",
];

fn openapi_validator() -> Validator {
    let schemas = PUBLISHED_SCHEMAS.map(|text| {
        let schema: Value = serde_json::from_str(text).expect("a published schema is JSON");
        let id = schema["$id"].as_str().expect("it has an id").to_owned();
        (id, schema)
    });
    let whole_document = schemas[0].1.clone();
    let registry = Registry::new()
        .extend(schemas)
        .expect("the schemas have valid ids")
        .prepare()
        .expect("the schemas need no other one");
    jsonschema::options()
        .offline()
        .with_registry(&registry)
        .build(&whole_document)
        .expect("the published schema is valid")
}

// AC: AP-11.1
#[tokio::test]
async fn ap_11_1_the_server_answers_the_repositorys_file_without_a_token() {
    let file_path = concat!(env!("CARGO_MANIFEST_DIR"), "/openapi/v1.json");
    let file = std::fs::read(file_path).expect("the file is readable");
    for token in [None, Some("dbts_pat_wrong")] {
        let state = fixture_state_with(true, FakeSetupState::WithUser);
        let request = v1_request(Method::GET, "/v1/openapi.json", token);
        let answer = answer_of(state, request).await;
        assert_eq!(answer.status, StatusCode::OK);
        assert_eq!(answer.header(CONTENT_TYPE), Some("application/json"));
        assert!(answer.body == file, "the answer is the file");
    }
}

// AC: AP-11.1
#[test]
fn ap_11_1_the_document_is_valid_by_the_published_schema() {
    let validator = openapi_validator();
    let document = openapi_document();
    let problems: Vec<String> = validator
        .iter_errors(&document)
        .map(|problem| format!("{}: {problem}", problem.instance_path()))
        .collect();
    assert!(problems.is_empty(), "{problems:#?}");

    // The check sees a mistake in the document and one in a schema within it.
    for (pointer, wrong) in [
        ("/openapi", json!("3.2.0")),
        ("/paths/~1v1~1diagrams/get/responses", json!([])),
        (
            "/components/schemas/Diagram/properties/name/type",
            json!("text"),
        ),
    ] {
        let mut broken = document.clone();
        *broken.pointer_mut(pointer).expect("the document has it") = wrong;
        assert!(!validator.is_valid(&broken), "{pointer}");
    }
}

// AC: AP-11.1
#[test]
fn ap_11_1_the_document_names_no_instance_person_or_token() {
    for (text, meaning) in [
        ("://", "an address"),
        ("localhost", "a server"),
        ("@", "an email address"),
        ("dbts_pat_", "a token"),
    ] {
        assert!(!OPENAPI_DOCUMENT.contains(text), "it has {meaning}");
    }
}

/// Every request the document has, as its method and path, with the scopes it names. `None` stands for
/// a request without a token.
fn described_scopes(document: &Value) -> BTreeMap<String, Option<Vec<String>>> {
    let mut scopes_by_request = BTreeMap::new();
    for (path, path_item) in document["paths"].as_object().expect("it has paths") {
        for method in METHOD_NAMES {
            let Some(operation) = path_item.get(method) else {
                continue;
            };
            let security = operation["security"]
                .as_array()
                .unwrap_or_else(|| panic!("{method} {path} does not say what it needs"));
            let scopes = security.first().map(|requirement| {
                let scopes = requirement["apiToken"].as_array().expect("an API token");
                let scopes = scopes.iter().map(|scope| scope.as_str().expect("a scope"));
                scopes.map(str::to_owned).collect()
            });
            scopes_by_request.insert(format!("{} {path}", method.to_uppercase()), scopes);
        }
    }
    scopes_by_request
}

/// What the document has to say about these routes, in the form of [`described_scopes`].
fn needed_scopes(rules: &[V1Route]) -> BTreeMap<String, Option<Vec<String>>> {
    rules
        .iter()
        .map(|rule| {
            let scope = rule.row.needed_scope();
            let scopes = scope.map(|scope| vec![scope.as_str().to_owned()]);
            (format!("{} {V1_PATH}{}", rule.method, rule.path), scopes)
        })
        .collect()
}

// AC: AP-11.2
#[test]
fn ap_11_2_the_document_has_the_routes_of_the_table_and_their_scopes() {
    assert_eq!(
        described_scopes(&openapi_document()),
        needed_scopes(V1_ROUTE_RULES)
    );
}

// AC: AP-11.2
#[test]
fn ap_11_2_a_route_a_description_or_a_scope_too_many_is_seen() {
    let document = openapi_document();
    let mut more_routes = V1_ROUTE_RULES.to_vec();
    more_routes.push(V1Route {
        method: Method::PUT,
        path: DIAGRAMS_PATH,
        row: TokenRightsRow::ListDiagrams,
        audit_kinds: WRITES_NO_EVENT,
    });
    assert_ne!(described_scopes(&document), needed_scopes(&more_routes));

    let list = "/v1/diagrams";
    let mut more_descriptions = document.clone();
    more_descriptions["paths"][list]["put"] = document["paths"][list]["get"].clone();
    let mut other_scope = document;
    other_scope["paths"][list]["get"]["security"] = json!([{ "apiToken": ["read_write"] }]);
    for changed in [more_descriptions, other_scope] {
        assert_ne!(described_scopes(&changed), needed_scopes(V1_ROUTE_RULES));
    }
}

// AC: AP-11.1
#[test]
fn ap_11_1_every_example_is_a_body_by_its_own_schema() {
    let document = openapi_document();
    let path_items = document["paths"].as_object().expect("it has paths");
    let operations = path_items
        .values()
        .flat_map(|path_item| METHOD_NAMES.map(|method| &path_item[method]))
        .filter(|operation| operation.is_object());
    let contents = operations.flat_map(|operation| {
        let responses = operation["responses"].as_object();
        let responses = responses.expect("a request has answers").values();
        let bodies = responses.chain(operation.get("requestBody"));
        bodies.map(|body| &resolved(&document, body)["content"]["application/json"])
    });
    let mut example_count = 0;
    for content in contents {
        let named_examples = content["examples"].as_object().into_iter().flatten();
        let named_examples = named_examples.map(|(_, example)| &example["value"]);
        for example in content.get("example").into_iter().chain(named_examples) {
            let validator = content_validator(content);
            assert!(validator.is_valid(example), "{example}");
            // A body with a field more is another one.
            let mut with_unknown_field = example.clone();
            with_unknown_field["surprise"] = json!(1);
            assert!(!validator.is_valid(&with_unknown_field), "{example}");
            example_count += 1;
        }
    }
    assert!(example_count > 0, "the document has examples");
}

#[test]
fn the_document_names_every_dialect() {
    let document = openapi_document();
    let dialects = &document["components"]["schemas"]["Diagram"]["properties"]["dialect"]["enum"];
    assert_eq!(*dialects, json!(Dialect::ALL));
}

const DIAGRAM_PATH: &str = "/v1/diagrams/some-diagram";

/// An answer with this body in the form of JSON, with an entity tag.
fn json_answer(status: StatusCode, body: &Value) -> Answer {
    let headers = HeaderMap::from_iter([
        (CONTENT_TYPE, HeaderValue::from_static("application/json")),
        (ETAG, HeaderValue::from_static("\"tag\"")),
    ]);
    Answer {
        status,
        headers,
        body: body.to_string().into_bytes(),
    }
}

/// The document's own example of a diagram.
fn example_diagram() -> Value {
    let pointer =
        "/paths/~1v1~1diagrams~1{diagram_id}/get/responses/200/content/application~1json/example";
    let document = openapi_document();
    document.pointer(pointer).expect("it has one").clone()
}

fn error_body(code: &str) -> Value {
    json!({ "error": { "code": code, "message": "A text for a person." } })
}

/// Whether the check of every test's answers takes this one, for this path.
fn is_described(path: &str, answer: &Answer) -> bool {
    description_problems(&Method::GET, path, answer).is_empty()
}

// AC: AP-11.3
#[test]
fn ap_11_3_an_answer_the_document_does_not_have_is_seen() {
    let example = example_diagram();
    let described = json_answer(StatusCode::OK, &example);
    assert_eq!(
        description_problems(&Method::GET, DIAGRAM_PATH, &described),
        Vec::<String>::new()
    );

    let mut unknown_field = example.clone();
    unknown_field["data"]["surprise"] = json!(1);
    let mut missing_field = example.clone();
    let fields = missing_field["data"].as_object_mut().expect("an object");
    fields.remove("revision").expect("the example has it");
    let mut other_type = example.clone();
    other_type["data"]["revision"] = json!("3");
    let mut unlisted_value = example.clone();
    unlisted_value["data"]["visibility"] = json!("hidden");
    for (case, body) in [
        ("an unknown field", unknown_field),
        ("a missing field", missing_field),
        ("another type", other_type),
        ("an unlisted value", unlisted_value),
    ] {
        let answer = json_answer(StatusCode::OK, &body);
        assert!(!is_described(DIAGRAM_PATH, &answer), "{case}");
    }

    let listed_code = json_answer(StatusCode::NOT_FOUND, &error_body("not_found"));
    assert!(is_described(DIAGRAM_PATH, &listed_code));
    let unlisted_code = json_answer(StatusCode::NOT_FOUND, &error_body("gone"));
    assert!(!is_described(DIAGRAM_PATH, &unlisted_code));
    let unlisted_status = json_answer(StatusCode::GONE, &error_body("not_found"));
    assert!(!is_described(DIAGRAM_PATH, &unlisted_status));

    let mut without_tag = json_answer(StatusCode::OK, &example);
    without_tag.headers.remove(ETAG);
    assert!(!is_described(DIAGRAM_PATH, &without_tag), "no ETag");
    let mut other_form = json_answer(StatusCode::OK, &example);
    let markdown = HeaderValue::from_static("text/markdown; charset=utf-8");
    other_form.headers.insert(CONTENT_TYPE, markdown);
    assert!(!is_described(DIAGRAM_PATH, &other_form), "another form");
    let schema_path = format!("{DIAGRAM_PATH}/schema");
    let vary = (axum::http::header::VARY, HeaderValue::from_static("accept"));
    other_form.headers.extend([vary]);
    assert!(is_described(&schema_path, &other_form), "the schema has it");
    let unchanged = json_answer(StatusCode::NOT_MODIFIED, &example);
    assert!(!is_described(DIAGRAM_PATH, &unchanged), "304 with a body");
}

// AC: AP-11.3
#[test]
fn ap_11_3_a_request_the_document_does_not_have_gets_only_the_errors_it_names() {
    let unknown_path = "/v1/nothing";
    let not_found = json_answer(StatusCode::NOT_FOUND, &error_body("not_found"));
    assert!(is_described(unknown_path, &not_found));
    for (case, status, body) in [
        ("an answer", StatusCode::OK, json!({ "data": 1 })),
        ("another code", StatusCode::NOT_FOUND, error_body("gone")),
        (
            "a field more",
            StatusCode::NOT_FOUND,
            json!({ "error": { "code": "not_found", "message": "", "path": "/v1/nothing" } }),
        ),
    ] {
        let answer = json_answer(status, &body);
        assert!(!is_described(unknown_path, &answer), "{case}");
    }
}
