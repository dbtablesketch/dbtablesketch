//! Nobody learns from a public diagram or an embed that people discuss it (DS-07.1 to DS-07.3,
//! DS-07.5), over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a text, a name, a token or
//! an id.

mod common;

use axum::http::StatusCode;
use axum::http::header::ETAG;
use dbtablesketch_server::features::access::route_rules::ROUTE_RULES;
use dbtablesketch_server::features::sharing::public_routes::{
    EMBEDDED_DIAGRAM_PATH, SHARE_IMAGE_PATH, SHARED_DIAGRAM_PATH, SHARED_VERSION_PATH,
};

use common::diagram_requests::RouteServer;
use common::discussion_steps::{discuss_library, discussion_count};
use common::public_library::PublicLibrary;
use common::sharing_server::LIBRARY_ID;

// AC: DS-07.1
#[tokio::test]
async fn ds_07_1_discussions_change_no_byte_of_any_public_answer() {
    let library = PublicLibrary::start("unchanged").await;
    let answers_before = library.signed_out_answers().await;

    // Five threads, a reply, a mention and a resolve.
    discuss_library(&library.server).await;

    let answers_after = library.signed_out_answers().await;
    let requests = library.requests();
    assert_eq!(answers_before.len(), requests.len());
    for ((request, before), after) in requests.iter().zip(&answers_before).zip(&answers_after) {
        let case = request.path_name;
        assert!(after.headers == before.headers, "{case}: the headers");
        assert!(after.body == before.body, "{case}: the body");
    }
}

// AC: DS-07.2
#[tokio::test]
async fn ds_07_2_everybody_gets_the_answers_of_a_signed_out_visitor() {
    let library = PublicLibrary::start("sessions").await;
    discuss_library(&library.server).await;
    let sessions = [
        ("a stranger", &library.stranger_token),
        ("a guest", &library.server.member_token),
        ("the owner", &library.server.owner_token),
    ];
    let signed_out_answers = library.signed_out_answers().await;
    for (request, signed_out) in library.requests().iter().zip(&signed_out_answers) {
        for (who, session_token) in sessions {
            let signed_in = library.answer(request, Some(session_token), None).await;
            assert!(signed_in == *signed_out, "{}: {who}", request.path_name);
        }
    }
}

// AC: DS-07.3
#[tokio::test]
async fn ds_07_3_no_discussion_route_of_a_public_diagram_tells_whether_it_has_threads() {
    // The member has two threads there to ask for, and no level.
    let route_server = RouteServer::start_public("discussions-public").await;
    let server = &route_server.server;
    let share_id = server
        .database
        .text("SELECT share_id FROM diagrams WHERE id = ?", &[LIBRARY_ID])
        .await;
    let discussion_rules: Vec<_> = ROUTE_RULES
        .iter()
        .filter(|rule| rule.path.starts_with("/discussions"))
        .collect();
    assert!(!discussion_rules.is_empty());

    let mut signed_out_answers = Vec::new();
    let mut not_found_answers = Vec::new();
    for has_threads in [true, false] {
        if !has_threads {
            for sql in [
                "DELETE FROM discussion_threads",
                "UPDATE diagrams SET discussion_count = 0",
            ] {
                server.database.execute(sql, &[]).await;
            }
        }
        for rule in &discussion_rules {
            let case = format!("{} {}, threads: {has_threads}", rule.method, rule.path);
            for diagram_id in [LIBRARY_ID, share_id.as_str()] {
                let signed_out = route_server.send(rule, diagram_id, "no-session").await;
                assert_eq!(signed_out.status, StatusCode::UNAUTHORIZED, "{case}");
                assert_eq!(signed_out.error_code(), "unauthenticated", "{case}");
                signed_out_answers.push((case.clone(), signed_out));
            }
            for (diagram_id, session_token) in [
                (LIBRARY_ID, &server.member_token),
                (share_id.as_str(), &server.member_token),
                // A share id is no diagram's id for the owner either.
                (share_id.as_str(), &server.owner_token),
            ] {
                let not_found = route_server.send(rule, diagram_id, session_token).await;
                assert_eq!(not_found.status, StatusCode::NOT_FOUND, "{case}");
                assert_eq!(not_found.error_code(), "not_found", "{case}");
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

// AC: DS-07.5
#[tokio::test]
async fn ds_07_5_a_held_answer_is_still_the_newest_one_after_a_thread() {
    let library = PublicLibrary::start("held").await;
    let mut held_answers = Vec::new();
    for request in library.requests() {
        let answer = library.answer(&request, None, None).await;
        if let Some(entity_tag) = answer.header(ETAG).map(str::to_owned) {
            let not_modified = library.answer(&request, None, Some(&entity_tag)).await;
            held_answers.push((request, entity_tag, not_modified));
        }
    }
    let held_paths: Vec<_> = held_answers
        .iter()
        .map(|(request, _, _)| request.path_name)
        .collect();
    assert_eq!(
        held_paths,
        [
            SHARED_DIAGRAM_PATH,
            SHARE_IMAGE_PATH,
            SHARED_VERSION_PATH,
            EMBEDDED_DIAGRAM_PATH
        ]
    );

    discuss_library(&library.server).await;
    assert!(discussion_count(&library.server).await > 0);

    for (request, entity_tag, before) in &held_answers {
        let case = request.path_name;
        let after = library.answer(request, None, Some(entity_tag)).await;
        assert_eq!(after.status, StatusCode::NOT_MODIFIED, "{case}");
        assert!(after.body.is_empty(), "{case}");
        assert!(after == *before, "{case}");
    }
}
