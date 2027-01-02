//! What a program does from the first request to the last (AP-07.6): it reads a schema, proposes three
//! changes with the ids from it, and a person applies them. Then the example of the API's description, sent
//! as it stands there. Over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use serde_json::{Value, json};

use common::discussion_steps::{grant_member, numbered_id};
use common::openapi_answers::openapi_document;
use common::proposal_steps::apply_as_reviewed;
use common::sharing_server::{LIBRARY_DOCUMENT, LIBRARY_ID, SharingServer};
use common::v1_diagrams::create_diagram;
use common::v1_proposals::{proposal_of, proposal_path, proposals_path};
use common::v1_requests::{assert_v1_answer, make_api_token, v1_get, v1_request_with_body};

/// The number of the id of the batch that applies the proposal.
const BATCH_NUMBER: u64 = 0xa1;

/// The object with this name in a list of a schema.
fn named<'schema>(objects: &'schema Value, name: &str) -> &'schema Value {
    let objects = objects.as_array().expect("a list");
    let found = objects.iter().find(|object| object["name"] == name);
    found.unwrap_or_else(|| panic!("nothing is called {name}"))
}

/// What `/schema` answers of the diagram.
async fn read_schema(server: &SharingServer, token: &str, diagram_id: &str) -> Value {
    let path = format!("/v1/diagrams/{diagram_id}/schema");
    let answer = v1_get(server, &path, Some(token)).await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()["data"].clone()
}

/// Sends the body as a proposal for the diagram and answers the new proposal.
async fn send_for(server: &SharingServer, token: &str, diagram_id: &str, body: &Value) -> Value {
    let path = proposals_path(diagram_id);
    let request = v1_request_with_body(Method::POST, &path, Some(token), body.to_string());
    let answer = server.send_request(request).await;
    assert_v1_answer(&answer, &path);
    proposal_of(&answer)
}

/// The person applies the proposal, and the program reads that they did.
async fn assert_applied(
    server: &SharingServer,
    session_token: &str,
    token: &str,
    proposal: &Value,
) {
    let [diagram_id, proposal_id] =
        ["diagram_id", "id"].map(|field| proposal[field].as_str().expect("an id"));
    let batch_id = numbered_id(BATCH_NUMBER);
    let answer = apply_as_reviewed(server, session_token, diagram_id, proposal_id, &batch_id).await;
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.json());
    let applied = answer.json();
    assert_eq!(applied["revision"], 2);
    let read = v1_get(server, &proposal_path(proposal_id), Some(token)).await;
    let read = read.json()["data"].clone();
    assert_eq!(read["state"], "applied");
    assert_eq!(read["applied_revision"], applied["revision"]);
    assert_eq!(read["applied_version_id"], applied["version_id"]);
}

/// The operations of the proposal as they are stored, with the ids the server gave.
async fn stored_operations(server: &SharingServer, session_token: &str, proposal: &Value) -> Value {
    let [diagram_id, proposal_id] =
        ["diagram_id", "id"].map(|field| proposal[field].as_str().expect("an id"));
    let path = format!("/api/diagrams/{diagram_id}/proposals/{proposal_id}");
    let answer = server
        .send(Method::GET, &path, None, Some(session_token))
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()["ops"].clone()
}

// AC: AP-07.6
#[tokio::test]
async fn ap_07_6_a_program_reads_a_schema_and_proposes_what_a_person_applies() {
    let server = SharingServer::start("v1-proposal-example").await;
    grant_member(&server, LIBRARY_ID, AccessLevel::Edit).await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let token = made.token.as_str();

    // The program knows names alone, and finds the ids in the schema.
    let schema = read_schema(&server, token, LIBRARY_ID).await;
    let members = named(&schema["tables"], "members");
    let books = named(&schema["tables"], "books");
    let title = named(&books["columns"], "title");
    let bigint = json!({ "name": "bigint", "params": [], "array_dims": 0 });
    let member_id = named(&members["columns"], "id");
    let body = json!({
        "title": "Let members reserve books",
        "patch": { "version": 1, "ops": [
            { "op": "column.add", "table_id": members["id"], "column": {
                "id": "new_phone", "name": "phone",
                "type": { "name": "varchar", "params": [30], "array_dims": 0 }, "nullable": true } },
            { "op": "column.update", "id": title["id"], "set": { "name": "full_title" } },
            { "op": "table.add", "table": { "id": "new_table", "name": "reservations", "columns": [
                { "id": "new_id", "name": "id", "type": bigint, "nullable": false,
                    "primary_key": true },
                { "id": "new_member_id", "name": "member_id", "type": bigint, "nullable": false },
            ] } },
            { "op": "relationship.add", "relationship": {
                "id": "new_relationship", "kind": "many_to_one",
                "from": { "table_id": "new_table", "column_ids": ["new_member_id"] },
                "to": { "table_id": members["id"], "column_ids": [member_id["id"]] } } },
        ] },
    });
    let proposal = send_for(&server, token, LIBRARY_ID, &body).await;
    assert_eq!(
        read_schema(&server, token, LIBRARY_ID).await,
        schema,
        "it is only proposed"
    );
    let operations = stored_operations(&server, &server.member_token, &proposal).await;
    assert_applied(&server, &server.member_token, token, &proposal).await;

    let after = read_schema(&server, token, LIBRARY_ID).await;
    assert_eq!(after["revision"], 2);
    let members_after = named(&after["tables"], "members");
    let phone = named(&members_after["columns"], "phone");
    assert_eq!(phone["type"], "varchar(30)");
    let books_after = named(&after["tables"], "books");
    let full_title = named(&books_after["columns"], "full_title");
    assert_eq!(
        full_title["id"], title["id"],
        "the renamed one keeps its id"
    );
    let reservations = named(&after["tables"], "reservations");
    let relationships = after["relationships"].as_array().expect("a list");
    let relationship = relationships
        .iter()
        .find(|relationship| relationship["from"]["table"]["name"] == "reservations")
        .expect("the new relationship");
    assert_eq!(relationship["to"]["table"]["id"], members["id"]);

    // What is new has the ids of the stored proposal, and none the program made up.
    for (object, stored_id) in [
        (phone, &operations[0]["column"]["id"]),
        (reservations, &operations[2]["table"]["id"]),
        (relationship, &operations[3]["relationship"]["id"]),
    ] {
        assert_eq!(object["id"], *stored_id);
        let id = stored_id.as_str().expect("an id");
        assert!(!id.starts_with("new_"), "{id}");
    }

    // Everything else is as it was.
    let mut expected = schema.clone();
    expected["revision"] = json!(2);
    for table in expected["tables"].as_array_mut().expect("a list") {
        let columns = table["columns"].as_array_mut().expect("a list");
        if let Some(renamed) = columns
            .iter_mut()
            .find(|column| column["id"] == title["id"])
        {
            renamed["name"] = json!("full_title");
        }
    }
    let mut without_new = after.clone();
    for (list, name) in [("tables", "reservations"), ("relationships", "")] {
        let objects = without_new[list].as_array_mut().expect("a list");
        objects.retain(|object| {
            object["name"] != name && object["from"]["table"]["name"] != "reservations"
        });
    }
    for table in without_new["tables"].as_array_mut().expect("a list") {
        let columns = table["columns"].as_array_mut().expect("a list");
        columns.retain(|column| column["name"] != "phone");
    }
    assert_eq!(without_new, expected);
}

/// The part of the description at this path, which it has to have.
fn described(pointer: &str) -> Value {
    let document = openapi_document();
    let found = document.pointer(pointer);
    found
        .unwrap_or_else(|| panic!("the description has no {pointer}"))
        .clone()
}

/// The diagram that the description shows as the example of a schema.
fn bicycle_rental(diagram_id: &str, schema: &Value) -> Value {
    let id = |number: &str| format!("0193c5d2-7a40-7000-8000-00000000{number}");
    let column = |number: &str, name: &str, type_name: &str, parameters: Value| {
        json!({
            "id": id(number), "name": name,
            "type": { "name": type_name, "params": parameters, "array_dims": 0 },
            "nullable": false, "primary_key": false, "unique": false, "auto_increment": false,
            "identity": null, "unsigned": type_name == "int", "default": null, "checks": [],
            "comment": "",
        })
    };
    let key_column = |number: &str| {
        let mut column = column(number, "id", "int", json!([]));
        column["primary_key"] = json!(true);
        column["auto_increment"] = json!(true);
        column
    };
    let table = |number: &str, name: &str, comment: &str, columns: Value| {
        json!({
            "id": id(number), "schema_id": null, "name": name, "alias": null, "comment": comment,
            "color": null, "group_id": null, "columns": columns, "indexes": [], "checks": [],
            "records": null,
        })
    };
    let mut station_name = column("c002", "name", "varchar", json!([80]));
    station_name["unique"] = json!(true);
    let mut station_id = column("c004", "station_id", "int", json!([]));
    station_id["comment"] = json!("Where it is now.");
    let place =
        |x: u32| json!({ "x": x, "y": 0, "width": 240, "collapsed": false, "locked": false });

    let mut document: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON");
    document["id"] = json!(diagram_id);
    document["name"] = schema["name"].clone();
    document["description"] = json!("");
    document["dialect"] = schema["dialect"].clone();
    document["schema"]["tables"] = json!([
        table(
            "b001",
            "stations",
            "Where bicycles are picked up.",
            json!([key_column("c001"), station_name])
        ),
        table(
            "b002",
            "bicycles",
            "",
            json!([key_column("c003"), station_id])
        ),
    ]);
    document["schema"]["relationships"] = json!([{
        "id": id("d001"), "name": null, "kind": "many_to_one",
        "from": { "table_id": id("b002"), "column_ids": [id("c004")] },
        "to": { "table_id": id("b001"), "column_ids": [id("c001")] },
        "from_optional": false, "to_optional": true, "on_delete": "restrict", "on_update": null,
        "color": null, "comment": "",
    }]);
    document["layout"]["tables"] = json!({ id("b001"): place(0), id("b002"): place(300) });
    document
}

// AC: AP-07.6
#[tokio::test]
async fn ap_07_6_the_example_of_the_description_is_sent_as_it_stands() {
    let send_operation = "/paths/~1v1~1diagrams~1{diagram_id}~1proposals/post";
    let json_example = "content/application~1json/example";
    let body = described(&format!("{send_operation}/requestBody/{json_example}"));
    let answer = described(&format!("{send_operation}/responses/201/{json_example}"));
    let described_schema = described(&format!(
        "/paths/~1v1~1diagrams~1{{diagram_id}}~1schema/get/responses/200/{json_example}/data"
    ));
    let diagram_id = answer["data"]["diagram_id"].as_str().expect("an id");

    let server = SharingServer::start("v1-described-proposal").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let token = made.token.as_str();
    create_diagram(&server, &bicycle_rental(diagram_id, &described_schema)).await;
    let mut schema = read_schema(&server, token, diagram_id).await;
    schema["revision"] = described_schema["revision"].clone();
    assert_eq!(schema, described_schema, "the diagram is the one described");

    let proposal = send_for(&server, token, diagram_id, &body).await;
    for field in ["diagram_id", "title", "message", "state", "counts"] {
        assert_eq!(proposal[field], answer["data"][field], "{field}");
    }
    assert_applied(&server, &server.owner_token, token, &proposal).await;

    let after = read_schema(&server, token, diagram_id).await;
    let bicycles = named(&after["tables"], "bicycles");
    named(&bicycles["columns"], "serviced_on");
    let stations = named(&after["tables"], "stations");
    let renamed = named(&stations["columns"], "title");
    assert_eq!(renamed["id"], body["patch"]["ops"][1]["id"]);
    let rentals = named(&after["tables"], "rentals");
    let relationships = after["relationships"].as_array().expect("a list");
    assert_eq!(relationships.len(), 2);
    assert!(relationships.iter().any(|relationship| {
        relationship["from"]["table"]["id"] == rentals["id"]
            && relationship["to"]["table"]["id"] == bicycles["id"]
    }));
}
