//! Teams that take their members from a claim of the provider (TM-10), over the real router and a real
//! database: which values belong to a team, what a sign-in changes, and what nobody changes by hand.

mod common;

use std::time::Duration;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::access_changes::AccessChange;
use dbtablesketch_server::features::api_tokens::api_token::{ApiToken, ApiTokenScope};
use dbtablesketch_server::features::api_tokens::repository::NewApiToken;
use dbtablesketch_server::features::audit::event::AuditSource;
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::auth::repository::{NewSession, SignInAttempt, SignedInWith};
use dbtablesketch_server::features::single_sign_on::team_memberships::ProviderVisit;
use serde_json::{Value, json};

use common::audit_log::{clear_audit_events, hide_audit_events, member_event, stored_events};
use common::fake_openid_provider::FakeOpenIdProvider;
use common::provider_sign_in::{CONNECTED_SUBJECT, DISCONNECT_PATH, starts_session};
use common::sharing_server::{Answer, LIBRARY_ID, MEMBER_EMAIL};
use common::single_sign_on_server::SingleSignOnServer;
use common::team_server::MEMBER_USER_ID;
use common::{fixed_now, valid_password};

/// A server with the provider, a claim named, a connected member and a team of the instance admin.
struct FilledTeam {
    server: SingleSignOnServer,
    provider: FakeOpenIdProvider,
    team_id: String,
}

impl FilledTeam {
    async fn start(test_name: &str) -> Self {
        let name = format!("teams-{test_name}");
        let (server, provider) = SingleSignOnServer::start_with_provider(&name).await;
        server
            .save_accepted(json!({ "sso_groups_claim": "groups" }))
            .await;
        server.connect(&provider.issuer, MEMBER_USER_ID).await;
        let mut team = Self {
            server,
            provider,
            team_id: String::new(),
        };
        team.team_id = team.create_team("Shop").await;
        clear_audit_events(&team.server.people.database).await;
        team
    }

    async fn create_team(&self, name: &str) -> String {
        let body = json!({ "name": name });
        let created = self.owner_sends(Method::POST, "/api/teams", body).await;
        assert_eq!(created.status, StatusCode::CREATED);
        created.json()["id"].as_str().expect("an id").to_owned()
    }

    async fn sends(&self, token: &str, method: Method, path: &str, body: Value) -> Answer {
        let body = body.to_string();
        self.server
            .send(method, path, Some(&body), Some(token))
            .await
    }

    async fn owner_sends(&self, method: Method, path: &str, body: Value) -> Answer {
        let token = &self.server.people.owner_token;
        self.sends(token, method, path, body).await
    }

    async fn member_sends(&self, method: Method, path: &str, body: Value) -> Answer {
        let token = &self.server.people.member_token;
        self.sends(token, method, path, body).await
    }

    fn path(&self, rest: &str) -> String {
        format!("/api/teams/{}{rest}", self.team_id)
    }

    fn member_path(&self) -> String {
        self.path(&format!("/members/{MEMBER_USER_ID}"))
    }

    /// Has the team take people with this value.
    async fn take(&self, value: &str, role: &str) {
        let body = json!({ "value": value, "role": role });
        let answer = self
            .owner_sends(Method::POST, &self.path("/claim-values"), body)
            .await;
        assert_eq!(answer.status, StatusCode::CREATED, "{value}");
    }

    /// The connected member signs in at the provider with these claims beside the usual ones.
    async fn sign_in_with(&self, claims: Value) -> Answer {
        let browser = self.server.send_to_provider("%2F").await;
        self.server
            .come_back_with_claims(&self.provider, &browser, &claims)
            .await
    }

    /// The same with these groups, checked to work.
    async fn sign_in(&self, groups: &[&str]) {
        let answer = self.sign_in_with(json!({ "groups": groups })).await;
        assert_eq!(answer.status, StatusCode::SEE_OTHER, "{groups:?}");
        assert!(starts_session(&answer), "{groups:?}");
    }

    /// The person's role in the team and who gave it, as `admin by provider`; `None` outside it.
    async fn membership_of(&self, user_id: &str, team_id: &str) -> Option<String> {
        let rows = self
            .server
            .people
            .database
            .text_rows(
                "SELECT role || CASE WHEN is_from_provider THEN ' by provider' ELSE ' by hand' END \
                 FROM team_members WHERE team_id = ? AND user_id = ?",
                &[team_id, user_id],
            )
            .await;
        rows.first().map(|row| row[0].clone())
    }

    async fn membership(&self) -> Option<String> {
        self.membership_of(MEMBER_USER_ID, &self.team_id).await
    }

    /// Puts the member into the team by hand.
    async fn add_by_hand(&self, role: &str) {
        self.server
            .people
            .database
            .execute(
                "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)",
                &[&self.team_id, MEMBER_USER_ID, role],
            )
            .await;
    }

    async fn count(&self, sql: &'static str) -> i64 {
        let database = &self.server.people.database;
        database.count(sql, &[MEMBER_USER_ID]).await
    }

    /// Starts a session with these values straight at the repository, for sign-ins at the same moment.
    async fn start_session(
        &self,
        token_hash: &str,
        team_values: &[String],
    ) -> Result<bool, String> {
        let now = fixed_now();
        let new_session = NewSession {
            token_hash: token_hash.to_owned(),
            user_id: MEMBER_USER_ID.to_owned(),
            created_at: now,
            expires_at: now + time::Duration::hours(1),
            signed_in_with: SignedInWith::Provider,
        };
        let sign_in = SignInAttempt {
            audit_source: AuditSource::by_user(MEMBER_USER_ID, now),
            way: SignedInWith::Provider.account_way(),
        };
        let visit = ProviderVisit {
            issuer: &self.provider.issuer,
            subject: CONNECTED_SUBJECT,
            team_values: Some(team_values),
        };
        self.server
            .state()
            .sessions
            .create_provider_session(new_session, Some(sign_in), visit)
            .await
            .map_err(|error| error.code().to_owned())
    }
}

fn assert_error(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}

/// The event of a membership the provider changed.
fn provider_event(kind: AuditKind, team_id: &str, old_role: Value, new_role: Value) -> Value {
    let details = json!({ "role": { "old": old_role, "new": new_role }, "way": "provider" });
    json!([kind.as_str(), team_id, details])
}

/// Every event of the member's memberships, in the order of their kinds.
async fn membership_events(team: &FilledTeam) -> Vec<Value> {
    stored_events(&team.server.people.database)
        .await
        .into_iter()
        .filter(|event| event.kind.starts_with("member_"))
        .map(|event| {
            assert_eq!(event.subject_id, MEMBER_USER_ID);
            json!([event.kind, event.log, event.details])
        })
        .collect()
}

// AC: TM-10.1
#[tokio::test]
async fn tm_10_1_owners_and_admins_of_a_team_say_which_values_belong_to_it() {
    let team = FilledTeam::start("values").await;
    let path = team.path("/claim-values");
    team.take("/staff/leads", "admin").await;
    // Without the white space around it, and one that is there gets the other role.
    team.take(" designers ", "admin").await;
    team.take("designers", "member").await;
    let expected = json!([
        { "value": "/staff/leads", "role": "admin" },
        { "value": "designers", "role": "member" },
    ]);
    for role in ["admin", "owner"] {
        team.add_by_hand(role).await;
        let listed = team.member_sends(Method::GET, &path, json!({})).await;
        assert_eq!(listed.status, StatusCode::OK, "{role}");
        assert_eq!(listed.json(), expected, "{role}");
        team.server
            .people
            .database
            .execute(
                "DELETE FROM team_members WHERE user_id = ?",
                &[MEMBER_USER_ID],
            )
            .await;
    }

    for role in ["owner", "guest", ""] {
        let body = json!({ "value": "staff", "role": role });
        let refused = team.owner_sends(Method::POST, &path, body).await;
        let status = StatusCode::UNPROCESSABLE_ENTITY;
        assert_error(&refused, status, "invalid_role", role);
    }
    for value in ["", "  ", "two\nlines", "a\u{0}b", &"a".repeat(501)] {
        let body = json!({ "value": value, "role": "member" });
        let refused = team.owner_sends(Method::POST, &path, body).await;
        let status = StatusCode::UNPROCESSABLE_ENTITY;
        assert_error(&refused, status, "invalid_fields", value);
        let body = json!({ "value": value });
        let missing = team.owner_sends(Method::DELETE, &path, body).await;
        assert_error(&missing, StatusCode::NOT_FOUND, "not_found", value);
    }

    let body = json!({ "value": "/staff/leads" });
    let removed = team.owner_sends(Method::DELETE, &path, body.clone()).await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    let again = team.owner_sends(Method::DELETE, &path, body).await;
    assert_error(&again, StatusCode::NOT_FOUND, "not_found", "twice");
    let listed = team.owner_sends(Method::GET, &path, json!({})).await;
    assert_eq!(listed.json(), json!([expected[1]]));
}

// AC: TM-10.1
#[tokio::test]
async fn tm_10_1_nobody_else_reads_or_changes_the_values() {
    let mut team = FilledTeam::start("rights").await;
    // A team of the member, which the instance admin is not in.
    let body = json!({ "name": "Library" });
    let created = team.member_sends(Method::POST, "/api/teams", body).await;
    let own_team_id = created.json()["id"].as_str().expect("an id").to_owned();
    let shop_id = std::mem::replace(&mut team.team_id, own_team_id);
    let requests = [
        (Method::GET, json!({})),
        (Method::POST, json!({ "value": "staff", "role": "member" })),
        (Method::DELETE, json!({ "value": "staff" })),
    ];
    for (method, body) in requests.clone() {
        let path = team.path("/claim-values");
        let missing = team.owner_sends(method.clone(), &path, body).await;
        assert_error(&missing, StatusCode::NOT_FOUND, "not_found", "the admin");
    }
    team.team_id = shop_id;
    team.add_by_hand("member").await;
    let path = team.path("/claim-values");
    for (method, body) in requests.clone() {
        let refused = team.member_sends(method, &path, body).await;
        assert_error(&refused, StatusCode::FORBIDDEN, "forbidden", "a member");
    }

    // Without a claim named there is nothing to say, and with it the values are there again.
    team.take("staff", "member").await;
    for (groups_claim, status) in [("", StatusCode::NOT_FOUND), ("groups", StatusCode::OK)] {
        team.server
            .save_accepted(json!({ "sso_groups_claim": groups_claim }))
            .await;
        let answer = team.owner_sends(Method::GET, &path, json!({})).await;
        assert_eq!(answer.status, status, "{groups_claim}");
    }
}

// AC: TM-10.2, SV-12.2
#[tokio::test]
async fn tm_10_2_a_sign_in_adds_the_person_to_every_team_that_lists_a_value() {
    let team = FilledTeam::start("joins").await;
    let other_team_id = team.create_team("Library").await;
    team.take("designers", "member").await;
    team.take("leads", "admin").await;
    let library = format!("/api/teams/{other_team_id}/claim-values");
    let body = json!({ "value": "designers", "role": "member" });
    let added = team.owner_sends(Method::POST, &library, body).await;
    assert_eq!(added.status, StatusCode::CREATED);
    clear_audit_events(&team.server.people.database).await;

    team.sign_in(&["Designers", "design", "designers leads"])
        .await;
    assert_eq!(team.membership().await, None, "letter for letter");
    assert!(membership_events(&team).await.is_empty());

    team.sign_in(&["designers", "leads", "nobody-lists-this"])
        .await;
    assert_eq!(
        team.membership().await.as_deref(),
        Some("admin by provider")
    );
    let other = team.membership_of(MEMBER_USER_ID, &other_team_id).await;
    assert_eq!(other.as_deref(), Some("member by provider"));
    let mut events = membership_events(&team).await;
    let joined = AuditKind::MemberJoined;
    let mut expected = [
        provider_event(joined, &team.team_id, Value::Null, json!("admin")),
        provider_event(joined, &other_team_id, Value::Null, json!("member")),
    ];
    events.sort_by_key(Value::to_string);
    expected.sort_by_key(Value::to_string);
    assert_eq!(events, expected);

    // The same again changes nothing and says nothing, and a text counts as a list of one.
    team.sign_in(&["leads", "designers"]).await;
    assert_eq!(membership_events(&team).await.len(), 2);
    clear_audit_events(&team.server.people.database).await;
    let answer = team.sign_in_with(json!({ "groups": "designers" })).await;
    assert_eq!(answer.status, StatusCode::SEE_OTHER);
    assert_eq!(
        team.membership().await.as_deref(),
        Some("member by provider")
    );
    let changed = AuditKind::MemberRoleChanged;
    assert_eq!(
        membership_events(&team).await,
        [provider_event(
            changed,
            &team.team_id,
            json!("admin"),
            json!("member")
        )]
    );
}

// AC: TM-10.2, TM-08.5
#[tokio::test]
async fn tm_10_2_the_claim_makes_no_account_but_an_account_that_is_made_is_in_its_teams() {
    let team = FilledTeam::start("first").await;
    team.take("designers", "admin").await;
    let claims = json!({
        "sub": "somebody-new",
        "email": "new@example.com",
        "groups": ["designers"],
    });
    let refused = team.sign_in_with(claims.clone()).await;
    assert_error(&refused, StatusCode::FORBIDDEN, "no_account", "no account");

    team.server
        .save_accepted(json!({ "sso_creates_accounts": true }))
        .await;
    let joined = team.sign_in_with(claims).await;
    assert_eq!(joined.status, StatusCode::SEE_OTHER);
    let sql = "SELECT id FROM users WHERE email = ?";
    let database = &team.server.people.database;
    let user_id = database.text(sql, &["new@example.com"]).await;
    let membership = team.membership_of(&user_id, &team.team_id).await;
    assert_eq!(membership.as_deref(), Some("admin by provider"));
}

// AC: TM-10.3, TM-01.7
#[tokio::test]
async fn tm_10_3_without_the_value_the_membership_ends_with_everything_it_gave() {
    let team = FilledTeam::start("ends").await;
    team.take("designers", "admin").await;
    team.sign_in(&["designers"]).await;
    let database = &team.server.people.database;
    database
        .execute(
            "UPDATE diagrams SET team_id = ?, owner_user_id = NULL WHERE id = ?",
            &[&team.team_id, LIBRARY_ID],
        )
        .await;
    database
        .execute(
            "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, 'edit')",
            &[LIBRARY_ID, MEMBER_USER_ID],
        )
        .await;
    database
        .execute(
            "INSERT INTO user_groups (id, team_id, name, default_level, is_everyone) \
             VALUES ('editors', ?, 'Editors', 'edit', FALSE)",
            &[&team.team_id],
        )
        .await;
    database
        .execute(
            "INSERT INTO user_group_members (group_id, user_id) VALUES ('editors', ?)",
            &[MEMBER_USER_ID],
        )
        .await;
    let body = json!({ "email": "new@example.com", "role": "member" });
    let invited = team
        .member_sends(Method::POST, &team.path("/invitations"), body)
        .await;
    assert_eq!(invited.status, StatusCode::CREATED);
    clear_audit_events(database).await;

    team.sign_in(&["somebody-else"]).await;
    assert_eq!(team.membership().await, None);
    for sql in [
        "SELECT COUNT(*) FROM diagram_user_grants WHERE user_id = ?",
        "SELECT COUNT(*) FROM user_group_members WHERE user_id = ?",
        "SELECT COUNT(*) FROM invitations WHERE invited_by = ?",
    ] {
        assert_eq!(team.count(sql).await, 0, "{sql}");
    }
    let left = AuditKind::MemberLeft;
    assert_eq!(
        membership_events(&team).await,
        [provider_event(
            left,
            &team.team_id,
            json!("admin"),
            Value::Null
        )]
    );
    let missing = team
        .member_sends(Method::GET, &team.path(""), json!({}))
        .await;
    assert_eq!(missing.status, StatusCode::NOT_FOUND);
}

// AC: TM-10.3, TM-10.4, TM-02.4
#[tokio::test]
async fn tm_10_3_a_membership_by_hand_is_never_changed_or_ended() {
    for role in ["member", "admin", "owner"] {
        let team = FilledTeam::start("by-hand").await;
        team.take("designers", "admin").await;
        team.take("staff", "member").await;
        team.add_by_hand(role).await;
        if role == "owner" {
            // The only one, whom no claim may take away.
            let leave = team.path("/members/me");
            let left = team.owner_sends(Method::DELETE, &leave, json!({})).await;
            assert_eq!(left.status, StatusCode::NO_CONTENT);
        }
        let expected = format!("{role} by hand");
        for groups in [&["designers"][..], &["staff"], &[]] {
            team.sign_in(groups).await;
            let membership = team.membership().await;
            assert_eq!(membership.as_ref(), Some(&expected), "{groups:?}");
        }
    }
}

// AC: TM-10.3, TM-10.6
#[tokio::test]
async fn tm_10_3_the_people_of_a_removed_value_leave_at_their_next_sign_in() {
    let team = FilledTeam::start("removed-value").await;
    team.take("designers", "member").await;
    team.sign_in(&["designers"]).await;
    let body = json!({ "value": "designers" });
    let path = team.path("/claim-values");
    let removed = team.owner_sends(Method::DELETE, &path, body).await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    assert!(team.membership().await.is_some(), "until they sign in");
    team.sign_in(&["designers"]).await;
    assert_eq!(team.membership().await, None);
}

// AC: TM-10.4
#[tokio::test]
async fn tm_10_4_nobody_changes_a_member_from_the_provider_by_hand_but_to_an_owner() {
    let team = FilledTeam::start("managed").await;
    team.take("designers", "member").await;
    team.sign_in(&["designers"]).await;
    let listed = team
        .owner_sends(Method::GET, &team.path("/members"), json!({}))
        .await;
    let members = listed.json();
    for member in members.as_array().expect("a list") {
        let is_from_provider = member["user_id"] == MEMBER_USER_ID;
        assert_eq!(member["is_from_provider"], is_from_provider);
    }

    clear_audit_events(&team.server.people.database).await;
    let path = team.member_path();
    let to_admin = json!({ "role": "admin" });
    let conflict = StatusCode::CONFLICT;
    let changed = team
        .owner_sends(Method::PATCH, &path, to_admin.clone())
        .await;
    assert_error(&changed, conflict, "managed_by_provider", "another role");
    let removed = team.owner_sends(Method::DELETE, &path, json!({})).await;
    assert_error(&removed, conflict, "managed_by_provider", "removed");
    assert_eq!(
        team.membership().await.as_deref(),
        Some("member by provider")
    );
    assert!(stored_events(&team.server.people.database).await.is_empty());

    let to_owner = json!({ "role": "owner" });
    let made_owner = team.owner_sends(Method::PATCH, &path, to_owner).await;
    assert_eq!(made_owner.status, StatusCode::OK);
    assert_eq!(made_owner.json()["is_from_provider"], false);
    // It stays by hand, whatever the claim says and whatever role it gets.
    team.sign_in(&[]).await;
    assert_eq!(team.membership().await.as_deref(), Some("owner by hand"));
    let changed = team.owner_sends(Method::PATCH, &path, to_admin).await;
    assert_eq!(changed.status, StatusCode::OK);
    team.sign_in(&["designers"]).await;
    assert_eq!(team.membership().await.as_deref(), Some("admin by hand"));
}

// AC: TM-10.4
#[tokio::test]
async fn tm_10_4_a_member_from_the_provider_can_leave_until_the_next_sign_in() {
    let team = FilledTeam::start("leaves").await;
    team.take("designers", "admin").await;
    team.sign_in(&["designers"]).await;
    let path = team.path("/members/me");
    let left = team.member_sends(Method::DELETE, &path, json!({})).await;
    assert_eq!(left.status, StatusCode::NO_CONTENT);
    assert_eq!(team.membership().await, None);
    team.sign_in(&["designers"]).await;
    assert_eq!(
        team.membership().await.as_deref(),
        Some("admin by provider")
    );
}

// AC: TM-10.4
#[tokio::test]
async fn tm_10_4_while_no_claim_is_named_people_decide_again() {
    let team = FilledTeam::start("no-claim").await;
    team.take("designers", "member").await;
    team.sign_in(&["designers"]).await;
    team.server
        .save_accepted(json!({ "sso_groups_claim": "" }))
        .await;
    // Nobody asked for the claim, so its absence says nothing.
    team.sign_in(&[]).await;
    assert_eq!(
        team.membership().await.as_deref(),
        Some("member by provider")
    );
    let path = team.member_path();
    let removed = team.owner_sends(Method::DELETE, &path, json!({})).await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
}

// AC: TM-10.5
#[tokio::test]
async fn tm_10_5_a_claim_that_cannot_be_read_changes_nothing_and_a_missing_one_is_no_group() {
    let team = FilledTeam::start("unclear").await;
    team.take("designers", "member").await;
    team.take("leads", "admin").await;
    team.sign_in(&["designers"]).await;
    for claims in [
        json!({ "groups": 7 }),
        json!({ "groups": ["leads", 7] }),
        json!({ "groups": { "leads": true } }),
        json!({ "_claim_names": { "groups": "src1" }, "_claim_sources": { "src1": {} } }),
    ] {
        let answer = team.sign_in_with(claims.clone()).await;
        assert_eq!(answer.status, StatusCode::SEE_OTHER, "{claims}");
        assert!(starts_session(&answer), "{claims}");
        let membership = team.membership().await;
        assert_eq!(
            membership.as_deref(),
            Some("member by provider"),
            "{claims}"
        );
    }
    let answer = team.sign_in_with(json!({})).await;
    assert_eq!(answer.status, StatusCode::SEE_OTHER);
    assert_eq!(team.membership().await, None);
}

// AC: TM-10.3, TM-08.6
#[tokio::test]
async fn tm_10_3_disconnecting_ends_the_memberships_from_the_provider_only() {
    let team = FilledTeam::start("disconnect").await;
    team.take("designers", "member").await;
    let own_team = team
        .member_sends(Method::POST, "/api/teams", json!({ "name": "Library" }))
        .await;
    let own_team_id = own_team.json()["id"].as_str().expect("an id").to_owned();
    team.sign_in(&["designers"]).await;
    let account = team
        .member_sends(Method::GET, "/api/account", json!({}))
        .await;
    assert_eq!(
        account.json()["user"]["teams_from_provider"],
        json!(["Shop"])
    );
    clear_audit_events(&team.server.people.database).await;

    let body = json!({ "current_password": valid_password() });
    let disconnected = team.member_sends(Method::POST, DISCONNECT_PATH, body).await;
    assert_eq!(disconnected.status, StatusCode::NO_CONTENT);
    assert_eq!(team.membership().await, None);
    let own = team.membership_of(MEMBER_USER_ID, &own_team_id).await;
    assert_eq!(own.as_deref(), Some("owner by hand"));
    let role = json!({ "role": { "old": "member", "new": null }, "way": "provider" });
    assert_eq!(
        stored_events(&team.server.people.database).await,
        [
            member_event(AuditKind::MemberLeft, &team.team_id, MEMBER_USER_ID, role),
            member_event(
                AuditKind::ProviderDisconnected,
                "",
                MEMBER_USER_ID,
                json!({})
            ),
        ]
    );
    let account = team
        .member_sends(Method::GET, "/api/account", json!({}))
        .await;
    assert_eq!(account.json()["user"]["teams_from_provider"], json!([]));
}

// AC: TM-08.4, TM-08.6
#[tokio::test]
async fn tm_08_6_a_sign_in_that_found_its_account_before_a_disconnect_starts_no_session() {
    let team = FilledTeam::start("disconnected-meanwhile").await;
    team.take("designers", "member").await;
    let browser = team.server.send_to_provider("%2F").await;
    let sessions_before = team.server.session_count().await;
    // What a disconnect holds and does, not done yet: the sign-in still finds the identity.
    let mut disconnecting = team
        .server
        .people
        .database
        .execute_uncommitted(
            "UPDATE users SET updated_at = updated_at WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    disconnecting
        .execute(
            "DELETE FROM external_identities WHERE user_id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    let found = team
        .server
        .state()
        .single_sign_on
        .find_user_by_identity(&team.provider.issuer, CONNECTED_SUBJECT)
        .await
        .expect("the database answers");
    assert!(found.is_some(), "the lookup is before the disconnect");
    let values = ["designers".to_owned()];
    let finish_later = async {
        tokio::time::sleep(Duration::from_millis(300)).await;
        disconnecting.commit().await;
    };
    let (started, ()) = tokio::join!(team.start_session("late", &values), finish_later);
    assert_eq!(started, Ok(false));
    assert_eq!(team.server.session_count().await, sessions_before);
    assert_eq!(team.membership().await, None);

    let claims = json!({ "groups": ["designers"] });
    let refused = team
        .server
        .come_back_with_claims(&team.provider, &browser, &claims)
        .await;
    assert_error(&refused, StatusCode::FORBIDDEN, "no_account", "afterwards");
}

// AC: TM-10.2, TM-10.3
#[tokio::test]
async fn tm_10_3_sign_ins_and_changes_of_a_team_at_once_wait_for_each_other() {
    let team = FilledTeam::start("at-once").await;
    let other_team_id = team.create_team("Library").await;
    team.take("designers", "member").await;
    team.take("leads", "admin").await;
    let library = format!("/api/teams/{other_team_id}/claim-values");
    let body = json!({ "value": "leads", "role": "member" });
    let added = team.owner_sends(Method::POST, &library, body).await;
    assert_eq!(added.status, StatusCode::CREATED);
    let designers = ["designers".to_owned()];
    let leads = ["leads".to_owned()];
    for round in 0..8 {
        let [one, other] = ["one", "other"].map(|name| format!("{name}-{round}"));
        let member_path = team.member_path();
        let (first, second, changed) = tokio::join!(
            team.start_session(&one, &designers),
            team.start_session(&other, &leads),
            team.owner_sends(Method::DELETE, &member_path, json!({})),
        );
        assert_eq!([first, second], [Ok(true), Ok(true)], "round {round}");
        assert!(
            [StatusCode::CONFLICT, StatusCode::NOT_FOUND].contains(&changed.status),
            "round {round}: {}",
            changed.status
        );
        // What the later of the two said holds in both teams.
        let memberships = (
            team.membership().await,
            team.membership_of(MEMBER_USER_ID, &other_team_id).await,
        );
        let expected = [
            (Some("member by provider".to_owned()), None),
            (
                Some("admin by provider".to_owned()),
                Some("member by provider".to_owned()),
            ),
        ];
        assert!(expected.contains(&memberships), "{memberships:?}");
    }

    // The team or the account goes at the same moment.
    let shop = team.path("");
    let (started, deleted) = tokio::join!(
        team.start_session("team-goes", &leads),
        team.owner_sends(Method::DELETE, &shop, json!({ "confirmation": "Shop" })),
    );
    assert_eq!(started, Ok(true));
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let body = json!({ "password": valid_password(), "confirmation": MEMBER_EMAIL });
    let (started, deleted) = tokio::join!(
        team.start_session("account-goes", &designers),
        team.member_sends(Method::DELETE, "/api/account", body),
    );
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let is_expected = [Ok(true), Err("invalid_credentials".to_owned())].contains(&started);
    assert!(is_expected, "{started:?}");
    let sql = "SELECT COUNT(*) FROM team_members WHERE user_id = ?";
    assert_eq!(team.count(sql).await, 0);
}

// AC: SV-12.2, SV-12.4
#[tokio::test]
async fn sv_12_4_a_sign_in_whose_team_event_fails_starts_nothing() {
    let team = FilledTeam::start("event-fails").await;
    team.take("designers", "member").await;
    let sessions_before = team.server.session_count().await;
    let browser = team.server.send_to_provider("%2F").await;
    hide_audit_events(&team.server.people.database).await;
    let claims = json!({ "groups": ["designers"] });
    let failed = team
        .server
        .come_back_with_claims(&team.provider, &browser, &claims)
        .await;
    assert_eq!(failed.status, StatusCode::INTERNAL_SERVER_ERROR);
    assert_eq!(team.membership().await, None);
    assert_eq!(team.server.session_count().await, sessions_before);
}

// AC: RT-04.3
#[tokio::test]
async fn rt_04_3_a_sign_in_that_changes_a_membership_tells_the_connections_of_the_person() {
    let team = FilledTeam::start("tells").await;
    team.take("designers", "member").await;
    let access_changes = &team.server.people.access_changes;
    for (groups, membership) in [
        (&["designers"][..], Some("member by provider")),
        (&[], None),
    ] {
        access_changes.take();
        team.sign_in(groups).await;
        assert_eq!(team.membership().await.as_deref(), membership);
        assert_eq!(
            access_changes.take(),
            [AccessChange::OfPerson(MEMBER_USER_ID.to_owned())],
            "{groups:?}"
        );
    }
}

// AC: AP-01.6
#[tokio::test]
async fn ap_01_6_a_sign_in_that_ends_the_membership_ends_the_api_tokens_for_the_team() {
    let team = FilledTeam::start("api-tokens").await;
    team.take("designers", "member").await;
    team.sign_in(&["designers"]).await;
    let store = team.server.state().api_tokens;
    let token = ApiToken::generate().expect("the system gives random bytes");
    let now = fixed_now();
    let new_token = NewApiToken {
        id: "0193b8a0-0000-7000-8000-000000000901".to_owned(),
        token_hash: token.hash(),
        last_characters: token.last_characters().to_owned(),
        name: "Schema script".to_owned(),
        user_id: MEMBER_USER_ID.to_owned(),
        team_id: Some(team.team_id.clone()),
        scope: ApiTokenScope::Read,
        created_at: now,
        expires_at: now + time::Duration::days(90),
    };
    store
        .store_api_token(new_token, AuditSource::by_user(MEMBER_USER_ID, now))
        .await
        .expect("the token is stored");

    for (groups, is_kept, case) in [
        (&["designers"][..], true, "still in the group"),
        (&[][..], false, "out of the group"),
        (&["designers"][..], false, "in it again"),
    ] {
        team.sign_in(groups).await;
        let found = store
            .find_api_token(&token.hash())
            .await
            .expect("the tokens are readable");
        assert_eq!(found.is_some(), is_kept, "{case}");
    }
}
