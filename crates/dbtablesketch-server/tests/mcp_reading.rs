//! The tools that read diagrams at `/mcp` (MC-03.1 to MC-03.4), held to what `/v1` answers the same token,
//! over the real router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL`
//! is set).

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::error::INTERNAL_ERROR_MESSAGE;
use serde_json::{Value, json};

use common::mcp_answers::{
    assert_refused_arguments, call_tool, marked_answer, refused_names, tool_answer_of,
};
use common::mcp_requests::{
    NEWEST_REVISION, assert_mcp_answer, mcp_message, mcp_request, send_mcp,
};
use common::sharing_server::{LIBRARY_ID, SharingServer, answer_of};
use common::team_server::TeamServer;
use common::v1_diagrams::{
    EVERY_FIELD_PATH, create_diagram, delete_diagram, read_repository_json, schema_path,
};
use common::v1_proposals::{proposal_of, send_proposal};
use common::v1_requests::{add_diagram, make_api_token, v1_get, v1_request};

const ONLINE_SHOP_PATH: &str = "packages/core-protocol/fixtures/online-shop/postgresql.dbts.json";

const PUBLIC_URL: &str = "https://diagrams.example.com";

/// What the list says of the diagrams, one array for each: name, id, address, database, tables and last
/// change.
fn listed_diagrams(text: &str) -> Vec<Vec<String>> {
    marked_answer(text)
        .inside
        .split("\n- ")
        .map(|diagram| {
            let lines = diagram.lines().map(|line| {
                let (_, value) = line.split_once(": ").expect("a name and a value");
                serde_json::from_str::<String>(value).unwrap_or_else(|_| value.to_owned())
            });
            lines.collect()
        })
        .collect()
}

/// The same of a page of `/v1`.
fn diagrams_of_v1(page: &Value) -> Vec<Vec<String>> {
    let diagrams = page["data"].as_array().expect("a list");
    let fields = ["name", "id", "url", "dialect", "table_count", "updated_at"];
    diagrams
        .iter()
        .map(|diagram| {
            let values = fields.iter().map(|field| match &diagram[field] {
                Value::String(text) => text.clone(),
                other => other.to_string(),
            });
            values.collect()
        })
        .collect()
}

fn cursor_of(text: &str) -> Option<String> {
    text.lines()
        .find_map(|line| line.strip_prefix("cursor: "))
        .map(str::to_owned)
}

// AC: MC-03.1
#[tokio::test]
async fn mc_03_1_the_pages_are_those_of_v1_for_the_same_token() {
    let team_server = TeamServer::start("mcp-list").await;
    let server = &team_server.server;
    let owner_id = team_server.owner_user_id.as_str();
    for (number, diagram_id) in ["first", "second", "a_b \u{e4}/1", "fourth"]
        .into_iter()
        .enumerate()
    {
        let created_at = format!("2026-12-0{}T10:00:00Z", number + 1);
        add_diagram(server, diagram_id, owner_id, None, &created_at).await;
    }
    let team_id = team_server.team_id.as_str();
    let created_at = "2026-12-05T10:00:00Z";
    add_diagram(server, "of-the-team", owner_id, Some(team_id), created_at).await;

    for (team_id, diagram_count) in [(None, 5), (Some(team_id), 1)] {
        let made = make_api_token(server, &server.owner_token, team_id, "read").await;
        for limit in [None, Some(1), Some(2), Some(5), Some(100)] {
            let mut cursor: Option<String> = None;
            let mut listed_count = 0;
            loop {
                let case = format!("{team_id:?} {limit:?} {cursor:?}");
                let arguments = json!({ "limit": limit, "cursor": cursor });
                let answer = call_tool(server, "list_diagrams", arguments, &made.token).await;
                let text = answer.success(&case);

                let parameters = [
                    limit.map(|limit| format!("limit={limit}")),
                    cursor.map(|cursor| format!("cursor={cursor}")),
                ];
                let query = parameters.into_iter().flatten().collect::<Vec<_>>();
                let path = format!("/v1/diagrams?{}", query.join("&"));
                let page = v1_get(server, &path, Some(&made.token)).await.json();
                let expected = diagrams_of_v1(&page);
                assert_eq!(listed_diagrams(&text), expected, "{case}");
                listed_count += expected.len();
                cursor = cursor_of(&text);
                assert_eq!(json!(cursor), page["next_cursor"], "{case}");
                if cursor.is_none() {
                    assert!(text.ends_with("There are no more diagrams."), "{text}");
                    break;
                }
            }
            assert_eq!(listed_count, diagram_count, "{team_id:?} {limit:?}");
        }
    }
}

// AC: MC-03.1
#[tokio::test]
async fn mc_03_1_a_token_without_diagrams_is_told_so() {
    let server = SharingServer::start("mcp-list-empty").await;
    let made = make_api_token(&server, &server.member_token, None, "read").await;
    let answer = call_tool(&server, "list_diagrams", json!({}), &made.token).await;
    assert_eq!(
        answer.success("no diagrams"),
        "There is no diagram that this token opens."
    );
}

// AC: MC-03.1, MC-07.4
#[tokio::test]
async fn mc_03_1_what_v1_refuses_is_refused() {
    let server = SharingServer::start("mcp-list-refused").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let cases: [(Value, &[&str]); 13] = [
        (json!({}), &[]),
        (json!({ "limit": null, "cursor": null }), &[]),
        (json!({ "limit": 1 }), &[]),
        (json!({ "limit": 100.0 }), &[]),
        (json!({ "limit": 0 }), &["limit"]),
        (json!({ "limit": 101 }), &["limit"]),
        (json!({ "limit": -1 }), &["limit"]),
        (json!({ "limit": 1.5 }), &["limit"]),
        (json!({ "limit": "5" }), &["limit"]),
        (json!({ "limit": [5] }), &["limit"]),
        (json!({ "cursor": 5 }), &["cursor"]),
        (
            json!({ "limit": 0, "cursor": {}, "page": 2 }),
            &["limit", "cursor", "page"],
        ),
        (json!({ "team_id": null }), &["team_id"]),
    ];
    assert_refused_arguments(&server, "list_diagrams", &made.token, &cases).await;
    // A text the schema takes, and that no answer gave.
    for cursor in ["", "first", "MQ"] {
        let arguments = json!({ "cursor": cursor });
        let answer = call_tool(&server, "list_diagrams", arguments, &made.token).await;
        let text = answer.refusal("invalid_fields", cursor);
        assert_eq!(refused_names(&text), ["cursor"]);
    }
}

// AC: MC-07.4
#[tokio::test]
async fn mc_07_4_a_failing_database_is_told_without_its_cause() {
    let server = SharingServer::start("mcp-list-failing").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let breaking_statement = "ALTER TABLE diagram_favorites RENAME TO moved_favorites";
    server.database.execute(breaking_statement, &[]).await;
    for (tool_name, arguments) in [
        ("list_diagrams", json!({})),
        ("get_schema", json!({ "diagram_id": LIBRARY_ID })),
        ("get_diagram_link", json!({ "diagram_id": LIBRARY_ID })),
    ] {
        let call = json!({ "name": tool_name, "arguments": arguments });
        let token = Some(made.token.as_str());
        let answer = send_mcp(&server, NEWEST_REVISION, "tools/call", call, token).await;
        assert_eq!(
            answer.json()["error"],
            json!({ "code": -32603, "message": INTERNAL_ERROR_MESSAGE }),
            "{tool_name}"
        );
    }
}

// AC: MC-03.2
#[tokio::test]
async fn mc_03_2_a_schema_has_the_bytes_of_v1_at_both_levels() {
    let server = SharingServer::start("mcp-schema").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    for diagram_path in [
        EVERY_FIELD_PATH,
        "packages/core-protocol/fixtures/export/diagrams/markdown-hard-text.dbts.json",
        ONLINE_SHOP_PATH,
        "packages/core-protocol/fixtures/online-shop/sqlserver.dbts.json",
    ] {
        let document = read_repository_json(diagram_path);
        create_diagram(&server, &document).await;
        for (level, query) in [
            (None, "format=markdown"),
            (Some("detailed"), "format=markdown&level=detailed"),
            (Some("simple"), "format=markdown&level=simple"),
        ] {
            let case = format!("{diagram_path} {level:?}");
            let arguments = json!({ "diagram_id": document["id"], "level": level });
            let answer = call_tool(&server, "get_schema", arguments, &made.token).await;
            let answered = marked_answer(&answer.success(&case));

            let path = format!("{}?{query}", schema_path(&document));
            let request = v1_request(Method::GET, &path, Some(&made.token));
            let of_v1 = server.send_request(request).await;
            assert_eq!(of_v1.status, StatusCode::OK, "{case}");
            assert!(
                format!("{}\n", answered.inside).as_bytes() == of_v1.body,
                "{case} differs from /v1:\n{}",
                answered.inside
            );
        }
        // The online shops have one id.
        delete_diagram(&server, &document).await;
    }
}

// AC: MC-03.2
#[tokio::test]
async fn mc_03_2_named_tables_come_alone_and_an_unknown_name_is_told() {
    let server = SharingServer::start("mcp-schema-tables").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let shop = read_repository_json(ONLINE_SHOP_PATH);
    create_diagram(&server, &shop).await;
    let read_tables = |tables: Value| {
        let arguments = json!({ "diagram_id": shop["id"], "tables": tables });
        call_tool(&server, "get_schema", arguments, &made.token)
    };
    for tables in [
        json!(["orders", "order_items"]),
        json!(["public.order_items", "orders", "orders"]),
    ] {
        let text = read_tables(tables).await.success("two tables");
        let inside = marked_answer(&text).inside;
        let headings: Vec<&str> = inside
            .lines()
            .filter(|line| line.starts_with("### "))
            .collect();
        assert_eq!(headings, ["### order_items", "### orders"], "{inside}");
        // As a scope with these tables has it (EX-10.5).
        assert!(inside.contains("(not in this export)"), "{inside}");
    }

    let answer = read_tables(json!(["orders", "no such table", "Orders"])).await;
    let text = answer.refusal("invalid_fields", "two unknown names");
    assert_eq!(refused_names(&text), ["tables"]);
    let refusal = marked_answer(&text);
    assert_eq!(
        refusal.inside,
        "This diagram has no table \"no such table\", \"Orders\"."
    );
    assert!(!refusal.outside.contains("no such table"));
    // The names are the caller's own, and as long as it made them.
    let long_names: Vec<String> = (0..500).map(|_| "n".repeat(1_000)).collect();
    let answer = read_tables(json!(long_names)).await;
    answer.refusal("invalid_fields", "long names");
}

// AC: MC-03.2, MC-03.4, MC-07.4
#[tokio::test]
async fn mc_03_2_the_schema_and_the_tools_refuse_the_same_arguments() {
    let server = SharingServer::start("mcp-schema-refused").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let with = |name: &str, value: Value| {
        let mut arguments = json!({ "diagram_id": LIBRARY_ID });
        arguments[name] = value;
        arguments
    };
    let of_both: [(Value, &[&str]); 5] = [
        (json!({ "diagram_id": LIBRARY_ID }), &[]),
        (json!({}), &["diagram_id"]),
        (json!({ "diagram_id": null }), &["diagram_id"]),
        (json!({ "diagram_id": 7 }), &["diagram_id"]),
        (with("colour", json!("green")), &["colour"]),
    ];
    for tool_name in ["get_schema", "get_diagram_link"] {
        assert_refused_arguments(&server, tool_name, &made.token, &of_both).await;
    }
    let of_the_schema: [(Value, &[&str]); 16] = [
        (with("level", json!("simple")), &[]),
        (with("level", Value::Null), &[]),
        (with("level", json!("short")), &["level"]),
        (with("level", json!("Simple")), &["level"]),
        (with("level", json!(["simple"])), &["level"]),
        (with("tables", json!(["books"])), &[]),
        (with("tables", Value::Null), &[]),
        (with("tables", json!([])), &["tables"]),
        (with("tables", json!("books")), &["tables"]),
        (with("tables", json!(["books", 1])), &["tables"]),
        (with("tables", json!(vec!["books"; 501])), &["tables"]),
        (with("tables", json!(vec!["books"; 500])), &[]),
        (with("with_ids", json!(false)), &[]),
        (with("with_ids", json!("true")), &["with_ids"]),
        (with("with_ids", json!(1)), &["with_ids"]),
        (
            json!({ "level": 1, "tables": {}, "with_ids": [], "limit": 1 }),
            &["diagram_id", "level", "tables", "with_ids", "limit"],
        ),
    ];
    assert_refused_arguments(&server, "get_schema", &made.token, &of_the_schema).await;
}

// AC: MC-03.2, MC-03.4
#[tokio::test]
async fn mc_03_2_a_diagram_that_is_not_there_is_not_found() {
    let team_server = TeamServer::start("mcp-not-found").await;
    let server = &team_server.server;
    let owner_id = team_server.owner_user_id.as_str();
    // Longer than the tools take, though the person can open it.
    let long_id = "l".repeat(201);
    add_diagram(server, &long_id, owner_id, None, "2026-12-01T10:00:00Z").await;
    let own = make_api_token(server, &server.owner_token, None, "read").await;
    let team_id = Some(team_server.team_id.as_str());
    let of_the_team = make_api_token(server, &server.owner_token, team_id, "read").await;
    for tool_name in ["get_schema", "get_diagram_link"] {
        let mut texts = Vec::new();
        for (diagram_id, token) in [
            ("no-such-diagram", &own.token),
            ("", &own.token),
            ("zero\0byte", &own.token),
            (long_id.as_str(), &own.token),
            // In another place than the token's.
            (LIBRARY_ID, &of_the_team.token),
        ] {
            let arguments = json!({ "diagram_id": diagram_id });
            let answer = call_tool(server, tool_name, arguments, token).await;
            texts.push(answer.refusal("not_found", diagram_id));
        }
        assert!(texts[0].contains("list_diagrams"), "{}", texts[0]);
        assert!(texts.iter().all(|text| *text == texts[0]), "{texts:?}");
    }
}

/// The id a line of the answer has for the object with this kind and name.
fn answered_id(inside: &str, object: &str) -> String {
    let beginning = format!("- {object}: `");
    let line = inside
        .lines()
        .find_map(|line| line.strip_prefix(&beginning));
    let id = line.and_then(|line| line.strip_suffix('`'));
    id.unwrap_or_else(|| panic!("no id of {object} in {inside}"))
        .to_owned()
}

/// The ids of everything in a schema that a patch can name.
fn object_ids(document: &Value) -> Vec<&str> {
    fn collect<'document>(object: &'document Value, ids: &mut Vec<&'document str>) {
        ids.extend(object["id"].as_str());
        for part in ["columns", "indexes", "checks"] {
            for inner in object[part].as_array().into_iter().flatten() {
                collect(inner, ids);
            }
        }
    }
    let mut ids = Vec::new();
    for kind in [
        "schemas",
        "tables",
        "relationships",
        "enums",
        "groups",
        "notes",
    ] {
        let objects = document["schema"][kind].as_array().expect("a list");
        for object in objects {
            collect(object, &mut ids);
        }
    }
    ids
}

// AC: MC-03.3
#[tokio::test]
async fn mc_03_3_with_ids_every_object_has_its_id_behind_the_same_bytes() {
    let server = SharingServer::start("mcp-schema-ids").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let document = read_repository_json(EVERY_FIELD_PATH);
    create_diagram(&server, &document).await;
    let read = |with_ids: Value| {
        let arguments = json!({ "diagram_id": document["id"], "with_ids": with_ids });
        call_tool(&server, "get_schema", arguments, &made.token)
    };
    let plain = marked_answer(&read(json!(false)).await.success("without ids")).inside;
    let answered = marked_answer(&read(json!(true)).await.success("with ids")).inside;
    let ids_part = answered.strip_prefix(&plain).expect("the same bytes first");
    assert!(ids_part.contains("\nRevision: 1\n"), "{ids_part}");
    assert!(!plain.contains("Revision: "));
    let ids = object_ids(&document);
    assert!(ids.len() > 20, "the fixture has objects of every kind");
    for id in ids {
        let lines = ids_part
            .lines()
            .filter(|line| line.ends_with(&format!(": `{id}`")));
        assert_eq!(lines.count(), 1, "{id} in {ids_part}");
    }
}

// AC: MC-03.3
#[tokio::test]
async fn mc_03_3_a_patch_can_be_written_from_the_answer_alone() {
    let server = SharingServer::start("mcp-schema-patch").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let arguments = json!({
        "diagram_id": LIBRARY_ID,
        "tables": ["books"],
        "with_ids": true,
    });
    let answer = call_tool(&server, "get_schema", arguments, &made.token).await;
    let inside = marked_answer(&answer.success("one table")).inside;
    let table_id = answered_id(&inside, "table books");
    let proposal = json!({
        "title": "Say what a book is",
        "patch": { "version": 1, "ops": [
            { "op": "table.update", "id": table_id, "set": { "comment": "One printed copy" } },
            { "op": "column.add", "table_id": table_id,
                "column": { "id": "new", "name": "printed_on" } },
        ] },
    });
    let sent = proposal_of(&send_proposal(&server, &made.token, &proposal).await);
    assert_eq!(sent["state"], "open");
}

// AC: MC-03.4
#[tokio::test]
async fn mc_03_4_a_private_diagram_has_one_address_and_a_public_one_all() {
    let server = SharingServer::start("mcp-link").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    server
        .database
        .execute(
            "UPDATE diagrams SET name = ? WHERE id = ?",
            &["Shop [v2] (new)", LIBRARY_ID],
        )
        .await;
    let read_link = |public_url: Option<&str>| {
        let call = json!({
            "name": "get_diagram_link",
            "arguments": { "diagram_id": LIBRARY_ID },
        });
        let message = mcp_message(NEWEST_REVISION, "tools/call", call);
        let request = mcp_request(Some(NEWEST_REVISION), &message, Some(&made.token));
        let state = server
            .state()
            .with_public_url(public_url.map(str::to_owned));
        async move {
            let answer = answer_of(state, request).await;
            assert_mcp_answer(&answer, "a link");
            marked_answer(&tool_answer_of(&answer).success("a link"))
        }
    };
    let addresses = [(None, ""), (Some(PUBLIC_URL), PUBLIC_URL)];
    for (public_url, base) in addresses {
        let private = read_link(public_url).await;
        assert_eq!(
            private.inside,
            format!("- name: \"Shop [v2] (new)\"\n- editor: {base}/d/{LIBRARY_ID}")
        );
        assert!(private.outside.contains("only people with access can open"));
        assert_eq!(private.outside.contains("are paths"), public_url.is_none());
    }

    let share_id = server.make_public().await;
    for (public_url, base) in addresses {
        let public = read_link(public_url).await;
        let shared = format!("{base}/s/{share_id}");
        assert_eq!(
            public.inside,
            format!(
                "- name: \"Shop [v2] (new)\"\n- editor: {base}/d/{LIBRARY_ID}\n\
                 - shared link: {shared}\n- embed address: {base}/embed/{share_id}\n\
                 - Markdown link: [Shop \\[v2\\] (new)]({shared})"
            )
        );
        assert!(public.outside.contains("This diagram is public"));
        assert_eq!(public.outside.contains("are paths"), public_url.is_none());
    }
}
