//! `GET /v1/proposals/{proposal_id}` (AP-07.4, AP-07.5, PR-06.1), over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::header::{HOST, HeaderValue};
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::proposals::repository::PROPOSAL_NOT_FOUND_MESSAGE;
use serde_json::{Value, json};
use time::Duration;

use common::diagram_requests::MISSING_DIAGRAM_ID;
use common::fixed_now;
use common::sharing_server::{LIBRARY_ID, OWNER_EMAIL, OWNER_NAME, SharingServer, answer_of};
use common::team_server::{MEMBER_USER_ID, TeamServer, grant_path};
use common::v1_proposals::{
    EXAMPLE_PROPOSAL_ID, add_example_proposal, decline, proposal_body, proposal_of, proposal_path,
    send_proposal,
};
use common::v1_requests::{make_api_token, v1_get, v1_request};

/// The fields of every answer, in the order of the alphabet.
const FIELD_NAMES: [&str; 13] = [
    "applied_revision",
    "applied_version_id",
    "closed_at",
    "counts",
    "created_at",
    "decline_reason",
    "diagram_id",
    "expires_at",
    "id",
    "message",
    "state",
    "title",
    "url",
];

/// Reads the proposal, and checks that the answer has every field and no person.
async fn read(server: &SharingServer, token: &str, proposal: &Value) -> Value {
    let path = proposal_path(proposal["id"].as_str().expect("a proposal has an id"));
    let answer = v1_get(server, &path, Some(token)).await;
    assert_eq!(answer.status, StatusCode::OK);
    let text = String::from_utf8_lossy(&answer.body);
    for person in [OWNER_NAME, OWNER_EMAIL, "sent_by", "closed_by"] {
        assert!(!text.contains(person), "{person}: {text}");
    }
    let data = answer.json()["data"].clone();
    let mut names: Vec<&String> = data.as_object().expect("an object").keys().collect();
    names.sort_unstable();
    assert_eq!(names, FIELD_NAMES);
    data
}

// AC: AP-07.4, PR-06.1
#[tokio::test]
async fn ap_07_4_a_proposal_has_the_same_fields_in_every_state() {
    let server = SharingServer::start("v1-proposal-states").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let send = async || proposal_of(&send_proposal(&server, &made.token, &proposal_body()).await);
    let [open, declined, applied] = [send().await, send().await, send().await];
    assert_eq!(read(&server, &made.token, &open).await, open);

    server.clock.set(fixed_now() + Duration::days(1));
    decline(&server, &declined, Some("Not this year.")).await;
    let mut expected = declined.clone();
    expected["state"] = json!("declined");
    expected["closed_at"] = json!("2026-12-14T09:30:00Z");
    expected["decline_reason"] = json!("Not this year.");
    assert_eq!(read(&server, &made.token, &declined).await, expected);

    let version_id = server.tag_version("Before", "", 1).await;
    let applied_id = applied["id"].as_str().expect("an id");
    server
        .database
        .execute(
            "UPDATE proposals SET state = 'applied', closed_at = '2026-12-14T09:30:00Z', \
             applied_revision = 2, applied_version_id = ? WHERE id = ?",
            &[&version_id, applied_id],
        )
        .await;
    let mut expected = applied.clone();
    expected["state"] = json!("applied");
    expected["closed_at"] = json!("2026-12-14T09:30:00Z");
    expected["applied_revision"] = json!(2);
    expected["applied_version_id"] = json!(version_id);
    assert_eq!(read(&server, &made.token, &applied).await, expected);

    // To the second, and without anything that has to run first.
    let expires_at = fixed_now() + Duration::days(30);
    server.clock.set(expires_at - Duration::seconds(1));
    assert_eq!(read(&server, &made.token, &open).await, open);
    server.clock.set(expires_at);
    let mut expected = open.clone();
    expected["state"] = json!("expired");
    assert_eq!(read(&server, &made.token, &open).await, expected);
    // A decision stays what it was.
    let still_declined = read(&server, &made.token, &declined).await;
    assert_eq!(still_declined["state"], "declined");
}

// AC: AP-07.4
#[tokio::test]
async fn ap_07_4_the_address_is_the_servers_own_and_never_the_requests() {
    let server = SharingServer::start("v1-proposal-address").await;
    add_example_proposal(&server).await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let page = format!("/d/{LIBRARY_ID}?proposal={EXAMPLE_PROPOSAL_ID}");
    for (public_url, expected) in [
        (None, page.clone()),
        (
            Some("https://diagrams.example.com/".to_owned()),
            format!("https://diagrams.example.com{page}"),
        ),
    ] {
        let path = proposal_path(EXAMPLE_PROPOSAL_ID);
        let mut request = v1_request(Method::GET, &path, Some(&made.token));
        let other_host = HeaderValue::from_static("elsewhere.example.org");
        request.headers_mut().insert(HOST, other_host);
        let answer = answer_of(server.state().with_public_url(public_url), request).await;
        assert_eq!(answer.json()["data"]["url"], json!(expected));
    }
}

// AC: AP-07.5
#[tokio::test]
async fn ap_07_5_what_the_token_cannot_read_is_a_missing_proposal() {
    let team_server = TeamServer::start("v1-proposal-missing").await;
    let server = &team_server.server;
    let team_id = Some(team_server.team_id.as_str());
    team_server.set_role(MEMBER_USER_ID, "member").await;
    add_example_proposal(server).await;
    let session = server.member_token.as_str();
    let personal = make_api_token(server, session, None, "read").await;
    let of_team = make_api_token(server, session, team_id, "read").await;
    let path = proposal_path(EXAMPLE_PROPOSAL_ID);
    let missing_body =
        json!({ "error": { "code": "not_found", "message": PROPOSAL_NOT_FOUND_MESSAGE } });
    let assert_missing = async |token: &str, path: &str, case: &str| {
        let answer = v1_get(server, path, Some(token)).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{case}");
        assert_eq!(answer.json(), missing_body, "{case}");
    };

    assert_missing(&personal.token, &path, "of another person").await;
    team_server.move_library_into_team().await;
    assert_missing(&of_team.token, &path, "without a level").await;
    let grantee = format!("users/{MEMBER_USER_ID}");
    let granted = team_server.owner_grants(&grantee, "view").await;
    assert!(granted.status.is_success());
    let answer = v1_get(server, &path, Some(&of_team.token)).await;
    assert_eq!(answer.status, StatusCode::OK, "view is enough");
    assert_missing(&personal.token, &path, "of another place").await;
    for (unknown_id, case) in [
        (MISSING_DIAGRAM_ID, "unknown"),
        (LIBRARY_ID, "the id of its diagram"),
        ("%00", "an id no database takes"),
        ("%ff", "an id that is no text"),
    ] {
        assert_missing(&of_team.token, &proposal_path(unknown_id), case).await;
    }

    let removed = team_server
        .owner_sends(Method::DELETE, &grant_path(&grantee), None)
        .await;
    assert!(removed.status.is_success());
    assert_missing(&of_team.token, &path, "a level that ended").await;
    let granted = team_server.owner_grants(&grantee, "admin").await;
    assert!(granted.status.is_success());
    server.database.execute("DELETE FROM proposals", &[]).await;
    assert_missing(&of_team.token, &path, "deleted").await;
}
