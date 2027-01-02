//! The migration that adds single sign-on (TM-08) over a filled database of the version before it
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set): every row is kept, people
//! stay signed in and sign in with their password, and an account can now have none.

mod common;

use std::sync::Arc;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::state::AppState;
use serde_json::json;

use common::sharing_server::send_to;
use common::{
    CountingPasswordHasher, FixedClock, OldTestDatabase, old_test_database, valid_password,
};

/// The newest migration before single sign-on, `0019_discussions.sql`.
const LAST_MIGRATION_BEFORE_SINGLE_SIGN_ON: i64 = 19;

/// The two users, by id and email.
const ADA: (&str, &str) = ("ada", "ada@example.com");
const GRACE: (&str, &str) = ("grace", "grace@example.com");

/// Every stored column of `users` and of each filled table that hangs on it, as text.
const KEPT_ROWS_SQL: [(&str, &str); 11] = [
    (
        "users",
        "SELECT id, name, email, password_hash, role, created_at, updated_at, \
         COALESCE(suspended_at, 'none'), COALESCE(last_sign_in_at, 'none'), \
         COALESCE(email_confirmed_at, 'none') FROM users ORDER BY id",
    ),
    (
        "sessions",
        "SELECT token_hash, user_id, created_at, last_used_at, expires_at FROM sessions \
         ORDER BY token_hash",
    ),
    (
        "team_members",
        "SELECT team_id, user_id, role FROM team_members ORDER BY user_id",
    ),
    (
        "diagrams",
        "SELECT id, COALESCE(owner_user_id, 'none'), COALESCE(team_id, 'none'), \
         COALESCE(creator_user_id, 'none'), name FROM diagrams ORDER BY id",
    ),
    (
        "diagram_favorites",
        "SELECT diagram_id, user_id, created_at FROM diagram_favorites ORDER BY user_id",
    ),
    (
        "diagram_user_grants",
        "SELECT diagram_id, user_id, level FROM diagram_user_grants ORDER BY user_id",
    ),
    (
        "invitations",
        "SELECT id, token_hash, email, invited_by, expires_at FROM invitations ORDER BY id",
    ),
    (
        "embed_tokens",
        "SELECT token_hash, diagram_id, session_id, expires_at FROM embed_tokens \
         ORDER BY token_hash",
    ),
    (
        "password_resets",
        "SELECT user_id, token_hash, email, expires_at FROM password_resets ORDER BY user_id",
    ),
    (
        "email_confirmations",
        "SELECT user_id, token_hash, email, expires_at FROM email_confirmations ORDER BY user_id",
    ),
    (
        "discussion_threads",
        "SELECT id, diagram_id, COALESCE(started_by, 'none') FROM discussion_threads ORDER BY id",
    ),
];

/// A database of the version before: Ada owns a team with Grace in it, and both have something in every
/// table that hangs on an account.
async fn filled_old_database(test_name: &str) -> OldTestDatabase {
    let database = old_test_database(test_name, LAST_MIGRATION_BEFORE_SINGLE_SIGN_ON).await;
    let password_hash = CountingPasswordHasher::default()
        .hash(&valid_password())
        .expect("the fake hasher hashes");
    for (user_id, email) in [ADA, GRACE] {
        database
            .execute(
                "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at, \
                 last_sign_in_at) VALUES (?, 'Fixture User', ?, ?, 'member', \
                 '2026-12-01T09:30:00Z', '2026-12-02T09:30:00Z', '2026-12-03T09:30:00Z')",
                &[user_id, email, &password_hash],
            )
            .await;
        database
            .execute(
                "INSERT INTO sessions (token_hash, user_id, created_at, last_used_at, expires_at) \
                 VALUES (?, ?, '2026-12-01T09:30:00Z', '2026-12-02T09:30:00Z', \
                 '2027-12-01T09:30:00Z')",
                &[&format!("session-of-{user_id}"), user_id],
            )
            .await;
        database
            .execute(
                "INSERT INTO diagrams (id, owner_user_id, creator_user_id, revision, name, \
                 description, dialect, table_count, created_at, updated_at) \
                 VALUES (?, ?, ?, 1, 'Shop', '', 'postgresql', 0, '2026-12-01T10:00:00Z', \
                 '2026-12-01T10:00:00Z')",
                &[&format!("diagram-of-{user_id}"), user_id, user_id],
            )
            .await;
        database
            .execute(
                "INSERT INTO diagram_favorites (diagram_id, user_id, created_at) \
                 VALUES ('diagram-of-ada', ?, '2026-12-01T12:00:00Z')",
                &[user_id],
            )
            .await;
        database
            .execute(
                "INSERT INTO diagram_user_grants (diagram_id, user_id, level) \
                 VALUES (?, ?, 'view')",
                &[&format!("diagram-of-{user_id}"), user_id],
            )
            .await;
        database
            .execute(
                "INSERT INTO invitations (id, token_hash, email, invited_by, expires_at) \
                 VALUES (?, ?, 'new@example.com', ?, '2027-12-01T09:30:00Z')",
                &[
                    &format!("invitation-of-{user_id}"),
                    &format!("invitation-token-of-{user_id}"),
                    user_id,
                ],
            )
            .await;
        database
            .execute(
                "INSERT INTO embed_tokens (token_hash, diagram_id, session_id, expires_at) \
                 VALUES (?, 'diagram-of-ada', ?, '2027-12-01T09:30:00Z')",
                &[
                    &format!("embed-of-{user_id}"),
                    &format!("session-of-{user_id}"),
                ],
            )
            .await;
        for sql in [
            "INSERT INTO password_resets (user_id, token_hash, email, expires_at) \
             VALUES (?, ?, ?, '2027-12-01T09:30:00Z')",
            "INSERT INTO email_confirmations (user_id, token_hash, email, expires_at) \
             VALUES (?, ?, ?, '2027-12-01T09:30:00Z')",
        ] {
            let token_hash = format!("token-of-{user_id}");
            database.execute(sql, &[user_id, &token_hash, email]).await;
        }
        database
            .execute(
                "INSERT INTO discussion_threads (id, diagram_id, anchor_kind, started_by, \
                 created_at, last_message_number, newest_stored_at_count) \
                 VALUES (?, 'diagram-of-ada', 'diagram', ?, '2026-12-01T12:00:00Z', 1, 1)",
                &[&format!("thread-of-{user_id}"), user_id],
            )
            .await;
    }
    database
        .execute(
            "INSERT INTO teams (id, name) VALUES ('team', 'Fixture Team')",
            &[],
        )
        .await;
    for (user_id, role) in [(ADA.0, "owner"), (GRACE.0, "member")] {
        database
            .execute(
                "INSERT INTO team_members (team_id, user_id, role) VALUES ('team', ?, ?)",
                &[user_id, role],
            )
            .await;
    }
    database
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_the_upgrade_to_single_sign_on_keeps_every_row() {
    let old_database = filled_old_database("single-sign-on-migration-rows").await;
    let mut rows_before = Vec::new();
    for (table, sql) in KEPT_ROWS_SQL {
        let rows = old_database.text_rows(sql, &[]).await;
        assert_eq!(rows.len(), 2, "{table} has rows of both people");
        rows_before.push(rows);
    }

    let database = old_database.upgrade().await;

    for ((table, sql), before) in KEPT_ROWS_SQL.into_iter().zip(rows_before) {
        // The assertion prints no row, since one has a password's hash.
        assert!(
            database.text_rows(sql, &[]).await == before,
            "the rows of {table}"
        );
    }
    let sessions = database
        .text_rows(
            "SELECT DISTINCT signed_in_with, COALESCE(signed_in_again_at, 'never') FROM sessions",
            &[],
        )
        .await;
    assert_eq!(sessions, [["password", "never"]]);
    let members_from_provider = database
        .count(
            "SELECT COUNT(*) FROM team_members WHERE is_from_provider",
            &[],
        )
        .await;
    assert_eq!(members_from_provider, 0);
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_after_the_upgrade_a_password_works_and_an_account_can_have_none() {
    let database = filled_old_database("single-sign-on-migration-passwords")
        .await
        .upgrade()
        .await;
    let password_hasher = Arc::new(CountingPasswordHasher::default());
    let sign_in = async |email: &str| {
        let state = AppState {
            clock: Arc::new(FixedClock::default()),
            password_hasher: password_hasher.clone(),
            ..database.state()
        };
        let body = json!({ "email": email, "password": valid_password() }).to_string();
        let path = "/api/auth/sign-in";
        send_to(state, Method::POST, path, Some(&body), None).await
    };
    assert_eq!(sign_in(ADA.1).await.status, StatusCode::OK);
    let new_session_count = database
        .count(
            "SELECT COUNT(*) FROM sessions WHERE signed_in_with = 'password' \
             AND signed_in_again_at IS NULL",
            &[],
        )
        .await;
    assert_eq!(new_session_count, 3);

    database
        .execute(
            "UPDATE users SET password_hash = NULL WHERE id = ?",
            &[GRACE.0],
        )
        .await;
    let verifications_before = password_hasher.verify_count();
    let without_password = sign_in(GRACE.1).await;
    assert_eq!(without_password.status, StatusCode::UNAUTHORIZED);
    assert_eq!(
        password_hasher.verify_count(),
        verifications_before + 1,
        "it takes as long as a wrong password"
    );
    let unknown = sign_in("nobody@example.com").await;
    assert_eq!(without_password.body, unknown.body);
}

// AC: TM-08.4
#[tokio::test]
async fn tm_08_4_an_identity_belongs_to_one_account_and_goes_with_it() {
    let database = filled_old_database("single-sign-on-migration-identities")
        .await
        .upgrade()
        .await;
    database
        .execute(
            "INSERT INTO external_identities (issuer, subject, user_id, connected_at) \
             VALUES ('https://id.example.com', 'one', 'ada', '2026-12-28T09:30:00Z')",
            &[],
        )
        .await;
    for (refused_sql, case) in [
        (
            "INSERT INTO external_identities (issuer, subject, user_id, connected_at) \
             VALUES ('https://id.example.com', 'one', 'grace', '2026-12-28T09:30:00Z')",
            "an identity of another account",
        ),
        (
            "INSERT INTO external_identities (issuer, subject, user_id, connected_at) \
             VALUES ('https://id.example.com', 'two', 'ada', '2026-12-28T09:30:00Z')",
            "a second identity of one provider",
        ),
        (
            "INSERT INTO team_claim_values (team_id, value, role) VALUES ('team', 'all', 'owner')",
            "an owner from the provider",
        ),
        (
            "UPDATE team_members SET is_from_provider = TRUE WHERE user_id = 'ada'",
            "an owner who comes from the provider",
        ),
        (
            "UPDATE sessions SET signed_in_with = 'guess'",
            "a session from nowhere",
        ),
        (
            "INSERT INTO sign_in_attempts (state_hash, browser_token_hash, issuer, nonce, \
             pkce_verifier, next, client_address, purpose, expires_at) \
             VALUES ('state', 'browser', 'https://id.example.com', 'nonce', 'verifier', '/', \
             '127.0.0.1', 'connect', '2026-12-28T09:40:00Z')",
            "connecting without a session",
        ),
    ] {
        assert!(database.refuses(refused_sql).await, "{case}");
    }
    database
        .execute(
            "INSERT INTO sign_in_attempts (state_hash, browser_token_hash, issuer, nonce, \
             pkce_verifier, next, client_address, purpose, session_token_hash, expires_at) \
             VALUES ('state', 'browser', 'https://id.example.com', 'nonce', 'verifier', '/', \
             '127.0.0.1', 'connect', 'session-of-ada', '2026-12-28T09:40:00Z')",
            &[],
        )
        .await;
    database
        .execute("DELETE FROM teams WHERE id = 'team'", &[])
        .await;
    database
        .execute("DELETE FROM users WHERE id = 'ada'", &[])
        .await;
    for count_sql in [
        "SELECT COUNT(*) FROM external_identities",
        "SELECT COUNT(*) FROM sign_in_attempts",
    ] {
        assert_eq!(database.count(count_sql, &[]).await, 0, "{count_sql}");
    }
}
