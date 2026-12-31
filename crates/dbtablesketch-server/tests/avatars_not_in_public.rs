//! Only somebody signed in learns that a person has a photo (the server's half of AC-07.8): the shared
//! view, the embeds, the docs, `/v1`, MCP and mails tell none, over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints an
//! answer.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::mcp::tool_list::tool_definitions;
use serde_json::json;

use common::avatar_steps::{set_photo, small_photo};
use common::discussion_mails::{DiscussionMailServer, Person};
use common::discussion_steps::{discuss_library, mention_of};
use common::mcp_answers::call_tool;
use common::mcp_requests::{example_arguments, tool_list_request};
use common::proposal_steps::declined;
use common::public_library::PublicLibrary;
use common::sharing_server::{Answer, SharingServer};
use common::team_server::MEMBER_USER_ID;
use common::v1_proposals::{EXAMPLE_PROPOSAL_ID, add_proposal_sent_by};
use common::v1_requests::{example_request, make_api_token, routes_with_token};

/// What the photos of the member and the owner are filled with.
const PHOTO_FILLS: [u8; 2] = [0xa1, 0xa2];

/// Gives both people a photo, and answers the texts that nobody may be told: the two ids and the name of
/// the field they stand in.
async fn set_both_photos(server: &SharingServer) -> [String; 3] {
    let [member_photo, owner_photo] = PHOTO_FILLS.map(small_photo);
    [
        set_photo(server, member_photo, &server.member_token).await,
        set_photo(server, owner_photo, &server.owner_token).await,
        "avatar_id".to_owned(),
    ]
}

fn assert_tells_no_photo(text: &str, never_told: &[String], case: &str) {
    for (place, never) in never_told.iter().enumerate() {
        assert!(!text.contains(never.as_str()), "{case}: text {place}");
    }
}

fn assert_answer_tells_no_photo(answer: &Answer, never_told: &[String], case: &str) {
    assert_tells_no_photo(&String::from_utf8_lossy(&answer.body), never_told, case);
    assert_tells_no_photo(&format!("{:?}", answer.headers), never_told, case);
    // A run of a photo's bytes, which nothing else has.
    for fill in PHOTO_FILLS {
        let has_photo = answer.body.windows(64).any(|run| run == [fill; 64]);
        assert!(!has_photo, "{case}: a photo");
    }
}

// AC: AC-07.8
#[tokio::test]
async fn ac_07_8_the_shared_view_the_embeds_and_the_docs_tell_no_photo() {
    let library = PublicLibrary::start("photos").await;
    discuss_library(&library.server).await;
    let answers_before = library.signed_out_answers().await;
    let never_told = set_both_photos(&library.server).await;
    for (request, before) in library.requests().iter().zip(&answers_before) {
        for session_token in [None, Some(library.server.owner_token.as_str())] {
            let answer = library.answer(request, session_token, None).await;
            assert_answer_tells_no_photo(&answer, &never_told, request.path_name);
            assert!(answer == *before, "{}: changed", request.path_name);
        }
    }
}

// AC: AC-07.8
#[tokio::test]
async fn ac_07_8_no_answer_to_a_program_tells_a_photo() {
    let library = PublicLibrary::start("photos-of-programs").await;
    let server = &library.server;
    discuss_library(server).await;
    let never_told = set_both_photos(server).await;
    // Sent by one of them and decided by the other.
    add_proposal_sent_by(server, EXAMPLE_PROPOSAL_ID, MEMBER_USER_ID).await;
    declined(server, &server.owner_token, EXAMPLE_PROPOSAL_ID, "Not now.").await;
    let made = make_api_token(server, &server.owner_token, None, "read_write").await;
    let api_token = made.token.as_str();

    for rule in routes_with_token() {
        let case = format!("{} {}", rule.method, rule.path);
        let request = example_request(rule, Some(api_token));
        let answer = server.send_request(request).await;
        assert!(answer.status.is_success(), "{case}: {}", answer.status);
        assert_answer_tells_no_photo(&answer, &never_told, &case);
    }

    let request = tool_list_request(Some(api_token));
    let list = server.send_request(request).await;
    assert_eq!(list.status, StatusCode::OK);
    assert_answer_tells_no_photo(&list, &never_told, "tools/list");
    for definition in tool_definitions() {
        let name = definition.name.as_str();
        let answer = call_tool(server, name, example_arguments(name), api_token).await;
        assert_tells_no_photo(&answer.success(name), &never_told, name);
    }
}

// AC: AC-07.8
#[tokio::test]
async fn ac_07_8_no_mail_tells_a_photo() {
    let mailed = DiscussionMailServer::start_in_team("photos").await;
    let people = &mailed.server.people;
    let never_told = set_both_photos(people).await;
    mailed.starts(Person::Owner, 0x100, 0x200, "Why?").await;
    let mention = format!("Ask {}.", mention_of(&mailed.owner_user_id));
    mailed.answers(Person::Member, 0x100, 0x201, &mention).await;
    // Whoever answers has read what is there, so the first mail goes out before the owner does.
    assert_eq!(mailed.mails().await.len(), 1, "the mention");
    mailed.answers(Person::Owner, 0x100, 0x202, "Good.").await;
    let team_id = people.database.text("SELECT id FROM teams", &[]).await;
    let invitation = json!({ "email": "new@example.com", "role": "member" }).to_string();
    let invited = mailed
        .server
        .send(
            Method::POST,
            &format!("/api/teams/{team_id}/invitations"),
            Some(&invitation),
            Some(&people.owner_token),
        )
        .await;
    assert_eq!(invited.status, StatusCode::CREATED);

    let mails = mailed.mails().await;
    assert_eq!(mails.len(), 3, "a mention, an answer and an invitation");
    for (number, mail) in mails.iter().enumerate() {
        for part in [&mail.subject, &mail.text, &mail.html] {
            assert_tells_no_photo(part, &never_told, &format!("mail {number}"));
        }
    }
}
