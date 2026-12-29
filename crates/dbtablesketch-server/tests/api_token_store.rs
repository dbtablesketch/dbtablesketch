//! Where API tokens are stored (AP-01.2, AP-01.6) on a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set): what the table holds, who sees and revokes a token, and
//! everything that ends one. No assertion message prints a token or its hash.

mod common;

use std::sync::Arc;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::api_tokens::api_token::{ApiToken, ApiTokenScope};
use dbtablesketch_server::features::api_tokens::repository::{ApiTokenRepository, NewApiToken};
use dbtablesketch_server::features::audit::event::AuditSource;
use dbtablesketch_server::features::teams::role::{RoleCheck, TeamRole};
use serde_json::json;
use time::{Duration, OffsetDateTime};

use common::fixed_now;
use common::sharing_server::MEMBER_EMAIL;
use common::team_server::{MEMBER_USER_ID, MISSING_TEAM_ID, TEAM_NAME, TeamServer};
use common::user_requests::{delete_own_account, send_suspension};

const PERSONAL_TOKEN_ID: &str = "0193b8a0-0000-7000-8000-000000000901";
const TEAM_TOKEN_ID: &str = "0193b8a0-0000-7000-8000-000000000902";
const OWNER_TOKEN_ID: &str = "0193b8a0-0000-7000-8000-000000000903";
const OTHER_TOKEN_ID: &str = "0193b8a0-0000-7000-8000-000000000904";
const MISSING_TOKEN_ID: &str = "0193b8a0-0000-7000-8000-0000000009fe";

fn token_store(team_server: &TeamServer) -> Arc<dyn ApiTokenRepository> {
    team_server.server.state().api_tokens
}

/// Who causes the events. `api_tokens.rs` tests what they tell.
fn by_member() -> AuditSource<'static> {
    AuditSource::by_user(MEMBER_USER_ID, fixed_now())
}

/// A token of the person for a team or for their own diagrams, as a request stores one.
fn new_token(
    token: &ApiToken,
    token_id: &str,
    user_id: &str,
    team_id: Option<&str>,
) -> NewApiToken {
    NewApiToken {
        id: token_id.to_owned(),
        token_hash: token.hash(),
        last_characters: token.last_characters().to_owned(),
        name: "Schema script".to_owned(),
        user_id: user_id.to_owned(),
        team_id: team_id.map(str::to_owned),
        scope: ApiTokenScope::Read,
        created_at: fixed_now(),
        expires_at: fixed_now() + Duration::days(90),
    }
}

/// Makes a token and stores it, checked to work.
async fn store(
    team_server: &TeamServer,
    token_id: &str,
    user_id: &str,
    team_id: Option<&str>,
) -> ApiToken {
    let token = ApiToken::generate().expect("the system gives random bytes");
    token_store(team_server)
        .store_api_token(new_token(&token, token_id, user_id, team_id), by_member())
        .await
        .expect("the token is stored");
    assert!(is_found(team_server, &token).await, "a new token is found");
    token
}

async fn is_found(team_server: &TeamServer, token: &ApiToken) -> bool {
    token_store(team_server)
        .find_api_token(&token.hash())
        .await
        .expect("the tokens are readable")
        .is_some()
}

/// The ids of every stored token, in their order.
async fn stored_token_ids(team_server: &TeamServer) -> Vec<String> {
    team_server
        .server
        .database
        .text_rows("SELECT id FROM api_tokens ORDER BY id", &[])
        .await
        .into_iter()
        .flatten()
        .collect()
}

fn error_code<Answer>(result: Result<Answer, AppError>) -> &'static str {
    result.err().expect("the store refuses").code()
}

/// A server whose member is in the team and has a token for it and one for their own diagrams, and
/// whose owner has one for the team.
struct ServerWithTokens {
    team_server: TeamServer,
    personal_token: ApiToken,
    team_token: ApiToken,
    owner_token: ApiToken,
}

impl ServerWithTokens {
    async fn start(test_name: &str) -> Self {
        let team_server = TeamServer::start(&format!("token-store-{test_name}")).await;
        team_server.set_role(MEMBER_USER_ID, "member").await;
        let team_id = Some(team_server.team_id.as_str());
        let personal_token = store(&team_server, PERSONAL_TOKEN_ID, MEMBER_USER_ID, None).await;
        let team_token = store(&team_server, TEAM_TOKEN_ID, MEMBER_USER_ID, team_id).await;
        let owner_user_id = &team_server.owner_user_id;
        let owner_token = store(&team_server, OWNER_TOKEN_ID, owner_user_id, team_id).await;
        Self {
            team_server,
            personal_token,
            team_token,
            owner_token,
        }
    }

    /// Whether the member's personal token, their token for the team and the owner's token are found.
    async fn found(&self) -> [bool; 3] {
        [
            is_found(&self.team_server, &self.personal_token).await,
            is_found(&self.team_server, &self.team_token).await,
            is_found(&self.team_server, &self.owner_token).await,
        ]
    }

    /// Checks that the member's token for the team is gone alone, and stays so when they join again.
    async fn check_only_the_membership_ended(&self) {
        assert_eq!(self.found().await, [true, false, true]);
        assert_eq!(
            stored_token_ids(&self.team_server).await,
            [PERSONAL_TOKEN_ID, OWNER_TOKEN_ID]
        );
        self.team_server
            .change(
                "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'member')",
                &[&self.team_server.team_id, MEMBER_USER_ID],
            )
            .await;
        assert_eq!(self.found().await, [true, false, true], "joined again");
    }
}

// AC: AP-01.2
#[tokio::test]
async fn ap_01_2_the_table_holds_the_hash_and_the_last_4_characters_and_never_the_token() {
    let team_server = TeamServer::start("token-store-hash").await;
    let token = store(&team_server, PERSONAL_TOKEN_ID, MEMBER_USER_ID, None).await;
    let rows = team_server
        .server
        .database
        .text_rows("SELECT token_hash, last_characters FROM api_tokens", &[])
        .await;
    let expected_row = [token.hash(), token.last_characters().to_owned()];
    assert_eq!(rows.len(), 1);
    assert!(
        rows[0] == expected_row,
        "the row has the hash and the token's end"
    );
    let digits = &token.as_str()["dbts_pat_".len()..];
    for (table_name, table_rows) in team_server.server.database.contents().await {
        assert!(
            table_rows.iter().all(|row| !row.contains(digits)),
            "{table_name} has the token itself"
        );
    }
}

// AC: AP-01.2
#[tokio::test]
async fn ap_01_2_what_the_store_answers_shows_no_hash() {
    let tokens = ServerWithTokens::start("no-hash").await;
    let store = token_store(&tokens.team_server);
    let team_id = tokens.team_server.team_id.as_str();
    let role_check = RoleCheck::new(&tokens.team_server.owner_user_id, TeamRole::Admin);
    let found = store
        .find_api_token(&tokens.team_token.hash())
        .await
        .expect("the tokens are readable")
        .expect("the token is found");
    let own_list = store
        .list_api_tokens_of_person(MEMBER_USER_ID)
        .await
        .expect("the list is readable");
    let team_list = store
        .list_api_tokens_of_team(role_check, team_id)
        .await
        .expect("the list is readable");
    let shown = format!("{found:?} {own_list:?} {team_list:?}");
    for token in [
        &tokens.personal_token,
        &tokens.team_token,
        &tokens.owner_token,
    ] {
        assert!(!shown.contains(&token.hash()), "a hash is shown");
        assert!(!shown.contains(token.as_str()), "a token is shown");
    }
}

#[tokio::test]
async fn a_found_token_tells_its_place_its_person_and_how_they_sign_in() {
    let tokens = ServerWithTokens::start("found").await;
    let store = token_store(&tokens.team_server);
    let last_sign_in_at = fixed_now() - Duration::days(3);
    tokens
        .team_server
        .change(
            "UPDATE users SET last_sign_in_at = ?, password_hash = NULL WHERE id = ?",
            &[
                &last_sign_in_at
                    .format(&time::format_description::well_known::Rfc3339)
                    .expect("the time is written"),
                MEMBER_USER_ID,
            ],
        )
        .await;
    let found = store
        .find_api_token(&tokens.team_token.hash())
        .await
        .expect("the tokens are readable")
        .expect("the token is found");
    assert_eq!(found.token.id, TEAM_TOKEN_ID);
    assert_eq!(found.token.name, "Schema script");
    assert_eq!(found.token.scope, ApiTokenScope::Read);
    assert_eq!(
        found.token.team_id.as_deref(),
        Some(tokens.team_server.team_id.as_str())
    );
    assert_eq!(found.token.created_at, fixed_now());
    assert_eq!(found.token.expires_at, fixed_now() + Duration::days(90));
    assert_eq!(found.token.last_used_at, None);
    assert_eq!(found.person.id, MEMBER_USER_ID);
    assert_eq!(found.person.email, MEMBER_EMAIL);
    assert_eq!(found.person.role, "member");
    assert!(!found.has_password);
    assert_eq!(found.last_sign_in_at, Some(last_sign_in_at));

    let used_at = fixed_now() + Duration::minutes(7);
    store
        .note_api_token_use(TEAM_TOKEN_ID, used_at)
        .await
        .expect("the use is stored");
    let owners = store
        .find_api_token(&tokens.owner_token.hash())
        .await
        .expect("the tokens are readable")
        .expect("the token is found");
    assert_eq!(owners.token.last_used_at, None, "another token's use");
    assert!(owners.has_password);
    let used = store
        .find_api_token(&tokens.team_token.hash())
        .await
        .expect("the tokens are readable")
        .expect("the token is found");
    assert_eq!(used.token.last_used_at, Some(used_at));
}

#[tokio::test]
async fn two_tokens_may_have_one_name_and_the_newest_is_listed_first() {
    let tokens = ServerWithTokens::start("lists").await;
    let team_server = &tokens.team_server;
    let store = token_store(team_server);
    let newest = ApiToken::generate().expect("the system gives random bytes");
    let newest_token = NewApiToken {
        scope: ApiTokenScope::ReadWrite,
        created_at: fixed_now() + Duration::hours(1),
        ..new_token(&newest, OTHER_TOKEN_ID, MEMBER_USER_ID, None)
    };
    store
        .store_api_token(newest_token, by_member())
        .await
        .expect("a second token of one name is stored");

    let own_list = store
        .list_api_tokens_of_person(MEMBER_USER_ID)
        .await
        .expect("the list is readable");
    let own_ids: Vec<&str> = own_list.iter().map(|token| token.id.as_str()).collect();
    assert_eq!(own_ids, [OTHER_TOKEN_ID, TEAM_TOKEN_ID, PERSONAL_TOKEN_ID]);
    assert!(own_list.iter().all(|token| token.name == "Schema script"));
    assert_eq!(own_list[0].scope, ApiTokenScope::ReadWrite);

    let role_check = RoleCheck::new(&team_server.owner_user_id, TeamRole::Admin);
    let team_list = store
        .list_api_tokens_of_team(role_check, &team_server.team_id)
        .await
        .expect("the list is readable");
    let team_ids: Vec<&str> = team_list
        .iter()
        .map(|entry| entry.token.id.as_str())
        .collect();
    assert_eq!(team_ids, [OWNER_TOKEN_ID, TEAM_TOKEN_ID]);
    for entry in &team_list {
        let name = team_server
            .server
            .database
            .text(
                "SELECT name FROM users WHERE id = ?",
                &[&entry.token.user_id],
            )
            .await;
        assert_eq!(entry.person_name, name);
    }
}

#[tokio::test]
async fn only_ones_own_tokens_and_those_of_a_team_one_runs_can_be_revoked() {
    let tokens = ServerWithTokens::start("revoked").await;
    let team_server = &tokens.team_server;
    let store = token_store(team_server);
    let team_id = team_server.team_id.as_str();
    let owner_check = RoleCheck::new(&team_server.owner_user_id, TeamRole::Admin);
    let member_check = RoleCheck::new(MEMBER_USER_ID, TeamRole::Admin);

    for token_id in [OWNER_TOKEN_ID, MISSING_TOKEN_ID] {
        let refused = store
            .revoke_own_api_token(MEMBER_USER_ID, token_id, by_member())
            .await;
        assert_eq!(error_code(refused), "not_found", "{token_id}");
    }
    let revoked_by_member = store
        .revoke_api_token_of_team(member_check, team_id, OWNER_TOKEN_ID, by_member())
        .await;
    assert_eq!(error_code(revoked_by_member), "forbidden");
    let listed_by_member = store.list_api_tokens_of_team(member_check, team_id).await;
    assert_eq!(error_code(listed_by_member), "forbidden");
    let listed_outside = store
        .list_api_tokens_of_team(owner_check, MISSING_TEAM_ID)
        .await;
    assert_eq!(error_code(listed_outside), "not_found");
    let personal = store
        .revoke_api_token_of_team(owner_check, team_id, PERSONAL_TOKEN_ID, by_member())
        .await;
    assert_eq!(
        error_code(personal),
        "not_found",
        "a member's personal token"
    );
    assert_eq!(tokens.found().await, [true; 3], "no refusal revokes");

    let revoked = store
        .revoke_api_token_of_team(owner_check, team_id, TEAM_TOKEN_ID, by_member())
        .await
        .expect("the owner revokes a member's token");
    assert_eq!(revoked.id, TEAM_TOKEN_ID);
    assert_eq!(revoked.user_id, MEMBER_USER_ID);
    assert_eq!(tokens.found().await, [true, false, true]);
    let own = store
        .revoke_own_api_token(MEMBER_USER_ID, PERSONAL_TOKEN_ID, by_member())
        .await
        .expect("the member revokes their own token");
    assert_eq!(own.id, PERSONAL_TOKEN_ID);
    assert_eq!(tokens.found().await, [false, false, true]);
    let again = store
        .revoke_own_api_token(MEMBER_USER_ID, PERSONAL_TOKEN_ID, by_member())
        .await;
    assert_eq!(error_code(again), "not_found");
}

// AC: AP-01.6
#[tokio::test]
async fn ap_01_6_leaving_a_team_ends_the_persons_tokens_for_it() {
    let tokens = ServerWithTokens::start("left").await;
    let left = tokens
        .team_server
        .member_sends(
            Method::DELETE,
            &tokens.team_server.team_path("/members/me"),
            None,
        )
        .await;
    assert_eq!(left.status, StatusCode::NO_CONTENT);
    tokens.check_only_the_membership_ended().await;
}

// AC: AP-01.6
#[tokio::test]
async fn ap_01_6_being_removed_from_a_team_ends_the_persons_tokens_for_it() {
    let tokens = ServerWithTokens::start("removed").await;
    let member_path = tokens
        .team_server
        .team_path(&format!("/members/{MEMBER_USER_ID}"));
    let removed = tokens
        .team_server
        .owner_sends(Method::DELETE, &member_path, None)
        .await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    tokens.check_only_the_membership_ended().await;
}

// AC: AP-01.6
#[tokio::test]
async fn ap_01_6_another_role_in_the_team_ends_no_token() {
    let tokens = ServerWithTokens::start("role").await;
    let role_path = tokens
        .team_server
        .team_path(&format!("/members/{MEMBER_USER_ID}"));
    let changed = tokens
        .team_server
        .owner_sends(
            Method::PATCH,
            &role_path,
            Some(&json!({ "role": "admin" }).to_string()),
        )
        .await;
    assert!(changed.status.is_success(), "{}", changed.status);
    assert_eq!(tokens.found().await, [true; 3]);
}

// AC: AP-01.6
#[tokio::test]
async fn ap_01_6_deleting_a_team_ends_every_token_for_it() {
    let tokens = ServerWithTokens::start("team-deleted").await;
    let deleted = tokens
        .team_server
        .owner_sends(
            Method::DELETE,
            &tokens.team_server.team_path(""),
            Some(&json!({ "confirmation": TEAM_NAME }).to_string()),
        )
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(tokens.found().await, [true, false, false]);
    assert_eq!(
        stored_token_ids(&tokens.team_server).await,
        [PERSONAL_TOKEN_ID]
    );
}

// AC: AP-01.6
#[tokio::test]
async fn ap_01_6_suspending_ends_every_token_of_the_person_and_unsuspending_brings_none_back() {
    let tokens = ServerWithTokens::start("suspended").await;
    let server = &tokens.team_server.server;
    let suspended = send_suspension(server, Method::PUT, MEMBER_USER_ID, &server.owner_token).await;
    assert_eq!(suspended.status, StatusCode::NO_CONTENT);
    assert_eq!(tokens.found().await, [false, false, true]);
    assert_eq!(
        stored_token_ids(&tokens.team_server).await,
        [OWNER_TOKEN_ID]
    );

    let unsuspended =
        send_suspension(server, Method::DELETE, MEMBER_USER_ID, &server.owner_token).await;
    assert_eq!(unsuspended.status, StatusCode::NO_CONTENT);
    assert_eq!(tokens.found().await, [false, false, true]);
}

// AC: AP-01.6
#[tokio::test]
async fn ap_01_6_deleting_the_account_ends_every_token_of_the_person() {
    let tokens = ServerWithTokens::start("account-deleted").await;
    let server = &tokens.team_server.server;
    let deleted = delete_own_account(server, MEMBER_EMAIL, &server.member_token).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(tokens.found().await, [false, false, true]);
    assert_eq!(
        stored_token_ids(&tokens.team_server).await,
        [OWNER_TOKEN_ID]
    );
}

// AC: AP-01.6
#[tokio::test]
async fn ap_01_6_no_token_is_stored_for_somebody_outside_the_team_suspended_or_gone() {
    let team_server = TeamServer::start("token-store-refused").await;
    let store = token_store(&team_server);
    let token = ApiToken::generate().expect("the system gives random bytes");
    for team_id in [team_server.team_id.as_str(), MISSING_TEAM_ID] {
        let outside = new_token(&token, TEAM_TOKEN_ID, MEMBER_USER_ID, Some(team_id));
        assert_eq!(
            error_code(store.store_api_token(outside, by_member()).await),
            "not_found"
        );
    }
    let missing_user_id = "0193b8a0-0000-7000-8000-0000000000fd";
    let gone = new_token(&token, PERSONAL_TOKEN_ID, missing_user_id, None);
    assert_eq!(
        error_code(store.store_api_token(gone, by_member()).await),
        "unauthenticated"
    );
    let server = &team_server.server;
    let suspended = send_suspension(server, Method::PUT, MEMBER_USER_ID, &server.owner_token).await;
    assert_eq!(suspended.status, StatusCode::NO_CONTENT);
    let of_suspended = new_token(&token, PERSONAL_TOKEN_ID, MEMBER_USER_ID, None);
    assert_eq!(
        error_code(store.store_api_token(of_suspended, by_member()).await),
        "unauthenticated"
    );
    assert!(stored_token_ids(&team_server).await.is_empty());
}

// AC: AP-01.6
#[tokio::test]
async fn ap_01_6_a_token_stored_while_the_right_to_it_ends_does_not_outlive_it() {
    let team_server = TeamServer::start("token-store-race").await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let store = token_store(&team_server);
    let team_id = team_server.team_id.as_str();
    let ends: [(&'static str, Vec<&str>, &str); 2] = [
        (
            "DELETE FROM team_members WHERE team_id = ? AND user_id = ?",
            vec![team_id, MEMBER_USER_ID],
            "not_found",
        ),
        (
            "UPDATE users SET suspended_at = '2026-12-13T09:30:00Z' WHERE id = ?",
            vec![MEMBER_USER_ID],
            "unauthenticated",
        ),
    ];
    for (ending_sql, values, expected_code) in ends {
        let place = (expected_code == "not_found").then_some(team_id);
        let token = ApiToken::generate().expect("the system gives random bytes");
        let ending = team_server
            .server
            .database
            .execute_uncommitted(ending_sql, &values)
            .await;
        let end_later = async {
            team_server.server.database.wait_for_waiting_writes(1).await;
            ending.commit().await;
        };
        let (stored, ()) = tokio::join!(
            store.store_api_token(
                new_token(&token, TEAM_TOKEN_ID, MEMBER_USER_ID, place),
                by_member()
            ),
            end_later
        );
        assert_eq!(error_code(stored), expected_code);
    }
    assert!(stored_token_ids(&team_server).await.is_empty());
}

// AC: AP-01.6
#[tokio::test]
async fn ap_01_6_the_clean_up_deletes_what_expired_by_the_given_time_alone() {
    let tokens = ServerWithTokens::start("expired").await;
    let store = token_store(&tokens.team_server);
    let long_living = ApiToken::generate().expect("the system gives random bytes");
    let long_living_token = NewApiToken {
        expires_at: fixed_now() + Duration::days(365),
        ..new_token(&long_living, OTHER_TOKEN_ID, MEMBER_USER_ID, None)
    };
    store
        .store_api_token(long_living_token, by_member())
        .await
        .expect("the token is stored");
    let expiry: OffsetDateTime = fixed_now() + Duration::days(90);
    let too_early = store
        .delete_api_tokens_expired_by(expiry - Duration::seconds(1))
        .await
        .expect("the clean-up runs");
    assert_eq!(too_early, 0);
    assert_eq!(tokens.found().await, [true; 3]);
    let deleted = store
        .delete_api_tokens_expired_by(expiry)
        .await
        .expect("the clean-up runs");
    assert_eq!(deleted, 3);
    assert_eq!(
        stored_token_ids(&tokens.team_server).await,
        [OTHER_TOKEN_ID]
    );
}
