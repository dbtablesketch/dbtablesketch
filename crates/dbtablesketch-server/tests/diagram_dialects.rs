//! Diagrams of each of the five databases through what a server does with them (DR-08.7): made from DBML
//! and SQL with `/v1`, changed by a proposal of an agent at `/mcp`, and restored to a version from before a
//! switch to another database. Over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set), which is the server's own and another thing.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_core::export::{ExportContent, ExportInput, exporter_for};
use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::model::Dialect;
use serde_json::{Map, Value, json};

use common::discussion_steps::numbered_id;
use common::live_client::{LiveClient, LiveServer, batch_message, join_message};
use common::mcp_answers::{answered_id, call_tool, marked_answer, quoted_line};
use common::proposal_steps::{apply_as_reviewed, review_since};
use common::sharing_server::SharingServer;
use common::v1_new_diagrams::{created, id_of, opened_in_editor};
use common::v1_requests::{make_api_token, v1_get};

/// What the tests write for one database, and what they read back.
struct DialectCase {
    dialect: Dialect,
    /// The type of the counting key of both tables.
    key_type: &'static str,
    /// A type that not every database has.
    own_type: &'static str,
    /// The type of a moment, and the function that fills it in.
    time_type: &'static str,
    time_default: &'static str,
    /// Parts of the exported SQL.
    sql_parts: [&'static str; 3],
    /// Another type of this database, as a patch names it.
    proposed_type: &'static str,
    /// A type this database does not have, and what the review says of it; SQLite takes any name.
    foreign_type: &'static str,
    foreign_type_issue: Option<&'static str>,
}

const DIALECT_CASES: [DialectCase; 5] = [
    DialectCase {
        dialect: Dialect::Postgresql,
        key_type: "bigint",
        own_type: "jsonb",
        time_type: "timestamptz",
        time_default: "now()",
        sql_parts: [
            "AS IDENTITY",
            " jsonb",
            "timestamptz NOT NULL DEFAULT now()",
        ],
        proposed_type: "tsvector",
        foreign_type: "mediumtext",
        foreign_type_issue: Some(
            "orders.extra uses mediumtext, which is not a PostgreSQL type; it is kept as a custom type",
        ),
    },
    DialectCase {
        dialect: Dialect::Mysql,
        key_type: "bigint unsigned",
        own_type: "mediumtext",
        time_type: "datetime",
        time_default: "CURRENT_TIMESTAMP",
        sql_parts: [
            "bigint UNSIGNED NOT NULL AUTO_INCREMENT",
            " mediumtext",
            "datetime NOT NULL DEFAULT CURRENT_TIMESTAMP",
        ],
        proposed_type: "tinyblob",
        foreign_type: "jsonb",
        foreign_type_issue: Some(
            "orders.extra uses jsonb, which is not a MySQL type; it is kept as a custom type",
        ),
    },
    DialectCase {
        dialect: Dialect::Mariadb,
        key_type: "bigint unsigned",
        own_type: "inet6",
        time_type: "datetime",
        time_default: "current_timestamp()",
        sql_parts: [
            "bigint UNSIGNED NOT NULL AUTO_INCREMENT",
            " inet6",
            "datetime NOT NULL DEFAULT current_timestamp()",
        ],
        proposed_type: "uuid",
        foreign_type: "jsonb",
        foreign_type_issue: Some(
            "orders.extra uses jsonb, which is not a MariaDB type; it is kept as a custom type",
        ),
    },
    DialectCase {
        dialect: Dialect::Sqlite,
        key_type: "integer",
        own_type: "blob",
        time_type: "text",
        time_default: "CURRENT_TIMESTAMP",
        sql_parts: [
            "PRIMARY KEY AUTOINCREMENT",
            " blob",
            "text NOT NULL DEFAULT CURRENT_TIMESTAMP",
        ],
        proposed_type: "real",
        foreign_type: "mediumtext",
        foreign_type_issue: None,
    },
    DialectCase {
        dialect: Dialect::Sqlserver,
        key_type: "bigint",
        own_type: "nvarchar(max)",
        time_type: "datetimeoffset",
        time_default: "sysdatetimeoffset()",
        sql_parts: [
            "IDENTITY(1,1)",
            " nvarchar(max)",
            "datetimeoffset NOT NULL DEFAULT (sysdatetimeoffset())",
        ],
        proposed_type: "uniqueidentifier",
        foreign_type: "jsonb",
        foreign_type_issue: Some(
            "orders.extra uses jsonb, which is not a SQL Server type; it is kept as a custom type",
        ),
    },
];

impl DialectCase {
    /// The dialect as the API and the documents name it.
    fn dialect_name(&self) -> String {
        let name = json!(self.dialect);
        name.as_str().expect("a dialect is a text").to_owned()
    }

    /// Two tables with a foreign key, for the database that the text names.
    fn dbml(&self) -> String {
        let Self {
            key_type,
            own_type,
            time_type,
            time_default,
            ..
        } = self;
        format!(
            "Project shop {{\n  database_type: '{}'\n}}\n\n\
             Table customers {{\n  id \"{key_type}\" [pk, increment]\n  details \"{own_type}\"\n}}\n\n\
             Table orders {{\n  id \"{key_type}\" [pk, increment]\n  \
             customer_id \"{key_type}\" [not null, ref: > customers.id]\n  \
             placed_at \"{time_type}\" [not null, default: `{time_default}`]\n}}\n",
            self.dialect.display_name()
        )
    }

    /// What [`columns_of`] finds in the diagram of [`DialectCase::dbml`].
    fn columns(&self) -> Vec<String> {
        vec![
            format!("customers.id {} not null key counting", self.key_type),
            format!("customers.details {}", self.own_type),
            format!("orders.id {} not null key counting", self.key_type),
            format!("orders.customer_id {} not null", self.key_type),
            format!("orders.placed_at {} not null", self.time_type),
        ]
    }

    /// Makes the diagram with `POST /v1/diagrams`, which finds the database in the text.
    async fn make_diagram(&self, server: &SharingServer, token: &str) -> Value {
        let dialect_name = self.dialect_name();
        let diagram = created(server, token, &json!({ "dbml": self.dbml() })).await;
        assert_eq!(diagram["dialect"], dialect_name.as_str());
        assert_eq!(diagram["warnings"], json!([]), "{dialect_name}");
        assert_eq!(diagram["skipped"], json!([]), "{dialect_name}");
        diagram
    }
}

async fn read_schema(server: &SharingServer, token: &str, diagram_id: &str) -> Value {
    let path = format!("/v1/diagrams/{diagram_id}/schema");
    let answer = v1_get(server, &path, Some(token)).await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()["data"].clone()
}

/// Each column of a schema with its type and what it is, in the order of the diagram.
fn columns_of(schema: &Value) -> Vec<String> {
    let mut columns = Vec::new();
    for table in schema["tables"].as_array().expect("tables") {
        for column in table["columns"].as_array().expect("columns") {
            let text_of = |value: &Value| value.as_str().expect("a text").to_owned();
            let mut words = vec![
                format!("{}.{}", text_of(&table["name"]), text_of(&column["name"])),
                text_of(&column["type"]),
            ];
            for (is_said, word) in [
                (column["nullable"] == false, "not null"),
                (column["primary_key"] == true, "key"),
                (column["auto_increment"] == true, "counting"),
            ] {
                if is_said {
                    words.push(word.to_owned());
                }
            }
            columns.push(words.join(" "));
        }
    }
    columns
}

/// The stored diagram as the app exports it.
async fn exported(server: &SharingServer, diagram_id: &str, format: &str) -> String {
    let opened = opened_in_editor(server, &server.owner_token, diagram_id).await;
    let document = opened["document"].to_string();
    let diagram = read_document(document.as_bytes())
        .expect("the document reads")
        .diagram;
    let output = exporter_for(format)
        .expect("the core writes the format")
        .write(&ExportInput {
            document: &diagram,
            whole_document: &diagram,
            options: &Map::new(),
            exported_at: 0,
        })
        .expect("the diagram is exported");
    match output.content {
        ExportContent::Text(text) => text,
        ExportContent::Files(_) => panic!("{format} is one text"),
    }
}

// AC: DR-08.7, AP-06.1, AP-06.3
#[tokio::test]
async fn dr_08_7_dbml_makes_a_diagram_of_each_database_that_comes_out_and_in_again() {
    let server = SharingServer::start("dialects-dbml").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    for case in &DIALECT_CASES {
        let dialect_name = case.dialect_name();
        let diagram = case.make_diagram(&server, &made.token).await;
        let schema = read_schema(&server, &made.token, id_of(&diagram)).await;
        assert_eq!(schema["dialect"], dialect_name.as_str());
        assert_eq!(columns_of(&schema), case.columns(), "{dialect_name}");

        let sql = exported(&server, id_of(&diagram), "sql").await;
        for part in case.sql_parts {
            assert!(sql.contains(part), "{dialect_name} has no {part} in {sql}");
        }
        let dbml = exported(&server, id_of(&diagram), "dbml").await;
        // What the app exports makes the same diagram again.
        for body in [
            json!({ "ddl": sql, "dialect": dialect_name }),
            json!({ "dbml": dbml, "dialect": dialect_name }),
        ] {
            let again = created(&server, &made.token, &body).await;
            assert_eq!(again["warnings"], json!([]), "{body}");
            assert_eq!(again["skipped"], json!([]), "{body}");
            let schema = read_schema(&server, &made.token, id_of(&again)).await;
            assert_eq!(columns_of(&schema), case.columns(), "{body}");
            let relationships = schema["relationships"].as_array().map(Vec::len);
            assert_eq!(relationships, Some(1), "{body}");
        }
    }
}

/// Proposes at `/mcp` a column `extra` of this type for `orders`, with the id that the agent reads there,
/// and answers the id of the proposal.
async fn propose_extra_column(
    server: &SharingServer,
    token: &str,
    diagram_id: &str,
    type_name: &str,
) -> String {
    let reading = json!({ "diagram_id": diagram_id, "with_ids": true });
    let answer = call_tool(server, "get_schema", reading, token).await;
    let schema = marked_answer(&answer.success("the schema")).inside;
    let column = json!({ "id": "new", "name": "extra", "nullable": true,
        "type": { "name": type_name, "params": [], "array_dims": 0 } });
    let arguments = json!({
        "diagram_id": diagram_id,
        "title": format!("Add a {type_name}"),
        "patch": { "version": 1, "ops": [
            { "op": "column.add", "table_id": answered_id(&schema, "table orders"), "column": column },
        ] },
    });
    let answer = call_tool(server, "propose_diagram_changes", arguments, token).await;
    quoted_line(&marked_answer(&answer.success(type_name)), "id")
}

/// The messages of the issues that the changes of a proposal would add, as its review lists them.
async fn new_issues(server: &SharingServer, diagram_id: &str, proposal_id: &str) -> Vec<String> {
    let opened = opened_in_editor(server, &server.owner_token, diagram_id).await;
    let path = format!("/api/diagrams/{diagram_id}/proposals/{proposal_id}");
    let owner_token = Some(server.owner_token.as_str());
    let proposal = server.send(Method::GET, &path, None, owner_token).await;
    assert_eq!(proposal.status, StatusCode::OK);
    let proposal = proposal.json();
    let review = review_since(
        &opened["document"].to_string(),
        &proposal["ops"].to_string(),
        &proposal["first_changes"],
    );
    let issues = &review["new_issues"];
    ["errors", "warnings"]
        .iter()
        .flat_map(move |severity| issues[*severity].as_array().expect("a list"))
        .map(|issue| issue["message"].as_str().expect("a message").to_owned())
        .collect()
}

// AC: DR-08.7, MC-04.3
#[tokio::test]
async fn dr_08_7_a_proposal_with_a_type_of_the_database_is_applied_and_another_type_is_an_issue() {
    let server = SharingServer::start("dialects-proposals").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    for (number, case) in (1_u64..).zip(&DIALECT_CASES) {
        let dialect_name = case.dialect_name();
        let diagram = case.make_diagram(&server, &made.token).await;
        let diagram_id = id_of(&diagram);

        // The person who decides reads that the database lacks the type, and declines. SQLite lacks none.
        let foreign =
            propose_extra_column(&server, &made.token, diagram_id, case.foreign_type).await;
        let issues = new_issues(&server, diagram_id, &foreign).await;
        let expected: Vec<&str> = case.foreign_type_issue.into_iter().collect();
        assert_eq!(issues, expected, "{dialect_name}");
        let declined = server
            .send(
                Method::POST,
                &format!("/api/diagrams/{diagram_id}/proposals/{foreign}/decline"),
                Some(&json!({ "reason": "Not a type we have" }).to_string()),
                Some(&server.owner_token),
            )
            .await;
        assert_eq!(declined.status, StatusCode::OK, "{dialect_name}");
        let schema = read_schema(&server, &made.token, diagram_id).await;
        assert_eq!(columns_of(&schema), case.columns(), "{dialect_name}");

        let own = propose_extra_column(&server, &made.token, diagram_id, case.proposed_type).await;
        let issues = new_issues(&server, diagram_id, &own).await;
        assert_eq!(issues, Vec::<String>::new(), "{dialect_name}");
        let batch_id = numbered_id(number);
        let owner_token = &server.owner_token;
        let applied = apply_as_reviewed(&server, owner_token, diagram_id, &own, &batch_id).await;
        assert_eq!(applied.status, StatusCode::OK, "{}", applied.json());
        let schema = read_schema(&server, &made.token, diagram_id).await;
        let mut expected = case.columns();
        expected.push(format!("orders.extra {}", case.proposed_type));
        assert_eq!(columns_of(&schema), expected, "{dialect_name}");
        let sql = exported(&server, diagram_id, "sql").await;
        assert!(sql.contains(&format!(" {}", case.proposed_type)), "{sql}");
    }
}

/// The diagram's document with every change, without the time of the last one.
async fn stored_document(server: &SharingServer, diagram_id: &str) -> Value {
    let opened = opened_in_editor(server, &server.owner_token, diagram_id).await;
    let mut document = opened["document"].clone();
    document["meta"]["updated_at"] = Value::Null;
    document
}

/// Sends the operation as the change after `revision` and waits until everybody is told of it.
async fn change_live(editor: &mut LiveClient, revision: i64, operation: Value) {
    let message = batch_message(revision, revision, json!([operation]));
    editor.send(message).await;
    let told = editor.receive().await;
    assert_eq!(told["type"], "batch", "{told}");
    assert_eq!(told["revision"], revision + 1, "{told}");
}

// AC: DR-08.7, VH-04.2
#[tokio::test]
async fn dr_08_7_a_version_from_before_a_switch_brings_the_database_back() {
    let live = LiveServer::start("dialects-versions").await;
    let server = &live.server;
    let owner_token = server.owner_token.as_str();
    let made = make_api_token(server, owner_token, None, "read_write").await;
    for case in &DIALECT_CASES {
        let dialect_name = case.dialect_name();
        let diagram = case.make_diagram(server, &made.token).await;
        let diagram_id = id_of(&diagram);
        let before = stored_document(server, diagram_id).await;
        let versions_path = format!("/api/diagrams/{diagram_id}/versions");
        let version = json!({ "name": "Before the switch", "note": "", "revision": 1 });
        let tagged = server
            .send(
                Method::POST,
                &versions_path,
                Some(&version.to_string()),
                Some(owner_token),
            )
            .await;
        assert_eq!(tagged.status, StatusCode::CREATED, "{dialect_name}");
        let version_id = tagged.json()["version_id"].clone();
        let version_id = version_id.as_str().expect("a version has an id");

        let mut editor = live.connect_to(diagram_id, owner_token).await;
        editor.send(join_message(1)).await;
        assert_eq!(editor.receive().await["type"], "joined", "{dialect_name}");
        let mut revision = 1;
        for other in Dialect::ALL.into_iter().filter(|one| *one != case.dialect) {
            let change = format!("{dialect_name} to {}", other.display_name());
            let switching = json!({ "op": "dialect.change", "dialect": other });
            change_live(&mut editor, revision, switching).await;
            let switched = stored_document(server, diagram_id).await;
            assert_eq!(switched["dialect"], json!(other), "{change}");

            // As the app restores: it reads the version and puts its document in the place of this one.
            let path = format!("{versions_path}/{version_id}");
            let read = server
                .send(Method::GET, &path, None, Some(owner_token))
                .await;
            assert_eq!(read.status, StatusCode::OK, "{change}");
            let restoring = json!({ "op": "document.replace",
                "json": read.json()["document"].to_string(),
                "restored_version": "Before the switch" });
            change_live(&mut editor, revision + 1, restoring).await;
            assert_eq!(
                stored_document(server, diagram_id).await,
                before,
                "{change}"
            );
            let schema = read_schema(server, &made.token, diagram_id).await;
            assert_eq!(schema["dialect"], dialect_name.as_str(), "{change}");
            assert_eq!(columns_of(&schema), case.columns(), "{change}");
            revision += 2;
        }
    }
}
