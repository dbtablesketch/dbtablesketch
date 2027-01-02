//! The entity tags of `/v1` (AP-10.1, AP-10.2), over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a token.

mod common;

use std::collections::{HashMap, HashSet};

use axum::http::header::{ACCEPT, CACHE_CONTROL, CONTENT_TYPE, ETAG, IF_NONE_MATCH};
use axum::http::{HeaderValue, Method, StatusCode};
use serde_json::json;
use time::Duration;

use common::fixed_now;
use common::live_client::{LiveServer, batch_message, rename_diagram};
use common::sharing_server::{Answer, LIBRARY_ID, SharingServer, answer_of, respaced_library};
use common::team_server::{MEMBER_USER_ID, TeamServer, grant_path};
use common::v1_diagrams::{
    EVERY_FIELD_PATH, create_diagram, delete_diagram, read_repository_json, schema_path,
};
use common::v1_proposals::{decline, proposal_body, proposal_of, proposal_path, send_proposal};
use common::v1_requests::{make_api_token, v1_get_holding, v1_library_path, v1_request};

/// The answers that say the same as long as the server is the same.
const REFERENCE_PATHS: [&str; 6] = [
    "/v1/data-types?dialect=mysql",
    "/v1/data-types?dialect=mariadb",
    "/v1/data-types?dialect=postgresql",
    "/v1/data-types?dialect=sqlserver",
    "/v1/data-types?dialect=sqlite",
    "/v1/schema-patch-contract",
];

/// Every answer about the library that has a tag, in each form and level.
fn library_paths() -> Vec<String> {
    let library = v1_library_path();
    [
        "",
        "/schema",
        "/schema?level=simple",
        "/schema?format=markdown",
        "/schema?format=markdown&level=simple",
        "/schema-full",
    ]
    .map(|rest| format!("{library}{rest}"))
    .to_vec()
}

/// Reads a path whose answer can be Markdown, so only its status is looked at.
async fn read(server: &SharingServer, path: &str, token: &str) -> Answer {
    let answer = server
        .send_request(v1_request(Method::GET, path, Some(token)))
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{path}");
    answer
}

fn tag_of(answer: &Answer) -> String {
    let entity_tag = answer.header(ETAG).expect("the answer has an ETag");
    entity_tag.to_owned()
}

/// The tag each of these paths has now.
async fn tags_of(server: &SharingServer, paths: &[String], token: &str) -> HashMap<String, String> {
    let mut tags = HashMap::new();
    for path in paths {
        tags.insert(path.clone(), tag_of(&read(server, path, token).await));
    }
    tags
}

/// The status of a request that holds this tag, whatever the form of its answer.
async fn status_holding(
    server: &SharingServer,
    path: &str,
    token: &str,
    held_tags: &str,
) -> StatusCode {
    let mut request = v1_request(Method::GET, path, Some(token));
    let held_tags = held_tags.parse().expect("the tags are a header");
    request.headers_mut().insert(IF_NONE_MATCH, held_tags);
    server.send_request(request).await.status
}

// AC: AP-10.1
#[tokio::test]
async fn ap_10_1_every_answer_has_a_tag_of_its_own_and_is_304_to_who_holds_it() {
    let server = SharingServer::start("v1-tags").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let token = made.token.as_str();
    let mut paths = library_paths();
    paths.extend(REFERENCE_PATHS.map(str::to_owned));

    let mut tags = HashSet::new();
    for path in &paths {
        let answer = read(&server, path, token).await;
        let entity_tag = tag_of(&answer);
        assert!(entity_tag.starts_with("W/\""), "{path}: {entity_tag}");
        assert_eq!(
            answer.header(CACHE_CONTROL),
            Some("private, no-cache"),
            "{path}"
        );

        let held = v1_get_holding(&server, path, Some(token), &entity_tag).await;
        assert_eq!(held.status, StatusCode::NOT_MODIFIED, "{path}");
        assert!(held.body.is_empty(), "{path}");
        assert_eq!(held.header(CONTENT_TYPE), None, "{path}");
        for name in [ETAG, CACHE_CONTROL] {
            assert_eq!(held.header(&name), answer.header(&name), "{path}: {name}");
        }

        let strong_tag = entity_tag.trim_start_matches("W/");
        for (held_tags, status) in [
            (strong_tag.to_owned(), StatusCode::NOT_MODIFIED),
            (
                format!("\"another\", {entity_tag}"),
                StatusCode::NOT_MODIFIED,
            ),
            ("*".to_owned(), StatusCode::NOT_MODIFIED),
            ("\"another\"".to_owned(), StatusCode::OK),
        ] {
            let answered = status_holding(&server, path, token, &held_tags).await;
            assert_eq!(answered, status, "{path} to {held_tags}");
        }
        tags.insert(entity_tag);
    }
    assert_eq!(tags.len(), paths.len(), "no two answers share a tag");
}

// AC: AP-10.1
#[tokio::test]
async fn ap_10_1_accept_chooses_the_tag_as_it_chooses_the_form() {
    let server = SharingServer::start("v1-tags-accept").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let path = format!("{}/schema", v1_library_path());
    let json_tag = tag_of(&read(&server, &path, &made.token).await);
    let markdown_path = format!("{path}?format=markdown");
    let markdown_tag = tag_of(&read(&server, &markdown_path, &made.token).await);
    for (held_tag, status) in [
        (&json_tag, StatusCode::OK),
        (&markdown_tag, StatusCode::NOT_MODIFIED),
    ] {
        let mut request = v1_request(Method::GET, &path, Some(&made.token));
        let headers = request.headers_mut();
        headers.insert(ACCEPT, HeaderValue::from_static("text/markdown"));
        headers.insert(IF_NONE_MATCH, held_tag.parse().expect("a header"));
        let answer = server.send_request(request).await;
        assert_eq!(answer.status, status);
        assert_eq!(answer.header(ETAG), Some(markdown_tag.as_str()));
    }
}

// AC: AP-10.1
#[tokio::test]
async fn ap_10_1_a_save_changes_the_tag_of_every_answer_about_the_diagram() {
    let server = SharingServer::start("v1-tags-save").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let token = made.token.as_str();
    let paths = library_paths();
    let reference_paths = REFERENCE_PATHS.map(str::to_owned);
    let before = tags_of(&server, &paths, token).await;
    let reference_before = tags_of(&server, &reference_paths, token).await;

    // The clock stands still, and nothing a reader of the schema sees is another.
    server.save(1, &respaced_library()).await;
    for path in &paths {
        let status = status_holding(&server, path, token, &before[path]).await;
        assert_eq!(status, StatusCode::OK, "{path}");
    }
    let after = tags_of(&server, &paths, token).await;
    for path in &paths {
        assert_ne!(after[path], before[path], "{path}");
        let status = status_holding(&server, path, token, &after[path]).await;
        assert_eq!(status, StatusCode::NOT_MODIFIED, "{path}");
    }
    let reference_after = tags_of(&server, &reference_paths, token).await;
    assert_eq!(reference_after, reference_before);
}

// AC: AP-10.1
#[tokio::test]
async fn ap_10_1_a_confirmed_batch_changes_the_tag() {
    let live = LiveServer::start("v1-tags-live").await;
    let made = make_api_token(&live.server, &live.server.owner_token, None, "read").await;
    let mut owner = live.owner_joins(1).await;
    let paths = library_paths();
    let mut held_tags = Vec::new();
    for path in &paths {
        let request = v1_request(Method::GET, path, Some(&made.token));
        held_tags.push(tag_of(&live.send_request(request).await));
    }
    let renamed = batch_message(1, 1, rename_diagram("Library while live"));
    owner.send(renamed).await;
    let confirmed = owner.receive().await;
    assert_eq!(confirmed["type"], "batch", "{confirmed}");
    for (path, held_tag) in paths.iter().zip(&held_tags) {
        let mut request = v1_request(Method::GET, path, Some(&made.token));
        let header = held_tag.parse().expect("a header");
        request.headers_mut().insert(IF_NONE_MATCH, header);
        let answer = live.send_request(request).await;
        assert_eq!(answer.status, StatusCode::OK, "{path}");
        assert_ne!(tag_of(&answer), *held_tag, "{path}");
    }
}

// AC: AP-10.1
#[tokio::test]
async fn ap_10_1_visibility_link_level_and_address_change_the_tag_of_the_diagram() {
    let team_server = TeamServer::start("v1-tags-access").await;
    let server = &team_server.server;
    let team_id = Some(team_server.team_id.as_str());
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.move_library_into_team().await;
    team_server.grant_to_member(LIBRARY_ID, "view").await;
    let made = make_api_token(server, &server.member_token, team_id, "read").await;
    let path = v1_library_path();

    let mut seen_tags = vec![tag_of(&read(server, &path, &made.token).await)];
    for case in ["public", "a new link", "another level", "private"] {
        let changed = match case {
            "a new link" => server.make_new_link().await,
            "another level" => {
                let grantee = format!("users/{MEMBER_USER_ID}");
                team_server.owner_grants(&grantee, "comment").await
            }
            visibility => server.set_visibility(visibility).await,
        };
        assert!(changed.status.is_success(), "{case}");
        let held_tag = seen_tags.last().expect("the first tag");
        let answer = v1_get_holding(server, &path, Some(&made.token), held_tag).await;
        assert_eq!(answer.status, StatusCode::OK, "{case}");
        let entity_tag = tag_of(&answer);
        assert!(!seen_tags.contains(&entity_tag), "{case}");
        seen_tags.push(entity_tag);
    }

    // The same diagram from a server that was started with a public address.
    let public_url = Some("https://diagrams.example.com".to_owned());
    let mut request = v1_request(Method::GET, &path, Some(&made.token));
    let held_tag = seen_tags.last().expect("the last tag");
    let header = held_tag.parse().expect("a header");
    request.headers_mut().insert(IF_NONE_MATCH, header);
    let answer = answer_of(server.state().with_public_url(public_url), request).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert_ne!(tag_of(&answer), *held_tag);
}

// AC: AP-10.1
#[tokio::test]
async fn ap_10_1_a_new_diagram_with_the_id_of_a_deleted_one_has_another_tag() {
    let server = SharingServer::start("v1-tags-same-id").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let mut document = read_repository_json(EVERY_FIELD_PATH);
    create_diagram(&server, &document).await;
    let path = schema_path(&document);
    let held_tag = tag_of(&read(&server, &path, &made.token).await);

    delete_diagram(&server, &document).await;
    server.clock.set(fixed_now() + Duration::seconds(1));
    document["name"] = json!("Another one");
    create_diagram(&server, &document).await;
    let answer = v1_get_holding(&server, &path, Some(&made.token), &held_tag).await;
    assert_eq!(answer.status, StatusCode::OK);
    let data = answer.json()["data"].clone();
    assert_eq!(data["revision"], 1);
    assert_eq!(data["name"], "Another one");
}

// AC: AP-10.1
#[tokio::test]
async fn ap_10_1_a_decision_and_the_expiry_change_the_tag_of_a_proposal() {
    let server = SharingServer::start("v1-tags-proposal").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let token = made.token.as_str();
    let send = async || proposal_of(&send_proposal(&server, token, &proposal_body()).await);
    let [declined, expiring] = [send().await, send().await];
    let path_of = |proposal: &serde_json::Value| {
        proposal_path(proposal["id"].as_str().expect("a proposal has an id"))
    };
    let expires_at = fixed_now() + Duration::days(30);

    let mut seen_tags = HashSet::new();
    for proposal in [&declined, &expiring] {
        let path = path_of(proposal);
        let entity_tag = tag_of(&read(&server, &path, token).await);
        // Until the last second nothing of it is another.
        for now in [fixed_now(), expires_at - Duration::seconds(1)] {
            server.clock.set(now);
            let held = v1_get_holding(&server, &path, Some(token), &entity_tag).await;
            assert_eq!(held.status, StatusCode::NOT_MODIFIED, "{now}");
            assert_eq!(held.header(ETAG), Some(entity_tag.as_str()));
        }
        assert!(seen_tags.insert(entity_tag.clone()));

        if proposal == &declined {
            decline(&server, proposal, None).await;
        } else {
            server.clock.set(expires_at);
        }
        let changed = v1_get_holding(&server, &path, Some(token), &entity_tag).await;
        assert_eq!(changed.status, StatusCode::OK);
        let changed_tag = tag_of(&changed);
        let held = v1_get_holding(&server, &path, Some(token), &changed_tag).await;
        assert_eq!(held.status, StatusCode::NOT_MODIFIED);
        assert!(seen_tags.insert(changed_tag), "a tag of its own");
        server.clock.set(fixed_now());
    }
}

// AC: AP-10.2
#[tokio::test]
async fn ap_10_2_a_tag_that_fits_opens_nothing_to_who_lost_the_right() {
    let team_server = TeamServer::start("v1-tags-rights").await;
    let server = &team_server.server;
    let team_id = Some(team_server.team_id.as_str());
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.move_library_into_team().await;
    team_server.grant_to_member(LIBRARY_ID, "view").await;
    let made = make_api_token(server, &server.member_token, team_id, "read").await;
    let token = Some(made.token.as_str());
    let diagram_paths = library_paths();
    let diagram_tags = tags_of(server, &diagram_paths, &made.token).await;
    let reference_paths = REFERENCE_PATHS.map(str::to_owned);
    let reference_tags = tags_of(server, &reference_paths, &made.token).await;

    let grantee = format!("users/{MEMBER_USER_ID}");
    let removed = team_server
        .owner_sends(Method::DELETE, &grant_path(&grantee), None)
        .await;
    assert!(removed.status.is_success());
    for (path, entity_tag) in &diagram_tags {
        for held_tag in [entity_tag.as_str(), "*"] {
            let answer = v1_get_holding(server, path, token, held_tag).await;
            assert_eq!(answer.status, StatusCode::NOT_FOUND, "{path}");
            assert_eq!(answer.header(ETAG), None, "{path}");
        }
    }

    let revoked = server
        .send(
            Method::DELETE,
            &format!("/api/account/tokens/{}", made.id),
            None,
            Some(&server.member_token),
        )
        .await;
    assert_eq!(revoked.status, StatusCode::NO_CONTENT);
    for (path, entity_tag) in diagram_tags.iter().chain(&reference_tags) {
        for held_tag in [entity_tag.as_str(), "*"] {
            let answer = v1_get_holding(server, path, token, held_tag).await;
            assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{path}");
            assert_eq!(answer.error_code(), "invalid_token", "{path}");
            assert_eq!(answer.header(ETAG), None, "{path}");
        }
    }
}
