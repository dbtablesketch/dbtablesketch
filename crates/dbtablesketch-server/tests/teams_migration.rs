//! The migration that adds teams (TM-03.8), over a database of the last release with two users and
//! everything that hangs on their diagrams (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set): every row is kept, both lists stay the same and each
//! user still gets 404 on the other's diagram.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::audit::event::AuditSource;
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::infrastructure::db::{DatabaseError, database_path, open_app_database};
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use sqlx::Connection;
use sqlx::sqlite::{SqliteConnectOptions, SqliteConnection};
use tower::ServiceExt;

use common::{
    CountingPasswordHasher, FixedClock, OldTestDatabase, TestDatabase, TestDatabaseKind, fixed_now,
    fresh_data_folder, old_test_database, sqlite_settings, test_database_kind, valid_password,
};

/// The newest migration of the last release before teams, `0011_snapshots.sql`.
const LAST_MIGRATION_BEFORE_TEAMS: i64 = 11;

/// The two users, by id and email.
const ADA: (&str, &str) = ("ada", "ada@example.com");
const GRACE: (&str, &str) = ("grace", "grace@example.com");

/// The diagram list as the last release reads it: one user's diagrams, newest first.
const OLD_LIST_SQL: &str =
    "SELECT id FROM diagrams WHERE owner_user_id = ? ORDER BY updated_at DESC";

/// How the last release looks for one diagram of a user; no row is its 404.
const OLD_FIND_SQL: &str = "SELECT id FROM diagrams WHERE id = ? AND owner_user_id = ?";

/// Every stored column of each table that a rebuilt `diagrams` could take rows from, as text.
const KEPT_ROWS_SQL: [(&str, &str); 7] = [
    (
        "users",
        "SELECT id, email, name, role FROM users ORDER BY id",
    ),
    (
        "sessions",
        "SELECT token_hash, user_id FROM sessions ORDER BY token_hash",
    ),
    (
        "diagrams",
        "SELECT id, owner_user_id, CAST(revision AS TEXT), name, description, dialect, \
         CAST(table_count AS TEXT), created_at, updated_at, COALESCE(share_id, 'none'), visibility \
         FROM diagrams ORDER BY id",
    ),
    (
        "diagram_versions",
        "SELECT id, diagram_id, COALESCE(author_user_id, 'none'), name, note, \
         CAST(revision AS TEXT), document, created_at FROM diagram_versions ORDER BY id",
    ),
    (
        "diagram_favorites",
        "SELECT diagram_id, user_id, created_at FROM diagram_favorites \
         ORDER BY diagram_id, user_id",
    ),
    (
        "diagram_thumbnails",
        "SELECT diagram_id, CAST(revision AS TEXT), CAST(length(image) AS TEXT), updated_at \
         FROM diagram_thumbnails ORDER BY diagram_id",
    ),
    (
        "diagram_share_images",
        "SELECT diagram_id, CAST(revision AS TEXT), CAST(length(image) AS TEXT), content_hash \
         FROM diagram_share_images ORDER BY diagram_id",
    ),
];

/// A database of the last release: Ada has two diagrams, one of them public, and Grace has one,
/// each with a version, a favorite and a thumbnail, and the public one with a share image.
async fn filled_old_database(test_name: &str) -> OldTestDatabase {
    let database = old_test_database(test_name, LAST_MIGRATION_BEFORE_TEAMS).await;
    let password_hash = CountingPasswordHasher::default()
        .hash(&valid_password())
        .expect("the fake hasher hashes");
    for (user_id, email) in [ADA, GRACE] {
        database
            .execute(
                "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
                 VALUES (?, 'Fixture User', ?, ?, 'member', '2026-12-01T09:30:00Z', \
                 '2026-12-01T09:30:00Z')",
                &[user_id, email, &password_hash],
            )
            .await;
        database
            .execute(
                "INSERT INTO sessions (token_hash, user_id, created_at, last_used_at, expires_at) \
                 VALUES (?, ?, '2026-12-01T09:30:00Z', '2026-12-01T09:30:00Z', \
                 '2027-12-01T09:30:00Z')",
                &[&format!("session-of-{user_id}"), user_id],
            )
            .await;
    }
    for (diagram_id, owner_user_id, updated_at) in [
        ("ada-shop", ADA.0, "2026-12-02T10:00:00Z"),
        ("ada-library", ADA.0, "2026-12-03T10:00:00Z"),
        ("grace-clinic", GRACE.0, "2026-12-04T10:00:00Z"),
    ] {
        database
            .execute(
                "INSERT INTO diagrams (id, owner_user_id, revision, document, name, description, \
                 dialect, table_count, created_at, updated_at) \
                 VALUES (?, ?, 3, '{\"name\" : \"Caf\u{e9}\"}', 'Caf\u{e9}', 'A diagram', \
                 'postgresql', 4, '2026-12-01T10:00:00Z', ?)",
                &[diagram_id, owner_user_id, updated_at],
            )
            .await;
        database
            .execute(
                "INSERT INTO diagram_versions (id, diagram_id, author_user_id, name, note, \
                 revision, document, created_at) \
                 VALUES (?, ?, ?, 'First', 'A note', 2, '{}', '2026-12-01T11:00:00Z')",
                &[
                    &format!("version-of-{diagram_id}"),
                    diagram_id,
                    owner_user_id,
                ],
            )
            .await;
        database
            .execute(
                "INSERT INTO diagram_favorites (diagram_id, user_id, created_at) \
                 VALUES (?, ?, '2026-12-01T12:00:00Z')",
                &[diagram_id, owner_user_id],
            )
            .await;
        let thumbnail_sql = match test_database_kind() {
            TestDatabaseKind::Sqlite => {
                "INSERT INTO diagram_thumbnails (diagram_id, revision, image, updated_at) \
                 VALUES (?, 3, x'00ff10', '2026-12-01T12:00:00Z')"
            }
            TestDatabaseKind::Postgres => {
                "INSERT INTO diagram_thumbnails (diagram_id, revision, image, updated_at) \
                 VALUES (?, 3, decode('00ff10', 'hex'), '2026-12-01T12:00:00Z')"
            }
        };
        database.execute(thumbnail_sql, &[diagram_id]).await;
    }
    database
        .execute(
            "UPDATE diagrams SET visibility = 'public', share_id = 'AAAAAAAAAAAAAAAAAAAAAA' \
             WHERE id = 'ada-shop'",
            &[],
        )
        .await;
    let share_image_sql = match test_database_kind() {
        TestDatabaseKind::Sqlite => {
            "INSERT INTO diagram_share_images (diagram_id, revision, image, content_hash) \
             VALUES ('ada-shop', 3, x'00ff1020', 'hash')"
        }
        TestDatabaseKind::Postgres => {
            "INSERT INTO diagram_share_images (diagram_id, revision, image, content_hash) \
             VALUES ('ada-shop', 3, decode('00ff1020', 'hex'), 'hash')"
        }
    };
    database.execute(share_image_sql, &[]).await;
    database
}

/// The server over an upgraded database, with the fake hasher the users' passwords were stored by.
fn state_over(database: &TestDatabase) -> AppState {
    AppState {
        clock: Arc::new(FixedClock::default()),
        password_hasher: Arc::new(CountingPasswordHasher::default()),
        ..database.state()
    }
}

/// Signs a user in; the `name=value` of their session cookie.
async fn sign_in(state: &AppState, email: &str) -> String {
    let body = json!({ "email": email, "password": valid_password() });
    let request = Request::builder()
        .method(Method::POST)
        .uri("/api/auth/sign-in")
        .header(CONTENT_TYPE, "application/json")
        .body(Body::from(body.to_string()))
        .expect("a valid request");
    let response = build_router(state.clone())
        .oneshot(request)
        .await
        .expect("the router always answers");
    assert_eq!(response.status(), StatusCode::OK);
    let cookie = response.headers()[SET_COOKIE]
        .to_str()
        .expect("a text cookie");
    cookie.split(';').next().expect("a cookie value").to_owned()
}

async fn get(state: &AppState, path: &str, cookie: &str) -> (StatusCode, Vec<u8>) {
    let request = Request::builder()
        .uri(path)
        .header(COOKIE, cookie)
        .body(Body::empty())
        .expect("a valid request");
    let response = build_router(state.clone())
        .oneshot(request)
        .await
        .expect("the router always answers");
    let status = response.status();
    let body = response
        .into_body()
        .collect()
        .await
        .expect("the body is read")
        .to_bytes()
        .to_vec();
    (status, body)
}

// AC: TM-03.8
#[tokio::test]
async fn tm_03_8_the_upgrade_to_teams_keeps_every_row() {
    let old_database = filled_old_database("teams-migration-rows").await;
    let mut rows_before = Vec::new();
    for (table, sql) in KEPT_ROWS_SQL {
        let rows = old_database.text_rows(sql, &[]).await;
        assert!(!rows.is_empty(), "{table} has rows before the upgrade");
        rows_before.push(rows);
    }
    let documents_before = old_database
        .text_rows("SELECT id, document FROM diagrams ORDER BY id", &[])
        .await;

    let database = old_database.upgrade().await;

    let documents = database
        .text_rows(
            "SELECT diagram_id, document FROM diagram_documents ORDER BY diagram_id",
            &[],
        )
        .await;
    assert_eq!(documents, documents_before);

    for ((table, sql), before) in KEPT_ROWS_SQL.into_iter().zip(rows_before) {
        let after = database.text_rows(sql, &[]).await;
        assert_eq!(after.len(), before.len(), "the number of rows of {table}");
        assert_eq!(after, before, "the rows of {table}");
    }
}

// AC: TM-03.8
#[tokio::test]
async fn tm_03_8_the_upgrade_to_teams_keeps_both_lists_and_both_refusals() {
    let old_database = filled_old_database("teams-migration-lists").await;
    let users = [
        (ADA, vec!["ada-library", "ada-shop"], "grace-clinic"),
        (GRACE, vec!["grace-clinic"], "ada-shop"),
    ];
    for ((user_id, _), own_diagram_ids, other_diagram_id) in &users {
        let old_list = old_database.text_rows(OLD_LIST_SQL, &[user_id]).await;
        assert_eq!(&old_list.concat(), own_diagram_ids);
        let refused = old_database
            .text_rows(OLD_FIND_SQL, &[other_diagram_id, user_id])
            .await;
        assert!(refused.is_empty());
    }

    let database = old_database.upgrade().await;

    let state = state_over(&database);
    for ((_, email), own_diagram_ids, other_diagram_id) in users {
        let cookie = sign_in(&state, email).await;
        let (status, body) = get(&state, "/api/diagrams", &cookie).await;
        assert_eq!(status, StatusCode::OK);
        let list: Vec<Value> = serde_json::from_slice(&body).expect("the list is an array");
        let listed_ids: Vec<&str> = list
            .iter()
            .map(|entry| entry["id"].as_str().expect("an id"))
            .collect();
        assert_eq!(listed_ids, own_diagram_ids);
        for entry in &list {
            assert_eq!(entry["is_favorite"], true);
            assert_eq!(entry["thumbnail_revision"], 3);
        }
        for diagram_id in own_diagram_ids {
            let path = format!("/api/diagrams/{diagram_id}");
            assert_eq!(get(&state, &path, &cookie).await.0, StatusCode::OK);
        }

        let other_path = format!("/api/diagrams/{other_diagram_id}");
        let refusal = get(&state, &other_path, &cookie).await;
        assert_eq!(refusal.0, StatusCode::NOT_FOUND);
        let unknown = get(&state, "/api/diagrams/no-such-diagram", &cookie).await;
        assert_eq!(refusal, unknown);
    }
}

// AC: TM-03.8
#[tokio::test]
async fn tm_03_8_the_upgrade_to_teams_makes_every_diagram_personal_without_grants() {
    let database = filled_old_database("teams-migration-personal")
        .await
        .upgrade()
        .await;

    let personal_diagrams = database
        .count(
            "SELECT COUNT(*) FROM diagrams WHERE owner_user_id IS NOT NULL \
             AND creator_user_id = owner_user_id AND team_id IS NULL AND folder_id IS NULL",
            &[],
        )
        .await;
    assert_eq!(personal_diagrams, 3);
    for count_sql in [
        "SELECT COUNT(*) FROM teams",
        "SELECT COUNT(*) FROM team_members",
        "SELECT COUNT(*) FROM diagram_user_grants",
        "SELECT COUNT(*) FROM diagram_group_grants",
        "SELECT COUNT(*) FROM invitations",
    ] {
        assert_eq!(database.count(count_sql, &[]).await, 0, "{count_sql}");
    }
}

#[tokio::test]
async fn an_upgraded_diagram_is_in_exactly_one_place_and_takes_its_rows_along() {
    let database = filled_old_database("teams-migration-places")
        .await
        .upgrade()
        .await;
    database
        .execute(
            "INSERT INTO teams (id, name) VALUES ('team', 'Fixture Team')",
            &[],
        )
        .await;

    assert!(
        database
            .refuses("UPDATE diagrams SET team_id = 'team' WHERE id = 'ada-shop'")
            .await,
        "a diagram with an owner and a team is refused"
    );
    assert!(
        database
            .refuses("UPDATE diagrams SET owner_user_id = NULL WHERE id = 'ada-shop'")
            .await,
        "a diagram without an owner or a team is refused"
    );
    assert!(
        database
            .refuses(
                "UPDATE diagrams SET visibility = 'public', \
                 share_id = 'AAAAAAAAAAAAAAAAAAAAAA' WHERE id = 'grace-clinic'"
            )
            .await,
        "a share id opens one diagram"
    );

    // A diagram moved to a team stays when its creator's account goes, and goes with the team.
    database
        .execute(
            "UPDATE diagrams SET team_id = 'team', owner_user_id = NULL WHERE id = 'ada-shop'",
            &[],
        )
        .await;
    let deleted = database
        .database
        .users
        .delete_account(ADA.0, AuditSource::by_user(ADA.0, fixed_now()))
        .await
        .expect("the account is deleted");
    assert!(deleted);
    let diagrams = database
        .text_rows(
            "SELECT id, COALESCE(creator_user_id, 'none') FROM diagrams ORDER BY id",
            &[],
        )
        .await;
    assert_eq!(diagrams, [["ada-shop", "none"], ["grace-clinic", GRACE.0]]);
    database
        .execute("DELETE FROM teams WHERE id = 'team'", &[])
        .await;
    for (table, sql) in KEPT_ROWS_SQL {
        let expected_rows = usize::from(table != "diagram_share_images");
        let rows = database.text_rows(sql, &[]).await;
        assert_eq!(rows.len(), expected_rows, "{table} holds only Grace's row");
    }
}

// AC: SV-07.3
#[tokio::test]
async fn sv_07_3_a_sqlite_file_with_a_broken_reference_is_refused() {
    let settings = sqlite_settings(fresh_data_folder("teams-migration-broken-reference"));
    let database_path = database_path(&settings);
    open_app_database(&settings)
        .await
        .expect("a new database opens")
        .close()
        .await;
    let options = SqliteConnectOptions::new()
        .filename(&database_path)
        .foreign_keys(false);
    let mut connection = SqliteConnection::connect_with(&options)
        .await
        .expect("the file opens");
    sqlx::query(
        "INSERT INTO diagram_favorites (diagram_id, user_id, created_at) \
         VALUES ('gone', 'gone', '2026-12-01T12:00:00Z')",
    )
    .execute(&mut connection)
    .await
    .expect("a favorite of no diagram is stored");
    connection.close().await.expect("the file closes");

    for _ in 0..2 {
        match open_app_database(&settings).await {
            Err(DatabaseError::BrokenReference { path, table }) => {
                assert_eq!(path, database_path);
                assert_eq!(table, "diagram_favorites");
            }
            Err(other) => panic!("not the broken reference error: {other}"),
            Ok(_) => panic!("a database with a broken reference opened"),
        }
    }
}
