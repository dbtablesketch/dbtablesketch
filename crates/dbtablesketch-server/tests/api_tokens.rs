//! Making, listing and revoking API tokens over `/api` (AP-01.1, AP-01.2, AP-01.7), over the real
//! router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).
//! What the store keeps and what ends a token is tested in `api_token_store.rs`. No assertion message
//! prints a token, its hash or a password.

mod common;

use axum::http::header::CACHE_CONTROL;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::api_tokens::api_token::ApiToken;
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::auth::sign_in_limit::FAILED_SIGN_INS_PER_EMAIL;
use serde_json::{Value, json};
use time::Duration;
use time::format_description::well_known::Rfc3339;

use common::audit_log::{event_by, hide_audit_events, member_event, stored_events};
use common::mailing_server::MailingServer;
use common::sharing_server::{Answer, MEMBER_EMAIL, OWNER_NAME};
use common::team_server::{MEMBER_USER_ID, MISSING_TEAM_ID, TEAM_NAME, TeamServer};
use common::{fixed_now, test_password, valid_password};

const TOKENS_PATH: &str = "/api/account/tokens";

/// The time in 90 days, when the tokens of [`token_body`] expire.
const IN_90_DAYS: &str = "2027-03-13T09:30:00Z";

fn wrong_password() -> String {
    test_password("tin lantern ", 2)
}

/// A request that makes a token for reading, for a team or for the person's own diagrams.
fn token_body(team_id: Option<&str>) -> Value {
    json!({
        "name": "Schema script",
        "team_id": team_id,
        "scope": "read",
        "expires_in_days": 90,
        "current_password": valid_password(),
    })
}

/// The body with this field changed.
fn with_field(mut body: Value, field: &str, value: Value) -> Value {
    body[field] = value;
    body
}

async fn member_makes(team_server: &TeamServer, body: &Value) -> Answer {
    team_server
        .member_sends(Method::POST, TOKENS_PATH, Some(&body.to_string()))
        .await
}

/// The id of a token that was made with this answer.
fn made_id(made: &Answer) -> String {
    assert_eq!(made.status, StatusCode::CREATED);
    made.json()["id"]
        .as_str()
        .expect("a token has an id")
        .to_owned()
}

async fn member_makes_one(team_server: &TeamServer, team_id: Option<&str>) -> String {
    made_id(&member_makes(team_server, &token_body(team_id)).await)
}

async fn owner_makes_one(team_server: &TeamServer, team_id: Option<&str>) -> String {
    let body = token_body(team_id).to_string();
    made_id(
        &team_server
            .owner_sends(Method::POST, TOKENS_PATH, Some(&body))
            .await,
    )
}

async fn token_count(team_server: &TeamServer) -> i64 {
    team_server
        .server
        .database
        .count("SELECT COUNT(*) FROM api_tokens", &[])
        .await
}

/// A server whose other user is a member of the team.
async fn start_with_member(test_name: &str) -> TeamServer {
    let team_server = TeamServer::start(&format!("api-tokens-{test_name}")).await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server
}

fn own_path(token_id: &str) -> String {
    format!("{TOKENS_PATH}/{token_id}")
}

fn assert_refused(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}

// AC: AP-01.1, AP-01.2
#[tokio::test]
async fn ap_01_1_a_person_makes_a_token_for_their_own_diagrams_or_for_a_team() {
    let team_server = start_with_member("made").await;
    let team_id = team_server.team_id.clone();
    for (place, scope, days) in [
        (Value::Null, "read", 30),
        (json!(team_id), "read_write", 90),
        (json!(team_id), "read", 365),
        (Value::Null, "read_write", 730),
    ] {
        let case = format!("{scope} for {days} days");
        let mut body = token_body(None);
        body["name"] = json!("  Schema script ");
        body["team_id"] = place.clone();
        body["scope"] = json!(scope);
        body["expires_in_days"] = json!(days);
        let made = member_makes(&team_server, &body).await;
        assert_eq!(made.status, StatusCode::CREATED, "{case}");
        assert_eq!(made.header(CACHE_CONTROL), Some("no-store"), "{case}");

        let mut answered = made.json();
        let fields = answered.as_object_mut().expect("the answer is an object");
        let token = fields.remove("token").expect("the answer has the token");
        let token = ApiToken::parse(token.as_str().expect("a token is text"))
            .expect("the token has its form");
        let expires_at = (fixed_now() + Duration::days(days))
            .format(&Rfc3339)
            .expect("the time is written");
        let expected = json!({
            "id": answered["id"],
            "name": "Schema script",
            "team_id": place,
            "scope": scope,
            "last_characters": token.last_characters(),
            "created_at": "2026-12-13T09:30:00Z",
            "expires_at": expires_at,
            "last_used_at": null,
        });
        assert_eq!(answered, expected, "{case}");

        let found = team_server
            .server
            .state()
            .api_tokens
            .find_api_token(&token.hash())
            .await
            .expect("the tokens are readable")
            .expect("the token is stored by its hash");
        assert_eq!(found.person.id, MEMBER_USER_ID, "{case}");
        assert!(answered["id"] == json!(found.token.id), "{case}");

        // The list has the same without the token.
        let listed = team_server
            .member_sends(Method::GET, TOKENS_PATH, None)
            .await;
        assert_eq!(listed.status, StatusCode::OK, "{case}");
        let listed = listed.json();
        let listed = listed.as_array().expect("the list is an array");
        assert!(listed.contains(&expected), "{case}");
    }
    assert_eq!(token_count(&team_server).await, 4);
    let of_owner = team_server
        .owner_sends(Method::GET, TOKENS_PATH, None)
        .await;
    assert_eq!(of_owner.json(), json!([]), "another person's list");
}

// AC: AP-01.1
#[tokio::test]
async fn ap_01_1_a_wrong_value_is_answered_with_its_field_and_stores_nothing() {
    let team_server = start_with_member("fields").await;
    let contents_before = team_server.server.database.contents().await;
    // A wrong password with each, which would be answered if the fields came after it.
    let good_fields = with_field(
        token_body(None),
        "current_password",
        json!(wrong_password()),
    );
    let cases = [
        ("name", json!(""), "name_required"),
        ("name", json!("  "), "name_required"),
        ("name", json!(null), "name_required"),
        ("name", json!(7), "name_required"),
        ("name", json!("n".repeat(101)), "name_too_long"),
        ("team_id", json!(7), "team_id_invalid"),
        ("team_id", json!(["shop"]), "team_id_invalid"),
        ("scope", json!("write"), "scope_invalid"),
        ("scope", json!("READ"), "scope_invalid"),
        ("scope", json!(null), "scope_invalid"),
        ("expires_in_days", json!(0), "expiry_invalid"),
        ("expires_in_days", json!(31), "expiry_invalid"),
        ("expires_in_days", json!(-30), "expiry_invalid"),
        ("expires_in_days", json!(30.5), "expiry_invalid"),
        ("expires_in_days", json!("30"), "expiry_invalid"),
        ("expires_in_days", json!(null), "expiry_invalid"),
    ];
    assert!(
        cases.len() > FAILED_SIGN_INS_PER_EMAIL,
        "enough to be locked out by, if they were counted"
    );
    for (field, value, code) in cases {
        let case = format!("{field}: {value}");
        let body = with_field(good_fields.clone(), field, value);
        let refused = member_makes(&team_server, &body).await;
        assert_refused(
            &refused,
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_fields",
            &case,
        );
        let answered = refused.json();
        let fields = answered["error"]["fields"]
            .as_array()
            .expect("the answer names the fields");
        assert_eq!(fields.len(), 1, "{case}");
        assert_eq!(fields[0]["field"], field, "{case}");
        assert_eq!(fields[0]["code"], code, "{case}");
    }

    let all_wrong = json!({ "name": "", "team_id": 1, "scope": "", "expires_in_days": 1 });
    let refused = member_makes(&team_server, &all_wrong).await.json();
    let fields = refused["error"]["fields"]
        .as_array()
        .expect("the answer names the fields");
    let names: Vec<&str> = fields
        .iter()
        .filter_map(|field| field["field"].as_str())
        .collect();
    assert_eq!(names, ["name", "team_id", "scope", "expires_in_days"]);

    // A field that is not there at all is a body of another form: a forgotten team never makes a
    // token for something else.
    for field in ["name", "team_id", "scope", "expires_in_days"] {
        let mut body = token_body(None);
        body.as_object_mut()
            .expect("the body is an object")
            .remove(field);
        let refused = member_makes(&team_server, &body).await;
        assert_refused(&refused, StatusCode::BAD_REQUEST, "invalid_json", field);
    }
    assert!(team_server.server.database.contents().await == contents_before);
    member_makes_one(&team_server, None).await;
}

// AC: AP-01.1
#[tokio::test]
async fn ap_01_1_a_wrong_password_and_a_team_of_others_store_nothing() {
    let team_server = TeamServer::start("api-tokens-refused").await;
    let contents_before = team_server.server.database.contents().await;
    let unprocessable = StatusCode::UNPROCESSABLE_ENTITY;
    for password in [json!(wrong_password()), json!(""), json!(null)] {
        let body = with_field(token_body(None), "current_password", password);
        let refused = member_makes(&team_server, &body).await;
        assert_refused(&refused, unprocessable, "wrong_password", "the password");
    }
    // The member is not in the team here, and it answers as one that does not exist.
    let outside = member_makes(&team_server, &token_body(Some(&team_server.team_id))).await;
    assert_refused(&outside, StatusCode::NOT_FOUND, "not_found", "outside");
    let missing = member_makes(&team_server, &token_body(Some(MISSING_TEAM_ID))).await;
    assert_eq!(outside, missing);
    let signed_out = team_server
        .server
        .send(
            Method::POST,
            TOKENS_PATH,
            Some(&token_body(None).to_string()),
            None,
        )
        .await;
    assert_refused(
        &signed_out,
        StatusCode::UNAUTHORIZED,
        "unauthenticated",
        "signed out",
    );
    assert!(team_server.server.database.contents().await == contents_before);
}

// AC: AP-01.1, AC-01.7
#[tokio::test]
async fn ap_01_1_wrong_passwords_count_as_failed_sign_ins() {
    let team_server = start_with_member("limit").await;
    let wrong = with_field(
        token_body(None),
        "current_password",
        json!(wrong_password()),
    );
    for _ in 0..FAILED_SIGN_INS_PER_EMAIL {
        let refused = member_makes(&team_server, &wrong).await;
        assert_eq!(refused.error_code(), "wrong_password");
    }
    let locked = member_makes(&team_server, &token_body(None)).await;
    assert_refused(
        &locked,
        StatusCode::TOO_MANY_REQUESTS,
        "too_many_sign_ins",
        "the right password after too many wrong ones",
    );
    assert_eq!(token_count(&team_server).await, 0);
}

// AC: AP-01.1, TM-08.9
#[tokio::test]
async fn ap_01_1_an_account_without_a_password_needs_a_sign_in_from_the_last_minutes() {
    let team_server = start_with_member("provider").await;
    team_server
        .change(
            "UPDATE users SET password_hash = NULL WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    let mut body = token_body(None);
    body.as_object_mut()
        .expect("the body is an object")
        .remove("current_password");
    let refused = member_makes(&team_server, &body).await;
    assert_refused(&refused, StatusCode::FORBIDDEN, "sign_in_again", "never");
    for (minutes_ago, is_made) in [(5, false), (4, true)] {
        let signed_in_at = (fixed_now() - Duration::minutes(minutes_ago))
            .format(&Rfc3339)
            .expect("the time is written");
        team_server
            .change(
                "UPDATE sessions SET signed_in_again_at = ? WHERE user_id = ?",
                &[&signed_in_at, MEMBER_USER_ID],
            )
            .await;
        let answer = member_makes(&team_server, &body).await;
        assert_eq!(
            answer.status == StatusCode::CREATED,
            is_made,
            "{minutes_ago} minutes ago"
        );
        let expected_count = i64::from(is_made);
        assert_eq!(token_count(&team_server).await, expected_count);
    }
}

// AC: AP-01.7
#[tokio::test]
async fn ap_01_7_a_person_revokes_their_own_token_and_nobody_elses() {
    let team_server = start_with_member("own").await;
    let team_id = Some(team_server.team_id.as_str());
    let personal_id = member_makes_one(&team_server, None).await;
    let team_token_id = member_makes_one(&team_server, team_id).await;
    let owner_token_id = owner_makes_one(&team_server, team_id).await;

    let of_owner = team_server
        .member_sends(Method::DELETE, &own_path(&owner_token_id), None)
        .await;
    assert_refused(&of_owner, StatusCode::NOT_FOUND, "not_found", "the owner's");
    let missing = team_server
        .member_sends(Method::DELETE, &own_path("some-token"), None)
        .await;
    assert_eq!(of_owner, missing);
    // Not even an owner of the team by this path, though they may by the team's.
    let by_owner = team_server
        .owner_sends(Method::DELETE, &own_path(&team_token_id), None)
        .await;
    assert_eq!(by_owner, missing);
    assert_eq!(token_count(&team_server).await, 3);

    for token_id in [&personal_id, &team_token_id] {
        let revoked = team_server
            .member_sends(Method::DELETE, &own_path(token_id), None)
            .await;
        assert_eq!(revoked.status, StatusCode::NO_CONTENT);
        let again = team_server
            .member_sends(Method::DELETE, &own_path(token_id), None)
            .await;
        assert_eq!(again, missing, "revoked again");
    }
    let listed = team_server
        .member_sends(Method::GET, TOKENS_PATH, None)
        .await;
    assert_eq!(listed.json(), json!([]));
    assert_eq!(token_count(&team_server).await, 1, "the owner's stays");
}

// AC: AP-01.7
#[tokio::test]
async fn ap_01_7_owners_and_admins_see_and_revoke_the_tokens_of_their_team() {
    let team_server = start_with_member("team").await;
    let team_id = Some(team_server.team_id.as_str());
    let personal_id = owner_makes_one(&team_server, None).await;
    let owner_token_id = owner_makes_one(&team_server, team_id).await;
    let member_token_id = member_makes_one(&team_server, team_id).await;
    let list_path = team_server.team_path("/tokens");
    let owner_token_path = team_server.team_path(&format!("/tokens/{owner_token_id}"));

    // A member sees their own at `/api/account/tokens` alone.
    for (method, path) in [
        (Method::GET, &list_path),
        (Method::DELETE, &owner_token_path),
    ] {
        let refused = team_server.member_sends(method, path, None).await;
        assert_refused(&refused, StatusCode::FORBIDDEN, "forbidden", "a member");
    }
    team_server.set_role(MEMBER_USER_ID, "admin").await;
    // Writing the role anew ended the member's token with the membership.
    assert_eq!(token_count(&team_server).await, 2, "{member_token_id}");
    let member_token_id = member_makes_one(&team_server, team_id).await;

    let by_admin = team_server
        .member_sends(Method::GET, &list_path, None)
        .await;
    assert_eq!(by_admin.status, StatusCode::OK);
    let by_owner = team_server.owner_sends(Method::GET, &list_path, None).await;
    assert_eq!(by_admin.json(), by_owner.json());
    let listed = by_admin.json();
    let listed = listed.as_array().expect("the list is an array");
    let mut people: Vec<(&str, &Value)> = listed
        .iter()
        .map(|token| (token["id"].as_str().expect("an id"), &token["person"]))
        .collect();
    people.sort_by_key(|(token_id, _)| *token_id != owner_token_id);
    let owner = json!({ "id": team_server.owner_user_id, "name": OWNER_NAME });
    let member = json!({ "id": MEMBER_USER_ID, "name": "Grace Hopper" });
    assert_eq!(
        people,
        [
            (owner_token_id.as_str(), &owner),
            (member_token_id.as_str(), &member)
        ]
    );
    for token in listed {
        assert!(token.get("token").is_none(), "no list has a token");
        assert_eq!(token["team_id"], json!(team_server.team_id));
        assert_eq!(token["expires_at"], IN_90_DAYS);
    }

    let personal_path = team_server.team_path(&format!("/tokens/{personal_id}"));
    let personal = team_server
        .owner_sends(Method::DELETE, &personal_path, None)
        .await;
    assert_refused(
        &personal,
        StatusCode::NOT_FOUND,
        "not_found",
        "one that does not open the team",
    );
    let revoked = team_server
        .member_sends(Method::DELETE, &owner_token_path, None)
        .await;
    assert_eq!(revoked.status, StatusCode::NO_CONTENT);
    assert_eq!(token_count(&team_server).await, 2);
}

// AC: AP-01.7, SV-12.1
#[tokio::test]
async fn ap_01_7_making_and_revoking_writes_an_event_in_the_log_of_the_place() {
    let team_server = start_with_member("events").await;
    let database = &team_server.server.database;
    let team_id = team_server.team_id.as_str();
    let details = json!({
        "user_id": MEMBER_USER_ID,
        "api_token": {
            "name": "Schema script",
            "scope": "read",
            "expires_at": IN_90_DAYS,
        },
    });
    let event = |kind, token_id: &str| member_event(kind, team_id, token_id, details.clone());

    let personal_id = member_makes_one(&team_server, None).await;
    let team_token_id = member_makes_one(&team_server, Some(team_id)).await;
    let other_token_id = member_makes_one(&team_server, Some(team_id)).await;
    let mut made_team_events = [&team_token_id, &other_token_id]
        .map(|token_id| event(AuditKind::ApiTokenCreated, token_id));
    made_team_events.sort_by(|one, other| one.subject_id.cmp(&other.subject_id));
    let [first_event, second_event] = made_team_events;
    assert_eq!(
        stored_events(database).await,
        [
            event(AuditKind::AccountApiTokenCreated, &personal_id),
            first_event,
            second_event,
        ]
    );

    common::audit_log::clear_audit_events(database).await;
    for token_id in [&personal_id, &team_token_id] {
        let revoked = team_server
            .member_sends(Method::DELETE, &own_path(token_id), None)
            .await;
        assert_eq!(revoked.status, StatusCode::NO_CONTENT);
    }
    assert_eq!(
        stored_events(database).await,
        [
            event(AuditKind::AccountApiTokenRevoked, &personal_id),
            event(AuditKind::ApiTokenRevoked, &team_token_id),
        ]
    );

    // By the owner it names whom the token acted for.
    common::audit_log::clear_audit_events(database).await;
    let path = team_server.team_path(&format!("/tokens/{other_token_id}"));
    let revoked = team_server.owner_sends(Method::DELETE, &path, None).await;
    assert_eq!(revoked.status, StatusCode::NO_CONTENT);
    let expected_event = event_by(
        &team_server.owner_user_id,
        AuditKind::ApiTokenRevoked,
        team_id,
        &other_token_id,
        details.clone(),
    );
    assert_eq!(stored_events(database).await, [expected_event]);

    // The team's owner reads it so.
    let page = team_server
        .owner_sends(Method::GET, &team_server.team_path("/audit"), None)
        .await;
    let read = common::audit_log::event_of_kind(&page.json(), AuditKind::ApiTokenRevoked);
    assert_eq!(
        read["subject"],
        json!({
            "type": "api_token",
            "id": other_token_id,
            "name": null,
            "is_deleted": false,
        })
    );
    assert_eq!(read["concerned_person"]["name"], "Grace Hopper");
    assert_eq!(read["details"], details);
}

// AC: AP-01.7, SV-12.4
#[tokio::test]
async fn ap_01_7_without_its_event_no_token_is_made_or_revoked() {
    let team_server = start_with_member("no-event").await;
    let team_id = Some(team_server.team_id.as_str());
    let personal_id = member_makes_one(&team_server, None).await;
    let team_token_id = member_makes_one(&team_server, team_id).await;
    let database = &team_server.server.database;
    hide_audit_events(database).await;
    let contents_before = database.contents().await;
    for body in [token_body(None), token_body(team_id)] {
        let failed = member_makes(&team_server, &body).await;
        assert_eq!(failed.status, StatusCode::INTERNAL_SERVER_ERROR);
    }
    for token_id in [&personal_id, &team_token_id] {
        let failed = team_server
            .member_sends(Method::DELETE, &own_path(token_id), None)
            .await;
        assert_eq!(failed.status, StatusCode::INTERNAL_SERVER_ERROR);
    }
    assert!(database.contents().await == contents_before);
}

// AC: AP-01.7
#[tokio::test]
async fn ap_01_7_a_team_can_go_while_its_tokens_are_made_and_revoked() {
    let team_server = start_with_member("team-goes").await;
    let team_id = team_server.team_id.as_str();
    let token_id = member_makes_one(&team_server, Some(team_id)).await;
    let holding = team_server
        .server
        .database
        .execute_uncommitted("UPDATE teams SET name = name WHERE id = ?", &[team_id])
        .await;
    let let_go_later = async {
        team_server.server.database.wait_for_waiting_writes(3).await;
        holding.commit().await;
    };
    let team_path = team_server.team_path("");
    let confirmation = json!({ "confirmation": TEAM_NAME }).to_string();
    let new_body = token_body(Some(team_id));
    let token_path = own_path(&token_id);
    let (deleted, made, revoked, ()) = tokio::join!(
        team_server.owner_sends(Method::DELETE, &team_path, Some(&confirmation)),
        member_makes(&team_server, &new_body),
        team_server.member_sends(Method::DELETE, &token_path, None),
        let_go_later
    );
    // Whichever came first, none of them fails or waits for ever, and no token outlives the team.
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert!([StatusCode::CREATED, StatusCode::NOT_FOUND].contains(&made.status));
    assert!([StatusCode::NO_CONTENT, StatusCode::NOT_FOUND].contains(&revoked.status));
    assert_eq!(token_count(&team_server).await, 0);
}

// AC: AP-01.7, AC-06.7
#[tokio::test]
async fn ap_01_7_making_a_token_sends_a_notice_and_a_refusal_none() {
    let mailing = MailingServer::start("api-token-notice").await;
    let member_token = mailing.server.people.member_token.clone();
    let refused_bodies = [
        with_field(token_body(None), "scope", json!("write")),
        with_field(
            token_body(None),
            "current_password",
            json!(wrong_password()),
        ),
        token_body(Some(MISSING_TEAM_ID)),
    ];
    for body in refused_bodies {
        let refused = mailing
            .send(Method::POST, TOKENS_PATH, Some(body), Some(&member_token))
            .await;
        assert!(refused.status.is_client_error());
    }
    assert!(mailing.mails().is_empty(), "a refusal sends no mail");

    let made = mailing
        .send(
            Method::POST,
            TOKENS_PATH,
            Some(token_body(None)),
            Some(&member_token),
        )
        .await;
    let token_id = made_id(&made);
    let mails = mailing.mails();
    assert_eq!(mails.len(), 1);
    assert!(mails[0].recipients == [MEMBER_EMAIL], "the recipient");
    let text = mails[0].part("text/plain");
    assert!(text.contains("An API token was made for your DBTableSketch account"));
    assert!(text.contains("https://diagrams.example.com"));
    assert!(!text.contains("dbts_pat_"), "it holds no token");
    assert!(!mails[0].content.contains("List-Unsubscribe"));

    let revoked = mailing
        .send(
            Method::DELETE,
            &own_path(&token_id),
            None,
            Some(&member_token),
        )
        .await;
    assert_eq!(revoked.status, StatusCode::NO_CONTENT);
    assert_eq!(mailing.mails().len(), 1, "revoking sends none");
}
