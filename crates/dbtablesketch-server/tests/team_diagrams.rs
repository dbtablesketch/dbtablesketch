//! Diagrams in a team over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set): making them there (row B2, TM-02.5), the lists of each
//! place (DM-06.2) and deleting a team with everything in it (TM-01.8).

mod common;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE};
use axum::http::{Method, Request, StatusCode};
use serde_json::{Value, json};

use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, SharingServer, fake_png, session_token,
};
use common::team_server::{MEMBER_USER_ID, MISSING_TEAM_ID, TeamServer};
use common::{TestDatabase, TestDatabaseKind, valid_password};

const MARY_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";
const MARY_EMAIL: &str = "mary@example.com";

/// A diagram id that ends in `number`.
fn diagram_id(number: u32) -> String {
    format!("0193b8a0-0000-7000-8000-0000000007{number:02}")
}

/// The library document under another id.
fn document(diagram_id: &str) -> String {
    LIBRARY_DOCUMENT.replacen(LIBRARY_ID, diagram_id, 1)
}

/// Makes a diagram, in this team or as the person's own.
async fn create_diagram(
    server: &SharingServer,
    token: &str,
    team_id: Option<&str>,
    diagram_id: &str,
) -> Answer {
    let path = match team_id {
        Some(team_id) => format!("/api/diagrams?team_id={team_id}"),
        None => "/api/diagrams".to_owned(),
    };
    server
        .send(
            Method::POST,
            &path,
            Some(&document(diagram_id)),
            Some(token),
        )
        .await
}

/// The ids and levels of a list, in its order.
async fn listed(server: &SharingServer, token: &str, query: &str) -> Vec<(String, String)> {
    let answer = server
        .send(
            Method::GET,
            &format!("/api/diagrams{query}"),
            None,
            Some(token),
        )
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    let body = answer.json();
    let text = |entry: &Value, field: &str| {
        entry[field]
            .as_str()
            .expect("a listed diagram has its id and level")
            .to_owned()
    };
    body.as_array()
        .expect("the list is an array")
        .iter()
        .map(|entry| (text(entry, "id"), text(entry, "access")))
        .collect()
}

/// Expected entries of a list, by the number in the id.
fn entries(expected: &[(u32, &str)]) -> Vec<(String, String)> {
    expected
        .iter()
        .map(|(number, level)| (diagram_id(*number), (*level).to_owned()))
        .collect()
}

/// Signs up a third person beside the owner and the member, and answers their session token.
async fn add_mary(server: &SharingServer) -> String {
    server
        .database
        .execute(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             SELECT ?, 'Mary Shaw', ?, password_hash, role, created_at, updated_at \
             FROM users WHERE id = ?",
            &[MARY_USER_ID, MARY_EMAIL, MEMBER_USER_ID],
        )
        .await;
    let body = json!({ "email": MARY_EMAIL, "password": valid_password() });
    let answer = server
        .send(
            Method::POST,
            "/api/auth/sign-in",
            Some(&body.to_string()),
            None,
        )
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    session_token(&answer)
}

/// Makes a team and answers its id.
async fn create_team(server: &SharingServer, token: &str, name: &str) -> String {
    let created = server
        .send(
            Method::POST,
            "/api/teams",
            Some(&json!({ "name": name }).to_string()),
            Some(token),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    created.json()["id"]
        .as_str()
        .expect("a team has an id")
        .to_owned()
}

// AC: DM-06.2
#[tokio::test]
async fn dm_06_2_each_list_holds_what_the_person_can_open_in_its_place() {
    let team_server = TeamServer::start("lists").await;
    let server = &team_server.server;
    let mary_token = add_mary(server).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let shop_id = team_server.team_id.as_str();
    let library_team_id = create_team(server, &mary_token, "Library").await;
    for (token, team_id, number) in [
        (owner_token, Some(shop_id), 11),
        (owner_token, Some(shop_id), 12),
        (member_token, Some(shop_id), 13),
        (&mary_token, Some(library_team_id.as_str()), 14),
        (member_token, None, 15),
        (&mary_token, None, 16),
        (&mary_token, None, 17),
    ] {
        let created = create_diagram(server, token, team_id, &diagram_id(number)).await;
        assert_eq!(created.status, StatusCode::CREATED, "diagram {number}");
    }
    team_server
        .change(
            "DELETE FROM diagram_group_grants WHERE diagram_id = ?",
            &[&diagram_id(12)],
        )
        .await;
    team_server.grant_to_member(&diagram_id(14), "view").await;
    team_server
        .grant_to_member(&diagram_id(16), "comment")
        .await;

    let shop_query = format!("?team_id={shop_id}");
    let library_query = format!("?team_id={library_team_id}");
    for (case, token, query, expected) in [
        ("member, own", member_token, "", entries(&[(15, "admin")])),
        (
            "member, not shared",
            member_token,
            "?shared=false",
            entries(&[(15, "admin")]),
        ),
        (
            "member, team",
            member_token,
            shop_query.as_str(),
            entries(&[(13, "admin"), (11, "edit")]),
        ),
        (
            "member, shared",
            member_token,
            "?shared=true",
            entries(&[(16, "comment"), (14, "view")]),
        ),
        (
            "owner, own",
            owner_token,
            "",
            vec![(LIBRARY_ID.to_owned(), "admin".to_owned())],
        ),
        (
            "owner, team",
            owner_token,
            shop_query.as_str(),
            entries(&[(13, "admin"), (12, "admin"), (11, "admin")]),
        ),
        ("owner, shared", owner_token, "?shared=true", Vec::new()),
        (
            "mary, own",
            &mary_token,
            "",
            entries(&[(17, "admin"), (16, "admin")]),
        ),
        (
            "mary, team",
            &mary_token,
            library_query.as_str(),
            entries(&[(14, "admin")]),
        ),
        ("mary, shared", &mary_token, "?shared=true", Vec::new()),
    ] {
        assert!(listed(server, token, query).await == expected, "{case}");
    }

    // A guest of one of its diagrams is not in the team either.
    let missing_query = format!("?team_id={MISSING_TEAM_ID}");
    for (case, token, query) in [
        ("a guest", member_token, library_query.as_str()),
        ("an outsider", &mary_token, shop_query.as_str()),
    ] {
        let read = async |query: &str| {
            server
                .send(
                    Method::GET,
                    &format!("/api/diagrams{query}"),
                    None,
                    Some(token),
                )
                .await
        };
        let refused = read(query).await;
        assert_eq!(refused.status, StatusCode::NOT_FOUND, "{case}");
        assert!(refused == read(&missing_query).await, "{case}");
    }

    // In the team the same diagram is no longer a shared one.
    team_server
        .change(
            "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'member')",
            &[&library_team_id, MEMBER_USER_ID],
        )
        .await;
    assert!(listed(server, member_token, "?shared=true").await == entries(&[(16, "comment")]));
    assert!(listed(server, member_token, &library_query).await == entries(&[(14, "edit")]));
}

// AC: DM-06.2
#[tokio::test]
async fn dm_06_2_a_query_that_names_no_single_place_is_refused() {
    let team_server = TeamServer::start("invalid-place").await;
    let team_id = &team_server.team_id;
    for (query_index, (method, query)) in [
        (Method::GET, format!("?team_id={team_id}&shared=true")),
        (Method::GET, "?shared=maybe".to_owned()),
        (Method::GET, format!("?team_id={team_id}&team_id={team_id}")),
        (
            Method::POST,
            format!("?team_id={team_id}&team_id={team_id}"),
        ),
    ]
    .into_iter()
    .enumerate()
    {
        let body = (method == Method::POST).then(|| document(&diagram_id(11)));
        let answer = team_server
            .owner_sends(method, &format!("/api/diagrams{query}"), body.as_deref())
            .await;
        assert_eq!(
            answer.status,
            StatusCode::UNPROCESSABLE_ENTITY,
            "query {query_index}"
        );
        assert_eq!(answer.error_code(), "invalid_fields", "query {query_index}");
    }
}

// AC: DM-06.2
#[tokio::test]
async fn dm_06_2_a_team_with_2000_diagrams_lists_only_those_with_a_level() {
    let team_server = TeamServer::start("many").await;
    let server = &team_server.server;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server
        .change(
            "INSERT INTO diagrams (id, team_id, revision, name, description, dialect, \
             table_count, created_at, updated_at) \
             WITH RECURSIVE numbers (number) AS (SELECT 1 UNION ALL \
             SELECT number + 1 FROM numbers WHERE number < 2000) \
             SELECT 'bulk-' || CAST(number AS TEXT), ?, 1, 'Bulk', '', 'postgresql', 0, \
             '2026-12-13T09:30:00Z', '2026-12-13T09:30:00Z' FROM numbers",
            &[&team_server.team_id],
        )
        .await;
    team_server
        .change(
            "INSERT INTO diagram_user_grants (diagram_id, user_id, level) \
             SELECT id, ?, 'view' FROM diagrams WHERE id LIKE 'bulk-%00'",
            &[MEMBER_USER_ID],
        )
        .await;
    let query = format!("?team_id={}", team_server.team_id);
    let member_list = listed(server, &server.member_token, &query).await;
    assert_eq!(member_list.len(), 20);
    assert!(member_list.iter().all(|(_, level)| level == "view"));
    let owner_list = listed(server, &server.owner_token, &query).await;
    assert_eq!(owner_list.len(), 2000);
    assert!(owner_list.iter().all(|(_, level)| level == "admin"));
}

// AC: TM-02.1
#[tokio::test]
async fn tm_02_1_every_role_makes_diagrams_in_the_team_and_nobody_else_does() {
    let team_server = TeamServer::start("create-roles").await;
    let server = &team_server.server;
    team_server.move_library_into_team().await;
    for case in ["an outsider", "a guest"] {
        if case == "a guest" {
            team_server.grant_to_member(LIBRARY_ID, "comment").await;
        }
        let contents_before = server.database.contents().await;
        // The library's id is taken, which nobody outside the team learns either.
        for new_id in [diagram_id(11), LIBRARY_ID.to_owned()] {
            let refused = create_diagram(
                server,
                &server.member_token,
                Some(&team_server.team_id),
                &new_id,
            )
            .await;
            assert_eq!(refused.status, StatusCode::NOT_FOUND, "{case}");
            let missing =
                create_diagram(server, &server.member_token, Some(MISSING_TEAM_ID), &new_id).await;
            assert!(refused == missing, "{case}");
        }
        assert!(
            server.database.contents().await == contents_before,
            "{case} changed a table"
        );
    }
    for (role, number) in [("member", 11), ("admin", 12), ("owner", 13)] {
        team_server.set_role(MEMBER_USER_ID, role).await;
        let created = create_diagram(
            server,
            &server.member_token,
            Some(&team_server.team_id),
            &diagram_id(number),
        )
        .await;
        assert_eq!(created.status, StatusCode::CREATED, "{role}");
    }
}

// AC: TM-02.5
#[tokio::test]
async fn tm_02_5_a_member_has_admin_on_the_diagram_they_make_and_no_level_on_a_colleagues() {
    let team_server = TeamServer::start("create-grants").await;
    let server = &team_server.server;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server
        .change("UPDATE user_groups SET default_level = NULL", &[])
        .await;
    for (token, number) in [(&server.member_token, 11), (&server.owner_token, 12)] {
        let created = create_diagram(
            server,
            token,
            Some(&team_server.team_id),
            &diagram_id(number),
        )
        .await;
        assert_eq!(created.status, StatusCode::CREATED, "diagram {number}");
    }
    let read = async |number: u32| {
        team_server
            .member_sends(
                Method::GET,
                &format!("/api/diagrams/{}", diagram_id(number)),
                None,
            )
            .await
    };
    assert_eq!(read(11).await.json()["access"], "admin");
    assert_eq!(read(12).await.status, StatusCode::NOT_FOUND);
    let team_query = format!("?team_id={}", team_server.team_id);
    assert!(listed(server, &server.member_token, &team_query).await == entries(&[(11, "admin")]));
    assert!(listed(server, &server.member_token, "").await.is_empty());

    team_server.grant_to_member(&diagram_id(12), "view").await;
    assert_eq!(read(12).await.json()["access"], "view");
}

/// Every table a team or one of its diagrams has rows in.
const TABLES_OF_A_TEAM: [&str; 15] = [
    "teams",
    "team_members",
    "user_groups",
    "user_group_members",
    "folders",
    "diagrams",
    "diagram_documents",
    "diagram_user_grants",
    "diagram_group_grants",
    "invitations",
    "embed_tokens",
    "diagram_favorites",
    "diagram_thumbnails",
    "diagram_versions",
    "diagram_share_images",
];

/// Makes a team of the owner with a row in each of [`TABLES_OF_A_TEAM`], and answers its id.
async fn create_full_team(team_server: &TeamServer, name: &str, diagram_id: &str) -> String {
    let server = &team_server.server;
    let team_id = create_team(server, &server.owner_token, name).await;
    let created = create_diagram(server, &server.owner_token, Some(&team_id), diagram_id).await;
    assert_eq!(created.status, StatusCode::CREATED);
    let diagram_path = format!("/api/diagrams/{diagram_id}");
    for (method, path, body) in [
        (Method::PUT, "/favorite", None),
        (
            Method::POST,
            "/versions",
            Some(json!({ "name": "First", "note": "", "revision": 1 })),
        ),
        (
            Method::PUT,
            "/visibility",
            Some(json!({ "visibility": "public" })),
        ),
    ] {
        let body = body.map(|body| body.to_string());
        let answer = team_server
            .owner_sends(method, &format!("{diagram_path}{path}"), body.as_deref())
            .await;
        assert!(answer.status.is_success(), "{path}: {}", answer.status);
    }
    for (path, content_type) in [("/thumbnail", "image/webp"), ("/share-image", "image/png")] {
        let request = Request::put(format!("{diagram_path}{path}?revision=1"))
            .header(
                COOKIE,
                format!("dbtablesketch_session={}", server.owner_token),
            )
            .header(CONTENT_TYPE, content_type)
            .body(Body::from(fake_png(64, 1)))
            .expect("the request is valid");
        let answer = server.send_request(request).await;
        assert!(answer.status.is_success(), "{path}: {}", answer.status);
    }
    team_server
        .change(
            "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'member')",
            &[&team_id, MEMBER_USER_ID],
        )
        .await;
    team_server
        .change(
            "INSERT INTO user_group_members (group_id, user_id) \
             SELECT id, ? FROM user_groups WHERE team_id = ?",
            &[MEMBER_USER_ID, &team_id],
        )
        .await;
    let folder_body = json!({ "name": "Drafts" }).to_string();
    let made = team_server
        .owner_sends(
            Method::POST,
            &format!("/api/teams/{team_id}/folders"),
            Some(&folder_body),
        )
        .await;
    assert_eq!(made.status, StatusCode::CREATED);
    let placement = json!({ "folder_id": made.json()["id"] }).to_string();
    let put = team_server
        .owner_sends(
            Method::PUT,
            &format!("{diagram_path}/folder"),
            Some(&placement),
        )
        .await;
    assert_eq!(put.status, StatusCode::NO_CONTENT);
    team_server
        .change(
            "INSERT INTO invitations (id, token_hash, email, invited_by, expires_at, team_id, role) \
             VALUES ('to-team', 'to-team', 'new@example.com', ?, '2026-12-20T09:30:00Z', ?, 'member')",
            &[MEMBER_USER_ID, &team_id],
        )
        .await;
    team_server
        .change(
            "INSERT INTO invitations \
             (id, token_hash, email, invited_by, expires_at, diagram_id, level) \
             VALUES ('to-diagram', 'to-diagram', 'new@example.com', ?, '2026-12-20T09:30:00Z', \
             ?, 'view')",
            &[MEMBER_USER_ID, diagram_id],
        )
        .await;
    team_server
        .change(
            "INSERT INTO embed_tokens (token_hash, diagram_id, session_id, expires_at) \
             SELECT 'embed', ?, token_hash, expires_at FROM sessions WHERE user_id = ?",
            &[diagram_id, MEMBER_USER_ID],
        )
        .await;
    team_id
}

/// Adds a trigger that refuses every `DELETE` on `teams`, which comes after the diagrams are gone.
async fn refuse_team_deletes(database: &TestDatabase) {
    match database.kind() {
        TestDatabaseKind::Sqlite => {
            database
                .execute(
                    "CREATE TRIGGER refuse_team_delete BEFORE DELETE ON teams \
                     BEGIN SELECT RAISE(ABORT, 'refused by the test'); END",
                    &[],
                )
                .await;
        }
        TestDatabaseKind::Postgres => {
            database
                .execute(
                    "CREATE FUNCTION refuse_team_delete() RETURNS trigger LANGUAGE plpgsql AS \
                     $$ BEGIN RAISE EXCEPTION 'refused by the test'; END $$",
                    &[],
                )
                .await;
            database
                .execute(
                    "CREATE TRIGGER refuse_team_delete BEFORE DELETE ON teams \
                     FOR EACH ROW EXECUTE FUNCTION refuse_team_delete()",
                    &[],
                )
                .await;
        }
    }
}

async fn allow_team_deletes(database: &TestDatabase) {
    let statement = match database.kind() {
        TestDatabaseKind::Sqlite => "DROP TRIGGER refuse_team_delete",
        TestDatabaseKind::Postgres => "DROP TRIGGER refuse_team_delete ON teams",
    };
    database.execute(statement, &[]).await;
}

// AC: TM-01.8
#[tokio::test]
async fn tm_01_8_a_team_goes_with_everything_in_it_or_stays_as_it_is() {
    let team_server = TeamServer::start("delete-team").await;
    let database = &team_server.server.database;
    let contents_without = database.contents().await;
    let team_id = create_full_team(&team_server, "Doomed", &diagram_id(11)).await;
    let contents_with = database.contents().await;
    for table_name in TABLES_OF_A_TEAM {
        assert!(
            contents_with[table_name].len() > contents_without[table_name].len(),
            "the team has no row in {table_name}"
        );
    }
    let delete_team = async |body: Value| {
        team_server
            .owner_sends(
                Method::DELETE,
                &format!("/api/teams/{team_id}"),
                Some(&body.to_string()),
            )
            .await
    };

    for body in [
        json!({ "confirmation": "doomed" }),
        json!({ "confirmation": "Shop" }),
        json!({ "confirmation": "" }),
        json!({}),
    ] {
        let refused = delete_team(body.clone()).await;
        assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");
        assert_eq!(refused.error_code(), "confirmation_mismatch", "{body}");
    }
    let confirmation = json!({ "confirmation": "Doomed" });
    refuse_team_deletes(database).await;
    let failed = delete_team(confirmation.clone()).await;
    assert_eq!(failed.status, StatusCode::INTERNAL_SERVER_ERROR);
    assert!(
        database.contents().await == contents_with,
        "a refused or failed deletion changed a table"
    );

    allow_team_deletes(database).await;
    let deleted = delete_team(confirmation.clone()).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let contents_after = database.contents().await;
    for (table_name, rows) in &contents_without {
        if table_name == "audit_events" {
            // What is left of the team: the instance's event of its deletion.
            assert_eq!(contents_after[table_name].len(), rows.len() + 1);
            continue;
        }
        assert!(
            contents_after[table_name] == *rows,
            "{table_name} is not as it was without the team"
        );
    }
    let again = delete_team(confirmation).await;
    assert_eq!(again.status, StatusCode::NOT_FOUND);
}
