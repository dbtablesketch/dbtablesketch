//! Proposals show nowhere but in their own answers (PR-01.5), over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). That they move with the diagram
//! is in `diagram_moves.rs`. No assertion message prints a title, a name, a token or an id.

mod common;

use axum::http::header::ETAG;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use serde_json::json;

use common::diagram_requests::RouteServer;
use common::discussion_steps::start_discussing;
use common::document_answers::{answers_from_the_document, upload_thumbnail, version_document};
use common::proposal_steps::{declined, proposal_rules};
use common::public_library::PublicLibrary;
use common::sharing_server::{Answer, LIBRARY_ID, SharingServer};
use common::v1_proposals::{
    add_open_proposal, proposal_body, proposal_count, proposal_of, send_proposal,
};
use common::v1_requests::{make_api_token, v1_library_path, v1_request};

/// Three proposals, one of them declined.
async fn propose_for_library(server: &SharingServer, api_token: &str) {
    for _ in 0..3 {
        let sent = send_proposal(server, api_token, &proposal_body()).await;
        let proposal = proposal_of(&sent);
        if proposal_count(server).await == 1 {
            let proposal_id = proposal["id"].as_str().expect("an id");
            declined(server, &server.owner_token, proposal_id, "Not now.").await;
        }
    }
}

async fn owners_api_token(server: &SharingServer) -> String {
    let made = make_api_token(server, &server.owner_token, None, "read_write").await;
    made.token
}

// AC: PR-01.5
#[tokio::test]
async fn pr_01_5_proposals_change_no_byte_of_any_public_answer() {
    let library = PublicLibrary::start("proposals").await;
    let api_token = owners_api_token(&library.server).await;
    let answers_before = library.signed_out_answers().await;

    propose_for_library(&library.server, &api_token).await;

    let answers_after = library.signed_out_answers().await;
    let requests = library.requests();
    assert_eq!(answers_before.len(), requests.len());
    for ((request, before), after) in requests.iter().zip(&answers_before).zip(&answers_after) {
        let case = request.path_name;
        assert!(after.headers == before.headers, "{case}: the headers");
        assert!(after.body == before.body, "{case}: the body");
        // One that is held is still the newest.
        if let Some(entity_tag) = before.header(ETAG) {
            let held = library.answer(request, None, Some(entity_tag)).await;
            assert_eq!(held.status, StatusCode::NOT_MODIFIED, "{case}");
        }
    }
    // Neither do those of somebody who can see the proposals in the app.
    for (request, before) in requests.iter().zip(&answers_before) {
        let owner_token = Some(library.server.owner_token.as_str());
        let signed_in = library.answer(request, owner_token, None).await;
        assert!(signed_in == *before, "{}: the owner", request.path_name);
    }
}

/// What a program reads of the library.
async fn answers_for_programs(
    server: &SharingServer,
    api_token: &str,
) -> Vec<(&'static str, Answer)> {
    let mut answers = Vec::new();
    for rest in ["", "/schema", "/schema?format=markdown", "/schema-full"] {
        let path = format!("{}{rest}", v1_library_path());
        // One of them is Markdown, so it is not looked at as JSON.
        let request = v1_request(Method::GET, &path, Some(api_token));
        let answer = server.send_request(request).await;
        assert_eq!(answer.status, StatusCode::OK, "{rest}");
        answers.push((rest, answer));
    }
    answers
}

// AC: PR-01.5
#[tokio::test]
async fn pr_01_5_proposals_are_in_no_document_version_or_schema_full_answer() {
    let server = start_discussing("proposed-documents", AccessLevel::Comment).await;
    let api_token = owners_api_token(&server).await;
    upload_thumbnail(&server).await;
    let version_id = server.tag_version("Before", "", 1).await;
    // A file and a copy are made in the browser from the first of these.
    let app_answers_before = answers_from_the_document(&server, &version_id).await;
    let program_answers_before = answers_for_programs(&server, &api_token).await;

    propose_for_library(&server, &api_token).await;

    let app_answers_after = answers_from_the_document(&server, &version_id).await;
    for ((name, before), (_, after)) in app_answers_before.iter().zip(&app_answers_after) {
        assert!(after.headers == before.headers, "{name}: the headers");
        assert!(after.body == before.body, "{name}: the body");
    }
    let program_answers_after = answers_for_programs(&server, &api_token).await;
    for ((name, before), (_, after)) in program_answers_before.iter().zip(&program_answers_after) {
        assert_eq!(after.header(ETAG), before.header(ETAG), "{name}");
        assert!(after.body == before.body, "{name}: the body");
    }

    // A version tagged while there are proposals has the same document as the one from before.
    let later_version_id = server.tag_version("After", "", 1).await;
    let later_document = version_document(&server, &later_version_id).await;
    assert!(later_document == version_document(&server, &version_id).await);
}

// AC: PR-01.5
#[tokio::test]
async fn pr_01_5_no_proposal_route_of_a_public_diagram_tells_whether_it_has_any() {
    let route_server = RouteServer::start_public("proposals-public").await;
    let server = &route_server.server;
    let share_id = server
        .database
        .text("SELECT share_id FROM diagrams WHERE id = ?", &[LIBRARY_ID])
        .await;
    let mut signed_out_answers = Vec::new();
    let mut not_found_answers = Vec::new();
    for has_proposals in [true, false] {
        if !has_proposals {
            server.database.execute("DELETE FROM proposals", &[]).await;
        }
        for rule in proposal_rules() {
            let case = format!("{} {}, any: {has_proposals}", rule.method, rule.path);
            for diagram_id in [LIBRARY_ID, share_id.as_str()] {
                let signed_out = route_server.send(rule, diagram_id, "no-session").await;
                assert_eq!(signed_out.status, StatusCode::UNAUTHORIZED, "{case}");
                signed_out_answers.push((case.clone(), signed_out));
            }
            for (diagram_id, session_token) in [
                // The member sent one, and has no level.
                (LIBRARY_ID, &server.member_token),
                (share_id.as_str(), &server.member_token),
                // A share id is no diagram's id for the owner either.
                (share_id.as_str(), &server.owner_token),
            ] {
                let not_found = route_server.send(rule, diagram_id, session_token).await;
                assert_eq!(not_found.status, StatusCode::NOT_FOUND, "{case}");
                not_found_answers.push((case.clone(), not_found));
            }
        }
    }
    for answers in [&signed_out_answers, &not_found_answers] {
        let (_, first_answer) = &answers[0];
        for (case, answer) in answers {
            assert!(answer.headers == first_answer.headers, "{case}: headers");
            assert!(answer.body == first_answer.body, "{case}: body");
        }
    }
}

// AC: PR-01.5
#[tokio::test]
async fn pr_01_5_a_diagram_made_from_the_document_has_no_proposals() {
    let server = SharingServer::start("proposals-copy").await;
    add_open_proposal(&server, "0193b8a0-0000-7000-8000-000000000001").await;
    let copy_id = "0193b8a0-0000-7000-8000-0000000000c0";
    let mut document = server.owner_diagram().await["document"].clone();
    document["id"] = copy_id.into();
    let owner_token = Some(server.owner_token.as_str());
    let created = server
        .send(
            Method::POST,
            "/api/diagrams",
            Some(&document.to_string()),
            owner_token,
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    let created_id = created.json()["id"].as_str().expect("an id").to_owned();
    assert_ne!(created_id, LIBRARY_ID);
    for list in ["open", "closed"] {
        let path = format!("/api/diagrams/{created_id}/proposals?state={list}");
        let page = server.send(Method::GET, &path, None, owner_token).await;
        assert_eq!(page.status, StatusCode::OK);
        assert_eq!(page.json()["proposals"], json!([]), "{list}");
        assert_eq!(page.json()["open_count"], 0, "{list}");
    }
}
