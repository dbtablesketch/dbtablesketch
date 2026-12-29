//! What one diagram is at `/v1` (AP-03), over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::body::Body;
use axum::http::header::{AUTHORIZATION, HOST};
use axum::http::{Method, Request, StatusCode};
use serde_json::{Value, json};

use common::live_client::{LiveServer, batch_message, rename_diagram};
use common::openapi_answers::assert_described;
use common::sharing_server::{
    LIBRARY_ID, OWNER_EMAIL, OWNER_NAME, SharingServer, answer_of, diagram_path,
};
use common::team_server::{MEMBER_USER_ID, TeamServer};
use common::v1_requests::{assert_v1_answer, make_api_token, v1_get, v1_library_path, v1_request};

/// Every field of the answer, in the order of the alphabet.
const FIELD_NAMES: [&str; 13] = [
    "access",
    "created_at",
    "description",
    "dialect",
    "embed_url",
    "id",
    "name",
    "revision",
    "share_url",
    "table_count",
    "updated_at",
    "url",
    "visibility",
];

const PUBLIC_URL: &str = "https://diagrams.example.com";

async fn read_library(server: &SharingServer, token: &str) -> Value {
    let answer = v1_get(server, &v1_library_path(), Some(token)).await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()["data"].clone()
}

// AC: AP-03.1
#[tokio::test]
async fn ap_03_1_a_diagram_has_these_fields_and_names_nobody() {
    let team_server = TeamServer::start("v1-fields").await;
    let server = &team_server.server;
    let own = make_api_token(server, &server.owner_token, None, "read").await;
    let answered = read_library(server, &own.token).await;
    let mut keys: Vec<&String> = answered.as_object().expect("an object").keys().collect();
    keys.sort_unstable();
    assert_eq!(keys, FIELD_NAMES);
    let listed = server.owner_list_item().await;
    for field in FIELD_NAMES {
        if !field.ends_with("url") {
            assert_eq!(answered[field], listed[field], "{field}");
        }
    }
    assert_eq!(answered["id"], LIBRARY_ID);
    assert_eq!(answered["revision"], 1);
    assert_eq!(answered["table_count"], 7);
    assert_eq!(answered["visibility"], "private");
    assert_eq!(answered["access"], "admin");

    // In the team, with a grant: the level is the person's own, and nobody is named.
    team_server.move_library_into_team().await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.grant_to_member(LIBRARY_ID, "comment").await;
    let team_id = Some(team_server.team_id.as_str());
    let of_team = make_api_token(server, &server.member_token, team_id, "read").await;
    let answered = read_library(server, &of_team.token).await;
    assert_eq!(answered["access"], "comment");
    let text = answered.to_string();
    for hidden in [
        OWNER_NAME,
        OWNER_EMAIL,
        MEMBER_USER_ID,
        &team_server.team_id,
    ] {
        assert!(!text.contains(hidden), "the answer holds {hidden}");
    }
}

// AC: AP-03.1, AP-01.4
#[tokio::test]
async fn ap_03_1_a_diagram_outside_the_tokens_place_is_a_missing_one() {
    let team_server = TeamServer::start("v1-places").await;
    let server = &team_server.server;
    let own = make_api_token(server, &server.owner_token, None, "read").await;
    let team_id = Some(team_server.team_id.as_str());
    let of_team = make_api_token(server, &server.owner_token, team_id, "read").await;

    let unknown = v1_get(server, "/v1/diagrams/some-diagram", Some(&own.token)).await;
    assert_eq!(unknown.status, StatusCode::NOT_FOUND);
    for unreadable_id in ["%00", "%FF", "a%2Fb"] {
        let path = format!("/v1/diagrams/{unreadable_id}");
        let answer = v1_get(server, &path, Some(&own.token)).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{path}");
        assert_eq!(answer.body, unknown.body, "{path}");
    }

    let outside = v1_get(server, &v1_library_path(), Some(&of_team.token)).await;
    assert_eq!(outside.status, StatusCode::NOT_FOUND);
    assert_eq!(outside.body, unknown.body);
    team_server.move_library_into_team().await;
    read_library(server, &of_team.token).await;
    let outside = v1_get(server, &v1_library_path(), Some(&own.token)).await;
    assert_eq!(outside.status, StatusCode::NOT_FOUND);
    assert_eq!(outside.body, unknown.body);
}

// AC: AP-03.2
#[tokio::test]
async fn ap_03_2_addresses_start_with_the_public_url_and_never_with_the_host() {
    let server = SharingServer::start("v1-addresses").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let private = read_library(&server, &made.token).await;
    assert_eq!(private["url"], json!(format!("/d/{LIBRARY_ID}")));
    assert_eq!(private["share_url"], Value::Null);
    assert_eq!(private["embed_url"], Value::Null);

    let share_id = server.make_public().await;
    for (public_url, base) in [
        (None, ""),
        (Some(PUBLIC_URL.to_owned()), PUBLIC_URL),
        (Some(format!("{PUBLIC_URL}/")), PUBLIC_URL),
    ] {
        let request = Request::get(v1_library_path())
            .header(HOST, "elsewhere.example.org")
            .header("x-forwarded-host", "elsewhere.example.org")
            .header(AUTHORIZATION, format!("Bearer {}", made.token))
            .body(Body::empty())
            .expect("the request is valid");
        let state = server.state().with_public_url(public_url);
        let answer = answer_of(state, request).await;
        assert_v1_answer(&answer, base);
        assert_described(&Method::GET, &v1_library_path(), &answer);
        assert_eq!(answer.status, StatusCode::OK);
        let public = answer.json()["data"].clone();
        assert_eq!(public["visibility"], "public");
        assert_eq!(public["url"], json!(format!("{base}/d/{LIBRARY_ID}")));
        assert_eq!(public["share_url"], json!(format!("{base}/s/{share_id}")));
        assert_eq!(
            public["embed_url"],
            json!(format!("{base}/embed/{share_id}"))
        );
    }
}

// AC: AP-03.3
#[tokio::test]
async fn ap_03_3_a_confirmed_batch_is_in_the_next_answer() {
    let live = LiveServer::start("v1").await;
    let owner_token = &live.server.owner_token;
    let made = make_api_token(&live.server, owner_token, None, "read").await;
    let mut owner = live.owner_joins(1).await;
    for number in 1..=3 {
        // Each change at a time of its own, so an old `updated_at` would show.
        live.server
            .clock
            .set(common::fixed_now() + time::Duration::seconds(number));
        let name = format!("Library {number}");
        owner
            .send(batch_message(number, number, rename_diagram(&name)))
            .await;
        let confirmed = owner.receive().await;
        assert_eq!(confirmed["type"], "batch", "{confirmed}");

        let request = v1_request(Method::GET, &v1_library_path(), Some(&made.token));
        let answer = live.send_request(request).await;
        assert_v1_answer(&answer, &name);
        assert_described(&Method::GET, &v1_library_path(), &answer);
        assert_eq!(answer.status, StatusCode::OK);
        let answered = answer.json()["data"].clone();
        let opened = live
            .send(Method::GET, &diagram_path(), None, owner_token)
            .await
            .json();
        assert_eq!(answered["revision"], number + 1);
        assert_eq!(answered["name"], json!(name));
        for field in ["revision", "updated_at"] {
            assert_eq!(answered[field], opened[field], "{field} of {name}");
        }
    }
}
