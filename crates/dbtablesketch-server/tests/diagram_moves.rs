//! Moving a diagram to another place over the real router and a real database (SQLite, or PostgreSQL
//! when `DBTABLESKETCH_TEST_DATABASE_URL` is set): who may, what stays and what goes, and what comes at
//! the same moment (DM-06.4 to DM-06.6, TM-05.4). No assertion message prints an id.

mod common;

use std::future::Future;
use std::time::Duration;

use axum::http::{Method, StatusCode};
use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::live::{LiveBatch, LiveDocument};
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::access::level::{AccessLevel, LevelCheck};
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::diagrams::service::list_fields_of;
use dbtablesketch_server::features::live::repository::{AppendOutcome, BatchContent, NewBatch};
use serde_json::value::RawValue;
use serde_json::{Value, json};

use common::audit_log::{clear_audit_events, event_by, hide_audit_events, stored_events};
use common::diagram_requests::MISSING_DIAGRAM_ID;
use common::discussion_steps::{discussions_path, insert_thread, numbered_id};
use common::invitation_steps::{InvitedTo, assert_error, invitation_count, member_accepts};
use common::proposal_steps::{declined, library_proposals_path};
use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, MEMBER_EMAIL, diagram_path, fake_png,
};
use common::team_server::{MEMBER_USER_ID, MISSING_TEAM_ID, TeamServer, grant_path, level_body};
use common::v1_proposals::add_proposal_sent_by;
use common::{TestDatabase, TestDatabaseKind, fixed_now};

const COLLEAGUE_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";
const GUEST_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000004";

/// The tables whose rows stay with a diagram that moves.
const STAYING_TABLES: [&str; 10] = [
    "api_idempotency_keys",
    "diagram_batches",
    "diagram_discussion_reads",
    "diagram_documents",
    "diagram_favorites",
    "diagram_share_images",
    "diagram_thumbnails",
    "diagram_versions",
    "discussion_threads",
    "proposals",
];

/// The tables whose rows a diagram loses when it moves.
const LOST_TABLES: [&str; 4] = [
    "diagram_group_grants",
    "diagram_user_grants",
    "embed_tokens",
    "invitations",
];

fn place_body(team_id: Option<&str>) -> String {
    json!({ "team_id": team_id }).to_string()
}

fn place_path(diagram_id: &str) -> String {
    format!("/api/diagrams/{diagram_id}/place")
}

fn outlook_path(diagram_id: &str, team_id: Option<&str>) -> String {
    let query = team_id.map_or(String::new(), |team_id| format!("?team_id={team_id}"));
    format!("{}{query}", place_path(diagram_id))
}

/// Makes a team through the API, whose owner has this session, and answers its id.
async fn create_team(team_server: &TeamServer, name: &str, session_token: &str) -> String {
    let created = team_server
        .server
        .send(
            Method::POST,
            "/api/teams",
            Some(&json!({ "name": name }).to_string()),
            Some(session_token),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED, "{name}");
    created.json()["id"]
        .as_str()
        .expect("a team has an id")
        .to_owned()
}

/// Puts the member into another team than the server's own.
async fn join(team_server: &TeamServer, team_id: &str, role: &str) {
    team_server
        .change(
            "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)",
            &[team_id, MEMBER_USER_ID, role],
        )
        .await;
}

async fn owner_moves(team_server: &TeamServer, team_id: Option<&str>) -> Answer {
    team_server
        .owner_sends(
            Method::PUT,
            &place_path(LIBRARY_ID),
            Some(&place_body(team_id)),
        )
        .await
}

async fn member_moves(team_server: &TeamServer, team_id: Option<&str>) -> Answer {
    team_server
        .member_sends(
            Method::PUT,
            &place_path(LIBRARY_ID),
            Some(&place_body(team_id)),
        )
        .await
}

/// The team, the owner and the folder of a diagram, an empty text for none; no row for no diagram.
async fn stored_places(team_server: &TeamServer, diagram_id: &str) -> Vec<Vec<String>> {
    team_server
        .server
        .database
        .text_rows(
            "SELECT COALESCE(team_id, ''), COALESCE(owner_user_id, ''), COALESCE(folder_id, '') \
             FROM diagrams WHERE id = ?",
            &[diagram_id],
        )
        .await
}

/// Who has a direct grant on the library and which level.
async fn user_grants(team_server: &TeamServer) -> Vec<Vec<String>> {
    team_server
        .server
        .database
        .text_rows(
            "SELECT user_id, level FROM diagram_user_grants WHERE diagram_id = ? ORDER BY user_id",
            &[LIBRARY_ID],
        )
        .await
}

/// The levels of the groups with a grant on the library, by the group's name.
async fn group_grants(team_server: &TeamServer) -> Vec<Vec<String>> {
    team_server
        .server
        .database
        .text_rows(
            "SELECT user_groups.team_id, user_groups.name, diagram_group_grants.level \
             FROM diagram_group_grants \
             JOIN user_groups ON user_groups.id = diagram_group_grants.group_id \
             WHERE diagram_group_grants.diagram_id = ? ORDER BY user_groups.name",
            &[LIBRARY_ID],
        )
        .await
}

/// Both requests about the place, by the person with this session: each is refused the same way and
/// changes nothing. Answers the refusal of the move.
async fn assert_move_refused(
    team_server: &TeamServer,
    session_token: &str,
    diagram_id: &str,
    team_id: Option<&str>,
    (status, code): (StatusCode, &str),
    case: &str,
) -> Answer {
    let server = &team_server.server;
    let contents_before = server.database.contents().await;
    let outlook = server
        .send(
            Method::GET,
            &outlook_path(diagram_id, team_id),
            None,
            Some(session_token),
        )
        .await;
    let moved = server
        .send(
            Method::PUT,
            &place_path(diagram_id),
            Some(&place_body(team_id)),
            Some(session_token),
        )
        .await;
    assert_error(&moved, status, code, case);
    assert!(
        outlook == moved,
        "{case}: the outlook is refused differently"
    );
    assert!(
        server.database.contents().await == contents_before,
        "{case} changed a table"
    );
    moved
}

// AC: DM-06.4
#[tokio::test]
async fn dm_06_4_a_personal_diagram_needs_its_owner_and_a_team_the_owner_is_in() {
    let team_server = TeamServer::start("move-personal").await;
    let server = &team_server.server;
    let members_team_id = create_team(&team_server, "Lab", &server.member_token).await;
    let shop = Some(team_server.team_id.as_str());
    let not_found = (StatusCode::NOT_FOUND, "not_found");
    let forbidden = (StatusCode::FORBIDDEN, "forbidden");

    for team_id in [Some(members_team_id.as_str()), shop, None] {
        let token = &server.member_token;
        let case = "somebody without a level";
        let refused =
            assert_move_refused(&team_server, token, LIBRARY_ID, team_id, not_found, case).await;
        let missing = assert_move_refused(
            &team_server,
            token,
            MISSING_DIAGRAM_ID,
            team_id,
            not_found,
            "a missing diagram",
        )
        .await;
        assert!(refused == missing, "{case} learns of the diagram");
    }
    for level in ["view", "comment"] {
        team_server
            .change("DELETE FROM diagram_user_grants", &[])
            .await;
        team_server.grant_to_member(LIBRARY_ID, level).await;
        for team_id in [Some(members_team_id.as_str()), Some(MISSING_TEAM_ID), None] {
            let token = &server.member_token;
            assert_move_refused(&team_server, token, LIBRARY_ID, team_id, forbidden, level).await;
        }
    }

    let mut refusals = Vec::new();
    for team_id in [members_team_id.as_str(), MISSING_TEAM_ID] {
        refusals.push(
            assert_move_refused(
                &team_server,
                &server.owner_token,
                LIBRARY_ID,
                Some(team_id),
                not_found,
                "a team the owner is not in",
            )
            .await,
        );
    }
    assert!(
        refusals[0] == refusals[1],
        "the owner learns of another team"
    );

    assert_eq!(
        owner_moves(&team_server, shop).await.status,
        StatusCode::NO_CONTENT
    );
    let expected_place = [team_server.team_id.as_str(), "", ""];
    assert!(stored_places(&team_server, LIBRARY_ID).await == [expected_place]);
}

// AC: DM-06.4
#[tokio::test]
async fn dm_06_4_a_teams_diagram_needs_an_owner_or_admin_of_the_team() {
    let team_server = TeamServer::start("move-from-team").await;
    let server = &team_server.server;
    let lab_id = create_team(&team_server, "Lab", &server.member_token).await;
    for role in ["member", "admin", "owner"] {
        for team_id in [Some(lab_id.as_str()), None] {
            team_server
                .change("DELETE FROM diagram_user_grants", &[])
                .await;
            team_server
                .change("DELETE FROM diagram_group_grants", &[])
                .await;
            team_server.move_library_into_team().await;
            team_server.set_role(MEMBER_USER_ID, role).await;
            team_server.grant_to_member(LIBRARY_ID, "admin").await;
            if role == "member" {
                let forbidden = (StatusCode::FORBIDDEN, "forbidden");
                let token = &server.member_token;
                for team_id in [team_id, Some(MISSING_TEAM_ID)] {
                    assert_move_refused(&team_server, token, LIBRARY_ID, team_id, forbidden, role)
                        .await;
                }
                continue;
            }
            let moved = member_moves(&team_server, team_id).await;
            assert_eq!(moved.status, StatusCode::NO_CONTENT, "{role}");
            let expected_place = match team_id {
                Some(team_id) => [team_id, "", ""],
                None => ["", MEMBER_USER_ID, ""],
            };
            assert!(
                stored_places(&team_server, LIBRARY_ID).await == [expected_place],
                "{role}"
            );
        }
    }
}

// AC: DM-06.4
#[tokio::test]
async fn dm_06_4_a_move_to_the_same_place_or_without_a_place_changes_nothing() {
    let team_server = TeamServer::start("move-nowhere").await;
    let database = &team_server.server.database;
    for place in ["personal", "team"] {
        let team_id = if place == "team" {
            team_server.move_library_into_team().await;
            team_server.grant_to_member(LIBRARY_ID, "view").await;
            Some(team_server.team_id.as_str())
        } else {
            None
        };
        let contents_before = database.contents().await;
        assert_eq!(
            owner_moves(&team_server, team_id).await.status,
            StatusCode::NO_CONTENT,
            "{place}"
        );
        let outlook = team_server
            .owner_sends(Method::GET, &outlook_path(LIBRARY_ID, team_id), None)
            .await;
        assert_eq!(
            outlook.json(),
            json!({ "losing_access_count": 0, "is_public": false, "thread_count": 0,
                "canvas_thread_count": 0, "proposal_count": 0 }),
            "{place}"
        );
        for body in ["{}", "[", r#"{ "team_id": 7 }"#] {
            let refused = team_server
                .owner_sends(Method::PUT, &place_path(LIBRARY_ID), Some(body))
                .await;
            assert_error(&refused, StatusCode::BAD_REQUEST, "invalid_json", place);
        }
        assert!(
            database.contents().await == contents_before,
            "{place}: something changed"
        );
    }
}

/// Gives the library, which is in the team, a row in every table that names a diagram, and a folder.
async fn fill_library(team_server: &TeamServer) {
    let server = &team_server.server;
    team_server.move_library_into_team().await;
    server.tag_version("First", "", 1).await;
    server.make_public().await;
    let uploaded = server.upload_share_image(1, fake_png(64, 1)).await;
    assert_eq!(uploaded.status, StatusCode::NO_CONTENT);
    let starred = team_server
        .owner_sends(Method::PUT, &format!("{}/favorite", diagram_path()), None)
        .await;
    assert_eq!(starred.status, StatusCode::NO_CONTENT);
    let database = &server.database;
    for sql in [
        "INSERT INTO diagram_thumbnails (diagram_id, revision, image, updated_at) \
         SELECT diagram_id, 1, image, '2026-12-13T09:30:00Z' FROM diagram_share_images",
        "INSERT INTO diagram_batches \
         (diagram_id, revision, batch_id, batch, written_fields, created_at) \
         SELECT id, 1, 'batch', '{}', '[]', '2026-12-13T09:30:00Z' FROM diagrams",
        "INSERT INTO embed_tokens (token_hash, diagram_id, session_id, expires_at) \
         SELECT 'embed', diagrams.id, sessions.token_hash, sessions.expires_at \
         FROM diagrams CROSS JOIN sessions \
         JOIN users ON users.id = sessions.user_id WHERE users.role = 'admin'",
        "INSERT INTO diagram_group_grants (diagram_id, group_id, level) \
         SELECT diagrams.id, user_groups.id, 'view' FROM diagrams \
         JOIN user_groups ON user_groups.team_id = diagrams.team_id",
        "INSERT INTO folders (id, team_id, name) \
         SELECT 'drafts', team_id, 'Drafts' FROM diagrams",
        "UPDATE diagrams SET folder_id = 'drafts'",
        "INSERT INTO diagram_discussion_reads (diagram_id, user_id, read_before) \
         SELECT diagrams.id, users.id, 0 FROM diagrams CROSS JOIN users \
         WHERE users.role = 'admin'",
        "INSERT INTO api_tokens (id, token_hash, last_characters, name, user_id, scope, created_at, \
         expires_at) SELECT 'token', 'hash', 'last', 'Script', id, 'read_write', \
         '2026-12-13T09:30:00Z', '2027-12-13T09:30:00Z' FROM users WHERE role = 'admin'",
        "INSERT INTO api_idempotency_keys (token_id, key, body_hash, diagram_id, created_at) \
         SELECT 'token', 'key', 'hash', id, '2026-12-13T09:30:00Z' FROM diagrams",
        "INSERT INTO proposals (id, diagram_id, title, patch, first_changes, added_count, \
         changed_count, removed_count, layout_count, sent_by, sent_through, created_at, \
         expires_at, state) \
         SELECT 'proposal', diagrams.id, 'Add tags', '[]', '{}', 1, 0, 0, 0, users.id, 'api', \
         '2026-12-13T09:30:00Z', '2027-01-12T09:30:00Z', 'open' \
         FROM diagrams CROSS JOIN users WHERE users.role = 'admin'",
    ] {
        database.execute(sql, &[]).await;
    }
    insert_thread(database, &numbered_id(0xd0), LIBRARY_ID, MEMBER_USER_ID).await;
    InvitedTo::Diagram
        .owner_invites(team_server, "new@example.com", "view")
        .await;
    team_server
        .add_guest(GUEST_USER_ID, "guest@example.com", "comment")
        .await;
}

/// Everything in the row of the library but its place.
async fn stored_library(team_server: &TeamServer) -> Vec<Vec<String>> {
    team_server
        .server
        .database
        .text_rows(
            "SELECT id, CAST(revision AS TEXT), name, description, dialect, \
             CAST(table_count AS TEXT), CAST(discussion_count AS TEXT), created_at, updated_at, visibility, share_id, \
             COALESCE(creator_user_id, '') FROM diagrams WHERE id = ?",
            &[LIBRARY_ID],
        )
        .await
}

// AC: DM-06.5
#[tokio::test]
async fn dm_06_5_every_table_that_names_a_diagram_stays_with_a_move_or_goes() {
    let team_server = TeamServer::start("move-tables").await;
    let database = &team_server.server.database;
    let referring_tables_sql = match database.kind() {
        TestDatabaseKind::Sqlite => {
            "SELECT DISTINCT tables.name FROM sqlite_master AS tables \
             JOIN pragma_foreign_key_list(tables.name) AS foreign_keys \
             WHERE tables.type = 'table' AND foreign_keys.\"table\" = 'diagrams'"
        }
        TestDatabaseKind::Postgres => {
            "SELECT DISTINCT CAST(CAST(conrelid AS regclass) AS TEXT) FROM pg_constraint \
             WHERE contype = 'f' AND confrelid = CAST('diagrams' AS regclass)"
        }
    };
    let mut referring_tables: Vec<String> = database
        .text_rows(referring_tables_sql, &[])
        .await
        .into_iter()
        .map(|mut row| row.remove(0))
        .collect();
    referring_tables.sort();
    let mut known_tables = [STAYING_TABLES.as_slice(), LOST_TABLES.as_slice()].concat();
    known_tables.sort_unstable();
    assert_eq!(
        referring_tables, known_tables,
        "say in diagram_move_sql.rs and here whether a move keeps the rows of a new table"
    );
}

// AC: DM-06.5
#[tokio::test]
async fn dm_06_5_a_moved_diagram_keeps_what_it_is_and_loses_who_had_access() {
    for target in ["another team", "personal"] {
        let team_server = TeamServer::start("move-whole").await;
        let server = &team_server.server;
        let database = &server.database;
        let lab_id = create_team(&team_server, "Lab", &server.owner_token).await;
        fill_library(&team_server).await;
        clear_audit_events(database).await;
        let library_before = stored_library(&team_server).await;
        let contents_before = database.contents().await;
        for table_name in STAYING_TABLES.iter().chain(&LOST_TABLES) {
            assert!(
                !contents_before[*table_name].is_empty(),
                "nothing in {table_name}"
            );
        }

        let target_team_id = (target == "another team").then_some(lab_id.as_str());
        let moved = owner_moves(&team_server, target_team_id).await;
        assert_eq!(moved.status, StatusCode::NO_CONTENT, "{target}");

        let contents_after = database.contents().await;
        for table_name in STAYING_TABLES {
            assert!(
                contents_after[table_name] == contents_before[table_name],
                "{target}: {table_name} changed"
            );
        }
        assert!(
            stored_library(&team_server).await == library_before,
            "{target}"
        );
        for table_name in ["embed_tokens", "invitations"] {
            assert!(
                contents_after[table_name].is_empty(),
                "{target}: {table_name} has rows"
            );
        }
        let owner_user_id = team_server.owner_user_id.as_str();
        let mut expected_events = vec![event_by(
            owner_user_id,
            AuditKind::DiagramMoved,
            &team_server.team_id,
            LIBRARY_ID,
            json!({ "direction": "out_of" }),
        )];
        if target_team_id.is_some() {
            assert!(stored_places(&team_server, LIBRARY_ID).await == [[&lab_id, "", ""]]);
            assert!(user_grants(&team_server).await == [[owner_user_id, "admin"]]);
            assert!(group_grants(&team_server).await == [[&lab_id, "Everyone", "edit"]]);
            expected_events.push(event_by(
                owner_user_id,
                AuditKind::DiagramMoved,
                &lab_id,
                LIBRARY_ID,
                json!({ "direction": "into" }),
            ));
        } else {
            assert!(stored_places(&team_server, LIBRARY_ID).await == [["", owner_user_id, ""]]);
            assert!(user_grants(&team_server).await.is_empty());
            assert!(group_grants(&team_server).await.is_empty());
        }
        let events = stored_events(database).await;
        assert_eq!(events.len(), expected_events.len(), "{target}");
        assert!(
            expected_events.iter().all(|event| events.contains(event)),
            "{target}: the logs tell something else"
        );
    }
}

/// A server whose library is in the team, seen by the owner, the member, a colleague by a group, and a
/// guest.
async fn start_with_readers(test_name: &str) -> TeamServer {
    let team_server = TeamServer::start(test_name).await;
    team_server.move_library_into_team().await;
    team_server.set_role(MEMBER_USER_ID, "admin").await;
    team_server
        .add_person(COLLEAGUE_USER_ID, "mary@example.com", "member")
        .await;
    team_server
        .add_guest(GUEST_USER_ID, "guest@example.com", "view")
        .await;
    let group_id = team_server.create_group("Readers", None).await;
    team_server.join_group(&group_id, COLLEAGUE_USER_ID).await;
    let granted = team_server
        .owner_grants(&format!("groups/{group_id}"), "view")
        .await;
    assert_eq!(granted.status, StatusCode::OK);
    team_server
}

// AC: DM-06.5
#[tokio::test]
async fn dm_06_5_before_a_move_the_mover_reads_how_many_people_lose_access() {
    let team_server = start_with_readers("move-outlook").await;
    let server = &team_server.server;
    let lab_id = create_team(&team_server, "Lab", &server.owner_token).await;
    let lab = Some(lab_id.as_str());
    let outlook = async |team_id: Option<&str>| -> Value {
        let answer = team_server
            .owner_sends(Method::GET, &outlook_path(LIBRARY_ID, team_id), None)
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()
    };
    let expected = |losing_access_count: i64, is_public: bool| json!({ "losing_access_count": losing_access_count, "is_public": is_public, "thread_count": 0, "canvas_thread_count": 0, "proposal_count": 0 });

    // The member as an admin of the team, the colleague by the group, and the guest.
    assert_eq!(outlook(None).await, expected(3, false));
    assert_eq!(outlook(lab).await, expected(3, false));
    // A second way to the same diagram counts a person once.
    team_server
        .owner_grants(&format!("users/{COLLEAGUE_USER_ID}"), "edit")
        .await;
    assert_eq!(outlook(None).await, expected(3, false));

    // Everyone of the new team gets edit, so who is in it keeps access.
    join(&team_server, &lab_id, "member").await;
    assert_eq!(outlook(lab).await, expected(2, false));
    assert_eq!(outlook(None).await, expected(3, false));
    // Without a default level a member of the new team has none, an admin of it does.
    team_server
        .change(
            "UPDATE user_groups SET default_level = NULL WHERE team_id = ?",
            &[&lab_id],
        )
        .await;
    assert_eq!(outlook(lab).await, expected(3, false));
    for (role, losing_access_count) in [("admin", 2), ("member", 3)] {
        team_server
            .change(
                "UPDATE team_members SET role = ? WHERE team_id = ? AND user_id = ?",
                &[role, &lab_id, MEMBER_USER_ID],
            )
            .await;
        assert_eq!(
            outlook(lab).await,
            expected(losing_access_count, false),
            "{role}"
        );
    }
    team_server
        .change(
            "INSERT INTO user_groups (id, team_id, name, default_level, is_everyone) \
             VALUES ('testers', ?, 'Testers', 'view', FALSE)",
            &[&lab_id],
        )
        .await;
    team_server
        .change(
            "INSERT INTO user_group_members (group_id, user_id) VALUES ('testers', ?)",
            &[MEMBER_USER_ID],
        )
        .await;
    assert_eq!(outlook(lab).await, expected(2, false));

    server.make_public().await;
    assert_eq!(outlook(lab).await, expected(2, true));
    let contents_before = server.database.contents().await;
    outlook(None).await;
    assert!(server.database.contents().await == contents_before);

    // It is what the move then does.
    assert_eq!(
        owner_moves(&team_server, lab).await.status,
        StatusCode::NO_CONTENT
    );
    assert_eq!(team_server.member_level().await.as_deref(), Some("view"));
}

// AC: TM-05.4
#[tokio::test]
async fn tm_05_4_a_moved_diagram_gets_the_default_levels_of_that_moment() {
    let team_server = TeamServer::start("move-defaults").await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let shop_id = team_server.team_id.clone();
    let reviewers_id = team_server.create_group("Reviewers", Some("comment")).await;
    team_server.create_group("Watchers", None).await;
    let set_everyone = async |level: Option<&str>| {
        let everyone_id = team_server.everyone_group_id().await;
        let answer = team_server
            .owner_sends(
                Method::PATCH,
                &team_server.team_path(&format!("/groups/{everyone_id}")),
                Some(&json!({ "default_level": level }).to_string()),
            )
            .await;
        assert_eq!(answer.status, StatusCode::OK);
    };

    set_everyone(Some("view")).await;
    let moved = owner_moves(&team_server, Some(&shop_id)).await;
    assert_eq!(moved.status, StatusCode::NO_CONTENT);
    let first_grants = [
        [shop_id.as_str(), "Everyone", "view"],
        [shop_id.as_str(), "Reviewers", "comment"],
    ];
    assert!(group_grants(&team_server).await == first_grants);
    assert_eq!(team_server.member_level().await.as_deref(), Some("view"));

    // A default that changes later changes nothing about the diagram that is there.
    set_everyone(None).await;
    let changed = team_server
        .owner_sends(
            Method::PATCH,
            &team_server.team_path(&format!("/groups/{reviewers_id}")),
            Some(&json!({ "default_level": "admin" }).to_string()),
        )
        .await;
    assert_eq!(changed.status, StatusCode::OK);
    assert!(group_grants(&team_server).await == first_grants);

    // One that comes in afterwards has the new ones.
    for team_id in [None, Some(shop_id.as_str())] {
        let moved = owner_moves(&team_server, team_id).await;
        assert_eq!(moved.status, StatusCode::NO_CONTENT);
    }
    assert!(group_grants(&team_server).await == [[shop_id.as_str(), "Reviewers", "admin"]]);
    assert_eq!(team_server.member_level().await, None);
}

/// Adds a trigger that refuses every new direct grant, which a move into a team stores after it has
/// deleted the old access and changed the place.
async fn refuse_new_grants(database: &TestDatabase) {
    let statements: &[&'static str] = match database.kind() {
        TestDatabaseKind::Sqlite => &[
            "CREATE TRIGGER refuse_new_grant BEFORE INSERT ON diagram_user_grants \
             BEGIN SELECT RAISE(ABORT, 'refused by the test'); END",
        ],
        TestDatabaseKind::Postgres => &[
            "CREATE FUNCTION refuse_new_grant() RETURNS trigger LANGUAGE plpgsql AS \
             $$ BEGIN RAISE EXCEPTION 'refused by the test'; END $$",
            "CREATE TRIGGER refuse_new_grant BEFORE INSERT ON diagram_user_grants \
             FOR EACH ROW EXECUTE FUNCTION refuse_new_grant()",
        ],
    };
    for statement in statements {
        database.execute(statement, &[]).await;
    }
}

// AC: DM-06.6
#[tokio::test]
async fn dm_06_6_a_move_that_fails_halfway_leaves_everything_as_it_was() {
    for failing_part in ["the mover's grant", "the event"] {
        let team_server = TeamServer::start("move-fails").await;
        let server = &team_server.server;
        let lab_id = create_team(&team_server, "Lab", &server.owner_token).await;
        fill_library(&team_server).await;
        let target_team_id = if failing_part == "the event" {
            hide_audit_events(&server.database).await;
            None
        } else {
            refuse_new_grants(&server.database).await;
            Some(lab_id.as_str())
        };
        let contents_before = server.database.contents().await;
        let failed = owner_moves(&team_server, target_team_id).await;
        assert_eq!(
            failed.status,
            StatusCode::INTERNAL_SERVER_ERROR,
            "{failing_part}"
        );
        assert!(
            server.database.contents().await == contents_before,
            "{failing_part}: the move is half done"
        );
    }
}

/// Runs the move and something else while another transaction holds the library, so both have started
/// before the move can go on. The one that is first starts a moment earlier.
async fn at_the_same_moment<Moved, Other>(
    team_server: &TeamServer,
    is_move_first: bool,
    moving: impl Future<Output = Moved>,
    other: impl Future<Output = Other>,
) -> (Moved, Other) {
    let holding = team_server
        .server
        .database
        .execute_uncommitted(
            "UPDATE diagrams SET name = name WHERE id = ?",
            &[LIBRARY_ID],
        )
        .await;
    let head_start = Duration::from_millis(100);
    let (moving_delay, other_delay) = if is_move_first {
        (Duration::ZERO, head_start)
    } else {
        (head_start, Duration::ZERO)
    };
    let moving = async {
        tokio::time::sleep(moving_delay).await;
        moving.await
    };
    let other = async {
        tokio::time::sleep(other_delay).await;
        other.await
    };
    let let_go_later = async {
        tokio::time::sleep(Duration::from_millis(400)).await;
        holding.commit().await;
    };
    let (moved, other_answer, ()) = tokio::join!(moving, other, let_go_later);
    (moved, other_answer)
}

/// The library in the team, whose admin the member is, and a second team of the owner alone.
async fn start_between_teams(test_name: &str) -> (TeamServer, String) {
    let team_server = TeamServer::start(test_name).await;
    let lab_id = create_team(&team_server, "Lab", &team_server.server.owner_token).await;
    team_server.move_library_into_team().await;
    team_server.set_role(MEMBER_USER_ID, "admin").await;
    team_server
        .add_person(COLLEAGUE_USER_ID, "mary@example.com", "member")
        .await;
    (team_server, lab_id)
}

/// The library is in the second team with what a new diagram there has, and nothing of the first.
async fn assert_only_in_lab(team_server: &TeamServer, lab_id: &str, case: &str) {
    assert!(
        stored_places(team_server, LIBRARY_ID).await == [[lab_id, "", ""]],
        "{case}: the place"
    );
    assert!(
        user_grants(team_server).await == [[team_server.owner_user_id.as_str(), "admin"]],
        "{case}: the direct grants"
    );
    assert!(
        group_grants(team_server).await == [[lab_id, "Everyone", "edit"]],
        "{case}: the groups' grants"
    );
    assert_eq!(team_server.member_level().await, None, "{case}");
}

// AC: DS-06.7
#[tokio::test]
async fn ds_06_7_before_a_move_the_mover_reads_how_many_discussions_go_along() {
    let team_server = TeamServer::start("move-thread-count").await;
    let server = &team_server.server;
    let shop = Some(team_server.team_id.as_str());
    let thread_count = async |team_id: Option<&str>| -> Value {
        let answer = team_server
            .owner_sends(Method::GET, &outlook_path(LIBRARY_ID, team_id), None)
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()["thread_count"].clone()
    };
    assert_eq!(thread_count(shop).await, json!(0));

    let owner_user_id = team_server.owner_user_id.as_str();
    for number in 0xd0..0xd4 {
        insert_thread(
            &server.database,
            &numbered_id(number),
            LIBRARY_ID,
            owner_user_id,
        )
        .await;
    }
    // A resolved one goes along too, and the counter of events is no number of discussions.
    team_server
        .change(
            "UPDATE discussion_threads SET resolved_at = '2026-12-14T09:30:00Z' WHERE id = ?",
            &[&numbered_id(0xd0)],
        )
        .await;
    team_server
        .change("UPDATE diagrams SET discussion_count = 9", &[])
        .await;
    assert_eq!(thread_count(shop).await, json!(4));
    assert_eq!(thread_count(None).await, json!(4), "the place it is in");

    // Only the diagram's own are counted.
    let other_id = numbered_id(0xe0);
    team_server
        .change(
            "INSERT INTO diagrams (id, name, description, dialect, table_count, revision, \
             created_at, updated_at, owner_user_id) \
             SELECT ?, name, description, dialect, table_count, revision, created_at, updated_at, \
             owner_user_id FROM diagrams WHERE id = ?",
            &[&other_id, LIBRARY_ID],
        )
        .await;
    insert_thread(
        &server.database,
        &numbered_id(0xe1),
        &other_id,
        owner_user_id,
    )
    .await;
    assert_eq!(thread_count(shop).await, json!(4));
}

// AC: PR-01.5
#[tokio::test]
async fn pr_01_5_a_moved_diagram_takes_its_proposals_and_the_mover_reads_how_many() {
    let (team_server, lab_id) = start_between_teams("move-proposals").await;
    let server = &team_server.server;
    let lab = Some(lab_id.as_str());
    let proposal_count = async || -> Value {
        let answer = team_server
            .owner_sends(Method::GET, &outlook_path(LIBRARY_ID, lab), None)
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()["proposal_count"].clone()
    };
    assert_eq!(proposal_count().await, json!(0));
    for number in 1..=3 {
        add_proposal_sent_by(server, &numbered_id(number), MEMBER_USER_ID).await;
    }
    // A closed one goes along too, and one of another diagram does not.
    declined(server, &server.owner_token, &numbered_id(1), "Not now.").await;
    let other_id = numbered_id(0xe0);
    team_server
        .change(
            "INSERT INTO diagrams (id, name, description, dialect, table_count, revision, \
             created_at, updated_at, team_id) \
             SELECT ?, name, description, dialect, table_count, revision, created_at, updated_at, \
             team_id FROM diagrams WHERE id = ?",
            &[&other_id, LIBRARY_ID],
        )
        .await;
    add_proposal_sent_by(server, &numbered_id(4), MEMBER_USER_ID).await;
    team_server
        .change(
            "UPDATE proposals SET diagram_id = ? WHERE id = ?",
            &[&other_id, &numbered_id(4)],
        )
        .await;
    assert_eq!(proposal_count().await, json!(3));

    let lists = ["", "?state=closed"].map(library_proposals_path);
    let mut pages_before = Vec::new();
    for path in &lists {
        let page = team_server.member_sends(Method::GET, path, None).await;
        assert_eq!(page.status, StatusCode::OK);
        pages_before.push(page.json());
    }
    let moved = owner_moves(&team_server, lab).await;
    assert_eq!(moved.status, StatusCode::NO_CONTENT);
    for (path, before) in lists.iter().zip(&pages_before) {
        let page = team_server.owner_sends(Method::GET, path, None).await;
        assert!(page.json() == *before, "the proposals are the same");
        let lost = team_server.member_sends(Method::GET, path, None).await;
        assert_eq!(lost.status, StatusCode::NOT_FOUND, "who lost access");
    }
}

// AC: DS-06.7
#[tokio::test]
async fn ds_06_7_a_moved_diagram_takes_its_discussions_and_who_lost_it_finds_none() {
    let (team_server, lab_id) = start_between_teams("move-discussions").await;
    let thread_id = numbered_id(0xd0);
    let database = &team_server.server.database;
    insert_thread(database, &thread_id, LIBRARY_ID, MEMBER_USER_ID).await;
    let list_path = discussions_path(LIBRARY_ID);
    let thread_path = format!("{list_path}/{thread_id}");
    // The thread's one message has its id.
    let message_path = format!("{thread_path}/messages/{thread_id}");
    let thread_before = team_server
        .member_sends(Method::GET, &thread_path, None)
        .await;
    assert_eq!(thread_before.status, StatusCode::OK);

    let moved = owner_moves(&team_server, Some(&lab_id)).await;
    assert_eq!(moved.status, StatusCode::NO_CONTENT);

    let contents_before = database.contents().await;
    let new_text = json!({ "text": "Mine" }).to_string();
    for (method, path, body) in [
        (Method::GET, &list_path, None),
        (Method::GET, &thread_path, None),
        (Method::PUT, &message_path, Some(new_text.as_str())),
        (Method::DELETE, &message_path, None),
        (Method::DELETE, &thread_path, None),
    ] {
        let answer = team_server.member_sends(method.clone(), path, body).await;
        let missing_path = path.replace(LIBRARY_ID, MISSING_DIAGRAM_ID);
        let missing_answer = team_server
            .member_sends(method.clone(), &missing_path, body)
            .await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{method}");
        assert!(answer == missing_answer, "{method}: as an unknown diagram");
    }
    assert!(database.contents().await == contents_before);
    let thread_after = team_server
        .owner_sends(Method::GET, &thread_path, None)
        .await;
    assert!(thread_after == thread_before, "the thread is the same");
}

// AC: DM-06.6
#[tokio::test]
async fn dm_06_6_a_request_at_the_moment_of_a_move_is_done_before_it_or_refused() {
    let save_path = format!("{}?base_revision=1", diagram_path());
    let folder_path = format!("{}/folder", diagram_path());
    let access_path = grant_path(&format!("users/{COLLEAGUE_USER_ID}"));
    for (request, path, body) in [
        ("a save", &save_path, LIBRARY_DOCUMENT.to_owned()),
        ("a grant", &access_path, level_body("edit")),
        (
            "a folder",
            &folder_path,
            json!({ "folder_id": "drafts" }).to_string(),
        ),
    ] {
        for is_move_first in [true, false] {
            let case = format!("{request}, move first: {is_move_first}");
            let (team_server, lab_id) = start_between_teams("move-race").await;
            team_server
                .change(
                    "INSERT INTO folders (id, team_id, name) VALUES ('drafts', ?, 'Drafts')",
                    &[&team_server.team_id],
                )
                .await;
            let (moved, answer) = at_the_same_moment(
                &team_server,
                is_move_first,
                owner_moves(&team_server, Some(&lab_id)),
                team_server.member_sends(Method::PUT, path, Some(&body)),
            )
            .await;
            assert_eq!(moved.status, StatusCode::NO_CONTENT, "{case}");
            assert!(
                answer.status.is_success() || answer.status == StatusCode::NOT_FOUND,
                "{case}: {}",
                answer.status
            );
            assert_only_in_lab(&team_server, &lab_id, &case).await;
            let is_saved = request == "a save" && answer.status.is_success();
            let expected_revision = if is_saved { 2 } else { 1 };
            let stored_revision = team_server
                .server
                .database
                .count("SELECT revision FROM diagrams WHERE id = ?", &[LIBRARY_ID])
                .await;
            assert_eq!(stored_revision, expected_revision, "{case}");
        }
    }
}

/// The first batch of live editing on the library.
fn first_batch() -> NewBatch {
    let read = read_document(LIBRARY_DOCUMENT.as_bytes()).expect("the library is readable");
    let mut live_document = LiveDocument::new(read.diagram, 1);
    let operations = json!([{ "op": "diagram.update", "set": { "name": "Archive" } }]);
    let run = live_document
        .run(
            LiveBatch {
                operations: &operations,
                created_ids: &[],
                updated_at: "2026-12-27T10:00:00.000Z",
                code_changes: None,
            },
            &mut || "made".to_owned(),
        )
        .expect("the batch runs");
    NewBatch {
        diagram_id: LIBRARY_ID.to_owned(),
        revision: 2,
        batch_id: "first".to_owned(),
        content: BatchContent {
            operations: Some(
                RawValue::from_string(operations.to_string()).expect("the list is JSON"),
            ),
            schema_change: None,
            code_changes: None,
            is_code_written_again: false,
            first_text: None,
            created_ids: run.created_ids,
            updated_at: run.updated_at,
            connection_id: None,
            replaced: Vec::new(),
        },
        written: run.written,
        list_fields: list_fields_of(live_document.diagram()).expect("the list fields"),
        removed_objects: Vec::new(),
        created_at: fixed_now(),
        applied_proposal: None,
    }
}

// AC: DM-06.6
#[tokio::test]
async fn dm_06_6_a_live_batch_at_the_moment_of_a_move_is_stored_before_it_or_refused() {
    for is_move_first in [true, false] {
        let case = format!("move first: {is_move_first}");
        let (team_server, lab_id) = start_between_teams("move-batch").await;
        let batches = team_server.server.state().batches;
        let level_check = LevelCheck::new(MEMBER_USER_ID, AccessLevel::Edit);
        let (moved, appended) = at_the_same_moment(
            &team_server,
            is_move_first,
            owner_moves(&team_server, Some(&lab_id)),
            batches.append_batch(level_check, first_batch()),
        )
        .await;
        assert_eq!(moved.status, StatusCode::NO_CONTENT, "{case}");
        let expected_batch_count = match appended {
            Ok(AppendOutcome::Stored { .. }) => 1,
            Err(AppError::NotFound { .. }) => 0,
            _ => panic!("{case}: the batch is neither stored nor refused"),
        };
        let batch_count = team_server
            .server
            .database
            .count("SELECT COUNT(*) FROM diagram_batches", &[])
            .await;
        assert_eq!(batch_count, expected_batch_count, "{case}");
        assert_only_in_lab(&team_server, &lab_id, &case).await;
    }
}

// AC: DM-06.6
#[tokio::test]
async fn dm_06_6_an_invitation_accepted_at_the_moment_of_a_move_gives_nothing_afterwards() {
    for is_move_first in [true, false] {
        let case = format!("move first: {is_move_first}");
        let (team_server, lab_id) = start_between_teams("move-accept").await;
        team_server
            .change(
                "DELETE FROM team_members WHERE user_id = ?",
                &[MEMBER_USER_ID],
            )
            .await;
        let token = InvitedTo::Diagram
            .owner_invites(&team_server, MEMBER_EMAIL, "view")
            .await;
        let (moved, accepted) = at_the_same_moment(
            &team_server,
            is_move_first,
            owner_moves(&team_server, Some(&lab_id)),
            member_accepts(&team_server, &token),
        )
        .await;
        assert_eq!(moved.status, StatusCode::NO_CONTENT, "{case}");
        assert!(
            [StatusCode::OK, StatusCode::NOT_FOUND].contains(&accepted.status),
            "{case}: {}",
            accepted.status
        );
        assert_eq!(invitation_count(&team_server).await, 0, "{case}");
        assert_only_in_lab(&team_server, &lab_id, &case).await;
    }
}

// AC: DM-06.6
#[tokio::test]
async fn dm_06_6_a_mover_removed_from_the_target_team_at_that_moment_keeps_no_grant() {
    for is_move_first in [true, false] {
        let case = format!("move first: {is_move_first}");
        let (team_server, lab_id) = start_between_teams("move-removal").await;
        join(&team_server, &lab_id, "member").await;
        let removal_path = format!("/api/teams/{lab_id}/members/{MEMBER_USER_ID}");
        let (moved, removed) = at_the_same_moment(
            &team_server,
            is_move_first,
            member_moves(&team_server, Some(&lab_id)),
            team_server.owner_sends(Method::DELETE, &removal_path, None),
        )
        .await;
        assert_eq!(removed.status, StatusCode::NO_CONTENT, "{case}");
        let expected_team_id = match moved.status {
            StatusCode::NO_CONTENT => &lab_id,
            StatusCode::NOT_FOUND => &team_server.team_id,
            status => panic!("{case}: the move answered {status}"),
        };
        let expected_place = [expected_team_id.as_str(), "", ""];
        assert!(
            stored_places(&team_server, LIBRARY_ID).await == [expected_place],
            "{case}: the place"
        );
        assert!(user_grants(&team_server).await.is_empty(), "{case}");
    }
}

// AC: DM-06.6
#[tokio::test]
async fn dm_06_6_a_team_deleted_at_the_moment_of_a_move_takes_only_what_is_in_it() {
    for deleted_team in ["the team it leaves", "the team it enters"] {
        for is_move_first in [true, false] {
            let case = format!("{deleted_team}, move first: {is_move_first}");
            let (team_server, lab_id) = start_between_teams("move-deletion").await;
            join(&team_server, &lab_id, "member").await;
            let (deleted_team_id, team_name) = if deleted_team == "the team it leaves" {
                (&team_server.team_id, "Shop")
            } else {
                (&lab_id, "Lab")
            };
            let deletion_path = format!("/api/teams/{deleted_team_id}");
            let confirmation = json!({ "confirmation": team_name }).to_string();
            let (moved, deleted) = at_the_same_moment(
                &team_server,
                is_move_first,
                member_moves(&team_server, Some(&lab_id)),
                team_server.owner_sends(Method::DELETE, &deletion_path, Some(&confirmation)),
            )
            .await;
            assert_eq!(deleted.status, StatusCode::NO_CONTENT, "{case}");
            let is_moved = match moved.status {
                StatusCode::NO_CONTENT => true,
                StatusCode::NOT_FOUND => false,
                status => panic!("{case}: the move answered {status}"),
            };
            let place_team_id = if is_moved {
                &lab_id
            } else {
                &team_server.team_id
            };
            let places = stored_places(&team_server, LIBRARY_ID).await;
            if place_team_id == deleted_team_id {
                assert!(places.is_empty(), "{case}: the diagram is left over");
            } else {
                assert!(
                    places == [[place_team_id.as_str(), "", ""]],
                    "{case}: the place"
                );
            }
        }
    }
}

// AC: DM-06.6
#[tokio::test]
async fn dm_06_6_two_moves_in_opposite_directions_do_not_stop_each_other() {
    let team_server = TeamServer::start("move-opposite").await;
    let server = &team_server.server;
    let lab_id = create_team(&team_server, "Lab", &server.owner_token).await;
    team_server.move_library_into_team().await;
    let other_diagram_id = "0193b8a0-0000-7000-8000-000000000801";
    let created = team_server
        .owner_sends(
            Method::POST,
            &format!("/api/diagrams?team_id={lab_id}"),
            Some(&LIBRARY_DOCUMENT.replacen(LIBRARY_ID, other_diagram_id, 1)),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    let mut team_ids = [team_server.team_id.as_str(), lab_id.as_str()];
    let paths = [LIBRARY_ID, other_diagram_id].map(place_path);
    for round in 0..5 {
        let bodies = [team_ids[1], team_ids[0]].map(|team_id| place_body(Some(team_id)));
        let (first, second) = tokio::join!(
            team_server.owner_sends(Method::PUT, &paths[0], Some(&bodies[0])),
            team_server.owner_sends(Method::PUT, &paths[1], Some(&bodies[1])),
        );
        assert_eq!(first.status, StatusCode::NO_CONTENT, "round {round}");
        assert_eq!(second.status, StatusCode::NO_CONTENT, "round {round}");
        team_ids.swap(0, 1);
        for (diagram_id, team_id) in [LIBRARY_ID, other_diagram_id].iter().zip(team_ids) {
            assert!(
                stored_places(&team_server, diagram_id).await == [[team_id, "", ""]],
                "round {round}"
            );
        }
    }
}
