//! `POST /v1/diagrams` with SQL and DBML (AP-06.1 to AP-06.5), over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::header::{CONTENT_TYPE, LOCATION, WWW_AUTHENTICATE};
use axum::http::{Method, StatusCode};
use serde_json::{Value, json};

use common::openapi_answers::openapi_document;
use common::sharing_server::{LIBRARY_ID, SharingServer};
use common::team_server::{MEMBER_USER_ID, TeamServer};
use common::v1_new_diagrams::{
    CREATE_PATH, created, diagram_count, id_of, opened_in_editor, send_new_diagram,
};
use common::v1_requests::{make_api_token, v1_get};

const SHOP_SQL: &str = "CREATE TABLE customers (id int PRIMARY KEY);\n\
    CREATE TABLE orders (id int PRIMARY KEY, customer_id int REFERENCES customers (id));\n";

const SHOP_DBML: &str = "Table customers {\n  id int [pk]\n}\n\
    Table orders {\n  id int [pk]\n  customer_id int [ref: > customers.id]\n}\n";

fn table_names(document: &Value) -> Vec<&str> {
    let tables = document["schema"]["tables"].as_array().expect("tables");
    let names = tables.iter().map(|table| table["name"].as_str());
    names
        .map(|name| name.expect("a table has a name"))
        .collect()
}

// AC: AP-06.1
#[tokio::test]
async fn ap_06_1_sql_and_dbml_each_make_a_stored_diagram() {
    let server = SharingServer::start("v1-creating").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    for body in [json!({ "ddl": SHOP_SQL }), json!({ "dbml": SHOP_DBML })] {
        let answer = send_new_diagram(&server, &made.token, &body).await;
        assert_eq!(answer.status, StatusCode::CREATED, "{body}");
        let mut diagram = answer.json()["data"].clone();
        let location = format!("{CREATE_PATH}/{}", id_of(&diagram));
        assert_eq!(answer.header(LOCATION), Some(location.as_str()), "{body}");

        // Beside what the import left out it is what reading the diagram answers.
        let fields = diagram.as_object_mut().expect("an object");
        assert_eq!(fields.remove("warnings"), Some(json!([])), "{body}");
        assert_eq!(fields.remove("skipped"), Some(json!([])), "{body}");
        let read = v1_get(&server, &location, Some(&made.token)).await;
        assert_eq!(read.status, StatusCode::OK, "{body}");
        assert_eq!(read.json()["data"], diagram, "{body}");
        assert_eq!(diagram["table_count"], 2, "{body}");
        assert_eq!(diagram["revision"], 1, "{body}");

        let opened = opened_in_editor(&server, &server.owner_token, id_of(&diagram)).await;
        assert_eq!(table_names(&opened["document"]), ["customers", "orders"]);
        let relationships = opened["document"]["schema"]["relationships"].as_array();
        assert_eq!(relationships.map(Vec::len), Some(1), "{body}");
    }
}

// AC: AP-06.1, AP-11.1
#[tokio::test]
async fn ap_06_1_each_example_of_the_description_makes_its_diagram() {
    let server = SharingServer::start("v1-creating-examples").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let document = openapi_document();
    let request = &document["paths"][CREATE_PATH]["post"];
    let examples = &request["requestBody"]["content"]["application/json"]["examples"];
    let mut example_answer = Value::Null;
    for (input, table_count) in [("ddl", 2), ("dbml", 2), ("document", 0), ("patch", 2)] {
        let body = &examples[input]["value"];
        assert!(!body[input].is_null(), "{input} has an example");
        let diagram = created(&server, &made.token, body).await;
        assert_eq!(diagram["name"], body["name"], "{input}");
        assert_eq!(diagram["table_count"], table_count, "{input}");
        assert_eq!(diagram["warnings"], json!([]), "{input}");
        if input == "ddl" {
            example_answer = diagram;
        } else {
            assert_eq!(diagram["skipped"], json!([]), "{input}");
        }
    }

    // The example of the answer is the one to the SQL, but for what each diagram has of its own.
    let answer = &request["responses"]["201"]["content"]["application/json"]["example"];
    let mut expected = answer["data"].clone();
    for diagram in [&mut example_answer, &mut expected] {
        let fields = diagram.as_object_mut().expect("an object");
        for own_field in ["id", "created_at", "updated_at", "url"] {
            assert!(fields.remove(own_field).is_some(), "{own_field}");
        }
    }
    assert_eq!(example_answer, expected);
}

// AC: AP-06.1, AP-06.3
#[tokio::test]
async fn ap_06_1_a_body_with_wrong_fields_names_each_and_stores_nothing() {
    let server = SharingServer::start("v1-creating-fields").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let count_before = diagram_count(&server).await;
    for (body, expected) in [
        (json!({}), &[("body", "one_input_required")][..]),
        (
            json!({ "ddl": null, "name": "Shop" }),
            &[("body", "one_input_required")],
        ),
        (
            json!({ "ddl": SHOP_SQL, "dbml": SHOP_DBML }),
            &[("body", "one_input_required")],
        ),
        (json!({ "ddl": 1 }), &[("ddl", "ddl_invalid")]),
        (json!({ "dbml": ["Table"] }), &[("dbml", "dbml_invalid")]),
        (
            json!({ "ddl": SHOP_SQL, "name": " \u{feff}" }),
            &[("name", "name_invalid")],
        ),
        (
            json!({ "ddl": SHOP_SQL, "name": "a\u{0}b" }),
            &[("name", "name_invalid")],
        ),
        (
            json!({ "ddl": SHOP_SQL, "name": 7 }),
            &[("name", "name_invalid")],
        ),
        (
            json!({ "ddl": SHOP_SQL, "dialect": "pgsql" }),
            &[("dialect", "dialect_invalid")],
        ),
        (
            json!({ "name": "", "dialect": 1 }),
            &[
                ("body", "one_input_required"),
                ("name", "name_invalid"),
                ("dialect", "dialect_invalid"),
            ],
        ),
    ] {
        let answer = send_new_diagram(&server, &made.token, &body).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");
        assert_eq!(answer.error_code(), "invalid_fields", "{body}");
        let fields = answer.json()["error"]["fields"].clone();
        assert_eq!(
            fields.as_object().map(serde_json::Map::len),
            Some(expected.len()),
            "{body}: {fields}"
        );
        for (field, code) in expected {
            assert_eq!(fields[field]["code"], *code, "{body}");
        }
    }
    assert_eq!(diagram_count(&server).await, count_before);
}

// AC: AP-01.4
#[tokio::test]
async fn ap_01_4_a_read_token_makes_no_diagram() {
    let server = SharingServer::start("v1-creating-scope").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let count_before = diagram_count(&server).await;
    let answer = send_new_diagram(&server, &made.token, &json!({ "ddl": SHOP_SQL })).await;
    assert_eq!(answer.status, StatusCode::FORBIDDEN);
    assert_eq!(answer.error_code(), "insufficient_scope");
    assert_eq!(
        answer.header(WWW_AUTHENTICATE),
        Some(r#"Bearer error="insufficient_scope", scope="read_write""#)
    );
    assert_eq!(diagram_count(&server).await, count_before);
}

// AC: AP-06.2
#[tokio::test]
async fn ap_06_2_a_personal_token_makes_a_private_diagram_of_its_person() {
    let server = SharingServer::start("v1-creating-personal").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let events = "SELECT COUNT(*) FROM audit_events";
    let events_before = server.database.count(events, &[]).await;
    let body = json!({ "ddl": SHOP_SQL });
    let first = created(&server, &made.token, &body).await;
    let second = created(&server, &made.token, &body).await;
    assert_ne!(id_of(&first), id_of(&second), "each has a new id");
    assert_ne!(id_of(&first), LIBRARY_ID);
    for diagram in [&first, &second] {
        assert_eq!(diagram["visibility"], "private");
        assert_eq!(diagram["share_url"], Value::Null);
        assert_eq!(diagram["access"], "admin");
        let owned = server
            .database
            .count(
                "SELECT COUNT(*) FROM diagrams WHERE id = ? AND team_id IS NULL \
                 AND owner_user_id IS NOT NULL",
                &[id_of(diagram)],
            )
            .await;
        assert_eq!(owned, 1);
        let path = format!("/api/diagrams/{}", id_of(diagram));
        let by_member = server
            .send(Method::GET, &path, None, Some(&server.member_token))
            .await;
        assert_eq!(by_member.status, StatusCode::NOT_FOUND);
    }
    // As in the app, making a diagram is no event of the audit log.
    assert_eq!(server.database.count(events, &[]).await, events_before);
}

// AC: AP-06.2
#[tokio::test]
async fn ap_06_2_a_teams_token_makes_a_diagram_with_the_grants_of_a_new_one() {
    let team_server = TeamServer::start("v1-creating-team").await;
    let server = &team_server.server;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let commenting = team_server.create_group("Reviewers", Some("comment")).await;
    let without_level = team_server.create_group("Readers", None).await;
    let everyone = team_server.everyone_group_id().await;
    let team_id = Some(team_server.team_id.as_str());
    let of_team = make_api_token(server, &server.member_token, team_id, "read_write").await;

    let through_api = created(server, &of_team.token, &json!({ "dbml": SHOP_DBML })).await;
    assert_eq!(through_api["access"], "admin", "the maker's own level");
    assert_eq!(through_api["visibility"], "private");
    let diagram_id = id_of(&through_api);
    let place =
        "SELECT COUNT(*) FROM diagrams WHERE id = ? AND team_id = ? AND owner_user_id IS NULL";
    let values = [diagram_id, team_server.team_id.as_str()];
    assert_eq!(server.database.count(place, &values).await, 1);

    let user_grants = server
        .database
        .text_rows(
            "SELECT user_id, level FROM diagram_user_grants WHERE diagram_id = ?",
            &[diagram_id],
        )
        .await;
    assert_eq!(user_grants, [[MEMBER_USER_ID, "admin"]]);
    let group_grants = server
        .database
        .text_rows(
            "SELECT group_id, level FROM diagram_group_grants WHERE diagram_id = ?",
            &[diagram_id],
        )
        .await;
    let level_of = |group_id: &str| {
        let grant = group_grants.iter().find(|row| row[0] == group_id);
        grant.map(|row| row[1].as_str())
    };
    assert_eq!(level_of(&everyone), Some("edit"));
    assert_eq!(level_of(&commenting), Some("comment"));
    assert_eq!(level_of(&without_level), None);

    let opened = opened_in_editor(server, &server.owner_token, diagram_id).await;
    assert_eq!(table_names(&opened["document"]), ["customers", "orders"]);
}

// AC: AP-06.3
#[tokio::test]
async fn ap_06_3_name_and_dialect_are_those_given_or_found() {
    let server = SharingServer::start("v1-creating-names").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let postgresql = "CREATE TABLE users (id serial, data jsonb DEFAULT '{}'::jsonb);";
    let named = "Project shop {\n  database_type: 'PostgreSQL'\n}\nTable users {\n  id int\n}\n";
    for (body, name, dialect) in [
        (json!({ "ddl": SHOP_SQL }), "Imported diagram", "mysql"),
        (
            json!({ "ddl": postgresql, "name": null, "dialect": null }),
            "Imported diagram",
            "postgresql",
        ),
        (
            json!({ "dbml": named, "name": "Shop" }),
            "Shop",
            "postgresql",
        ),
        (
            json!({ "dbml": named, "dialect": "mariadb" }),
            "Imported diagram",
            "mariadb",
        ),
        (
            json!({ "ddl": SHOP_SQL, "dialect": "sqlserver" }),
            "Imported diagram",
            "sqlserver",
        ),
        (
            json!({ "ddl": SHOP_SQL, "name": "B\u{e4}ckerei", "dialect": "sqlite" }),
            "B\u{e4}ckerei",
            "sqlite",
        ),
    ] {
        let diagram = created(&server, &made.token, &body).await;
        assert_eq!(diagram["name"], name, "{body}");
        assert_eq!(diagram["dialect"], dialect, "{body}");
        let opened = opened_in_editor(&server, &server.owner_token, id_of(&diagram)).await;
        assert_eq!(opened["document"]["name"], name, "{body}");
        assert_eq!(opened["document"]["dialect"], dialect, "{body}");
    }
}

// AC: AP-06.5
#[tokio::test]
async fn ap_06_5_what_the_import_does_not_keep_is_told_by_line() {
    let server = SharingServer::start("v1-creating-log").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let text = "CREATE TABLE users (id int);\nCREATE TABLE broken (id int DEFAULT (1 +);\n\n\
        CREATE VIEW names AS SELECT id FROM users;";
    let body = json!({ "ddl": text, "dialect": "mysql" });
    let diagram = created(&server, &made.token, &body).await;
    assert_eq!(diagram["table_count"], 1);
    let lines_of = |list: &str| -> Vec<Value> {
        let entries = diagram[list].as_array().expect("a list");
        entries.iter().map(|entry| entry["line"].clone()).collect()
    };
    assert_eq!(lines_of("warnings"), [json!(2)]);
    assert_eq!(lines_of("skipped"), [json!(2), json!(4)]);
    let skipped_view = diagram["skipped"][1]["message"].as_str();
    assert!(skipped_view.is_some_and(|message| message.contains("names")));
}

// AC: AP-06.5
#[tokio::test]
async fn ap_06_5_an_input_that_makes_no_diagram_stores_nothing() {
    let server = SharingServer::start("v1-creating-refused").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let count_before = diagram_count(&server).await;
    for (body, has_line, has_column) in [
        (json!({ "dbml": "Table users {\n  id int\n" }), true, true),
        (json!({ "dbml": "" }), false, false),
        (json!({ "ddl": "" }), false, false),
        (json!({ "ddl": "SELECT 1;" }), false, false),
        (
            json!({ "ddl": "\nCREATE TABLE broken (id int DEFAULT (1 +);" }),
            true,
            false,
        ),
        // DBML sent as SQL is read as what it was sent as.
        (json!({ "ddl": "Table users {\n  id int\n}" }), false, false),
    ] {
        let answer = send_new_diagram(&server, &made.token, &body).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");
        assert_eq!(answer.error_code(), "invalid_schema", "{body}");
        let error = answer.json()["error"].clone();
        assert_eq!(error["line"].is_u64(), has_line, "{body}: {error}");
        assert_eq!(error["column"].is_u64(), has_column, "{body}: {error}");
    }

    let too_large = json!({ "ddl": " ".repeat(10 * 1024 * 1024 + 1) });
    let answer = send_new_diagram(&server, &made.token, &too_large).await;
    assert_eq!(answer.status, StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(answer.error_code(), "schema_too_large");
    assert_eq!(answer.header(CONTENT_TYPE), Some("application/json"));
    assert_eq!(diagram_count(&server).await, count_before);
}
