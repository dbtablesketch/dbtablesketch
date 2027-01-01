//! A locked diagram on the server (DM-12): who may lock it, what is refused while it is, by a live batch,
//! by a saved document and by a proposal, and what goes on beside the document. Over the real router and a
//! real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::access::route_rules::ROUTE_RULES;
use serde_json::{Value, json};

use common::diagram_requests::{OTHER_DIAGRAM_ID, RouteServer, example_request};
use common::discussion_steps::numbered_id;
use common::live_client::{LiveServer, batch_message, code_message, rename_diagram};
use common::proposal_steps::{
    add_proposal_with_patch, apply_body, declined, digest_on, everything_but_sessions,
    read_proposals, send_apply, stored_library,
};
use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, SharingServer, diagram_path, send_to,
};
use common::team_server::MEMBER_USER_ID;
use common::v1_proposals::{
    STORED_PATCH, proposal_body, proposal_count, proposal_of, send_proposal,
};
use common::v1_requests::{make_api_token, v1_get, v1_library_path};

const LOCKED_MESSAGE: &str = "This diagram is locked.";

/// Each level a person can have on a diagram, and what locking it answers them.
const ANSWERS_BY_LEVEL: [(Option<&str>, StatusCode); 5] = [
    (None, StatusCode::NOT_FOUND),
    (Some("view"), StatusCode::FORBIDDEN),
    (Some("comment"), StatusCode::FORBIDDEN),
    (Some("edit"), StatusCode::OK),
    (Some("admin"), StatusCode::OK),
];

fn lock(is_locked: bool) -> Value {
    json!([{ "op": "diagram.lock", "locked": is_locked }])
}

/// The library as an editor saves it, locked or not, with each value at its place.
fn library(is_locked: bool, changes: &[(&str, Value)]) -> String {
    let mut library: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON");
    library["settings"]["locked"] = json!(is_locked);
    for (place, value) in changes {
        *library.pointer_mut(place).expect("the place is there") = value.clone();
    }
    library.to_string()
}

fn renamed_library(is_locked: bool) -> String {
    library(is_locked, &[("/name", json!("Renamed"))])
}

fn save_path(base_revision: i64) -> String {
    format!("{}?base_revision={base_revision}", diagram_path())
}

/// Saves a whole document while nobody is connected.
async fn save(
    server: &SharingServer,
    session_token: &str,
    base_revision: i64,
    document: &str,
) -> Answer {
    let path = save_path(base_revision);
    server
        .send(Method::PUT, &path, Some(document), Some(session_token))
        .await
}

fn assert_locked(answer: &Answer) {
    assert_eq!(answer.status, StatusCode::CONFLICT, "{}", answer.json());
    let error = json!({ "code": "diagram_locked", "message": LOCKED_MESSAGE });
    assert_eq!(answer.json(), json!({ "error": error }));
}

/// Puts the library into a team, whose owner is the library's.
async fn move_library_into_team(live: &LiveServer) {
    let database = &live.server.database;
    let owner_user_id = live.owner_user_id.as_str();
    for (sql, values) in [
        (
            "INSERT INTO teams (id, name) VALUES ('team', 'Shop')",
            &[] as &[&str],
        ),
        (
            "INSERT INTO team_members (team_id, user_id, role) VALUES ('team', ?, 'owner')",
            &[owner_user_id][..],
        ),
        (
            "INSERT INTO team_members (team_id, user_id, role) VALUES ('team', ?, 'member')",
            &[MEMBER_USER_ID][..],
        ),
        (
            "UPDATE diagrams SET team_id = 'team', owner_user_id = NULL WHERE id = ?",
            &[LIBRARY_ID][..],
        ),
    ] {
        assert_eq!(database.execute(sql, values).await, 1, "{sql}");
    }
}

/// The library as the owner's list of its place shows it.
async fn list_item(server: &SharingServer, place: &str) -> Value {
    let path = format!("/api/diagrams{place}");
    let answer = server
        .send(Method::GET, &path, None, Some(&server.owner_token))
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()[0].clone()
}

/// Locks and unlocks the library with a saved document at every level. Who may not hears the same
/// whether the diagram is locked or not, also for another change.
async fn check_saving_at_every_level(live: &LiveServer, place: &str) {
    let server = &live.server;
    let mut revision = 1;
    for (level, expected_status) in ANSWERS_BY_LEVEL {
        live.grant(level).await;
        for is_locked in [true, false] {
            let case = format!("{level:?}, locked: {is_locked}, {place}");
            let document = library(is_locked, &[]);
            if expected_status != StatusCode::OK {
                let contents_before = everything_but_sessions(server).await;
                for refused_document in [&document, &renamed_library(is_locked)] {
                    let answer =
                        save(server, &server.member_token, revision, refused_document).await;
                    assert_eq!(answer.status, expected_status, "{case}");
                    assert_ne!(answer.error_code(), "diagram_locked", "{case}");
                }
                assert!(
                    everything_but_sessions(server).await == contents_before,
                    "{case}"
                );
            }
            let token = if expected_status == StatusCode::OK {
                &server.member_token
            } else {
                &server.owner_token
            };
            let answer = save(server, token, revision, &document).await;
            assert_eq!(answer.status, StatusCode::OK, "{case}");
            revision += 1;
            assert_eq!(answer.json()["revision"], revision, "{case}");
            assert_eq!(
                list_item(server, place).await["is_locked"],
                is_locked,
                "{case}"
            );
        }
    }
}

// AC: DM-12.5
#[tokio::test]
async fn dm_12_5_locking_with_a_saved_document_needs_edit_as_a_guest() {
    let live = LiveServer::start("lock-saved-guest").await;
    check_saving_at_every_level(&live, "").await;
}

// AC: DM-12.5
#[tokio::test]
async fn dm_12_5_locking_with_a_saved_document_needs_edit_in_a_team() {
    let live = LiveServer::start("lock-saved-team").await;
    move_library_into_team(&live).await;
    check_saving_at_every_level(&live, "?team_id=team").await;
}

/// Locks and unlocks the library with a live batch at every level. The owner, who has it open, is told
/// of each change and who made it.
async fn check_batches_at_every_level(live: &LiveServer) {
    let mut owner = live.owner_joins(1).await;
    let mut revision = 1;
    let mut number = 0;
    for (level, expected_status) in ANSWERS_BY_LEVEL {
        live.grant(level).await;
        if expected_status == StatusCode::NOT_FOUND {
            let status = live.refused_status(&live.server.member_token).await;
            assert_eq!(status, StatusCode::NOT_FOUND);
            continue;
        }
        let mut member = live.member_joins(revision).await;
        for is_locked in [true, false] {
            let case = format!("{level:?}, locked: {is_locked}");
            let is_allowed = expected_status == StatusCode::OK;
            number += 1;
            member
                .send(batch_message(number, revision, lock(is_locked)))
                .await;
            if !is_allowed {
                let refused = member.receive().await;
                assert_eq!(refused["type"], "refused", "{case}: {refused}");
                assert_eq!(refused["code"], "forbidden", "{case}");
                // Who is refused for the level is told what it is (RT-04.2).
                let access = json!({ "type": "access", "access": level });
                assert_eq!(member.receive().await, access, "{case}");
                assert_eq!(live.stored().await.0, revision, "{case}");
                number += 1;
                owner
                    .send(batch_message(number, revision, lock(is_locked)))
                    .await;
            }
            revision += 1;
            let sender_id = if is_allowed {
                MEMBER_USER_ID
            } else {
                live.owner_user_id.as_str()
            };
            for person in [&mut owner, &mut member] {
                let told = person.receive().await;
                assert_eq!(told["type"], "batch", "{case}: {told}");
                assert_eq!(told["revision"], revision, "{case}");
                assert_eq!(told["user_id"], sender_id, "{case}");
                assert_eq!(told["operations"], lock(is_locked), "{case}");
            }
            assert_eq!(
                live.stored().await.1["settings"]["locked"],
                is_locked,
                "{case}"
            );
        }
    }
}

// AC: DM-12.5
#[tokio::test]
async fn dm_12_5_locking_with_a_live_batch_needs_edit_as_a_guest() {
    let live = LiveServer::start("lock-batch-guest").await;
    check_batches_at_every_level(&live).await;
}

// AC: DM-12.5
#[tokio::test]
async fn dm_12_5_locking_with_a_live_batch_needs_edit_in_a_team() {
    let live = LiveServer::start("lock-batch-team").await;
    move_library_into_team(&live).await;
    check_batches_at_every_level(&live).await;
}

// AC: DM-12.6
#[tokio::test]
async fn dm_12_6_a_change_that_comes_after_the_lock_is_refused_and_stores_nothing() {
    let live = LiveServer::start("lock-first").await;
    live.grant(Some("edit")).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    owner.send(batch_message(1, 1, lock(true))).await;
    for person in [&mut owner, &mut member] {
        assert_eq!(person.receive().await["revision"], 2);
    }
    let contents_before = everything_but_sessions(&live.server).await;

    // Made before the member heard of the lock, and after it.
    let typed = json!([{ "from": 0, "to": 0, "insert": "// Mine\n" }]);
    let replacing = json!([{ "op": "document.replace", "json": renamed_library(false) }]);
    for (number, message) in [
        (2, batch_message(2, 1, rename_diagram("Mine"))),
        (3, batch_message(3, 2, rename_diagram("Mine"))),
        (4, batch_message(4, 2, replacing)),
        (5, code_message(5, 2, typed)),
    ] {
        member.send(message).await;
        let refused = member.receive().await;
        assert_eq!(refused["type"], "refused", "{number}: {refused}");
        assert_eq!(refused["code"], "diagram_locked", "{number}");
        assert_eq!(refused["message"], LOCKED_MESSAGE, "{number}");
        if number == 2 {
            assert_eq!(refused["details"]["user_id"], json!(live.owner_user_id));
        }
    }
    assert!(everything_but_sessions(&live.server).await == contents_before);
    owner.assert_was_told_nothing(2).await;

    // Whoever may edit unlocks it, and changes go on.
    member.send(batch_message(6, 2, lock(false))).await;
    member
        .send(batch_message(7, 3, rename_diagram("Mine")))
        .await;
    let batches = member.receive_batches(2).await;
    assert_eq!(batches[1]["revision"], 4);
    assert_eq!(live.stored().await.1["name"], "Mine");
}

// AC: DM-12.6
#[tokio::test]
async fn dm_12_6_a_change_that_comes_before_the_lock_stays_and_is_confirmed_again() {
    let live = LiveServer::start("lock-second").await;
    live.grant(Some("edit")).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    let change = batch_message(1, 1, rename_diagram("Just in time"));
    member.send(change.clone()).await;
    let confirmed = member.receive().await;
    assert_eq!(confirmed["revision"], 2);
    assert_eq!(owner.receive().await["revision"], 2);
    // The owner locked what they saw, which was the diagram before the change.
    owner.send(batch_message(2, 1, lock(true))).await;
    assert_eq!(owner.receive().await["revision"], 3);
    assert_eq!(member.receive().await["revision"], 3);
    let (_, stored) = live.stored().await;
    assert_eq!(stored["name"], "Just in time");
    assert_eq!(stored["settings"]["locked"], true);

    // The answer was lost, so the member sends it again: it is stored, whatever came after it.
    let contents_before = everything_but_sessions(&live.server).await;
    member.send(change).await;
    let again = member.receive().await;
    assert_eq!(again["type"], "batch", "{again}");
    assert_eq!(again["revision"], 2);
    assert_eq!(again["batch_id"], confirmed["batch_id"]);
    assert!(everything_but_sessions(&live.server).await == contents_before);
}

/// Saves documents over a locked library, with or without somebody who has it open.
async fn check_saving_over_a_lock(live: &LiveServer, is_open: bool) {
    let server = &live.server;
    let mut owner = if is_open {
        Some(live.owner_joins(1).await)
    } else {
        None
    };
    let save_there = |base_revision: i64, document: String| {
        let path = save_path(base_revision);
        async move {
            let token = Some(server.owner_token.as_str());
            send_to(live.state(), Method::PUT, &path, Some(&document), token).await
        }
    };
    server.tag_version("Before the lock", "", 1).await;
    let locked = save_there(1, library(true, &[])).await;
    assert_eq!(locked.status, StatusCode::OK, "{}", locked.json());
    assert_eq!(locked.json()["revision"], 2);
    if let Some(owner) = &mut owner {
        // The lock alone, so that nobody's place in the diagram is lost.
        assert_eq!(owner.receive().await["operations"], lock(true));
    }

    let contents_before = everything_but_sessions(server).await;
    for (place, value) in [
        ("/name", json!("Renamed")),
        ("/settings/comments_collapsed", json!(true)),
        ("/layout/tables/books/x", json!(4321)),
        ("/dbml_text", json!("// Mine\n")),
    ] {
        for is_locked in [true, false] {
            let document = library(is_locked, &[(place, value.clone())]);
            assert_locked(&save_there(2, document).await);
        }
    }
    // Whoever has an older revision hears of the newer one, as always.
    let outdated = save_there(1, library(false, &[])).await;
    assert_eq!(outdated.status, StatusCode::CONFLICT);
    assert_eq!(outdated.error_code(), "revision_conflict");
    assert_eq!(outdated.json()["error"]["revision"], 2);
    assert!(everything_but_sessions(server).await == contents_before);
    if let Some(owner) = &mut owner {
        owner.assert_was_told_nothing(2).await;
    }

    let later = json!("2027-01-01T10:00:00.000Z");
    let same_again = library(true, &[("/meta/updated_at", later.clone())]);
    assert_eq!(save_there(2, same_again).await.status, StatusCode::OK);
    assert_eq!(live.stored().await.1["settings"]["locked"], true);
    let unlocked = library(false, &[("/meta/updated_at", later)]);
    assert_eq!(save_there(3, unlocked).await.status, StatusCode::OK);
    assert_eq!(live.stored().await.1["settings"]["locked"], false);

    // A document can bring its changes and the lock at once.
    let answer = save_there(4, renamed_library(true)).await;
    assert_eq!(answer.status, StatusCode::OK);
    let (revision, stored) = live.stored().await;
    assert_eq!(revision, 5);
    assert_eq!(stored["name"], "Renamed");
    assert_eq!(stored["settings"]["locked"], true);
    let item = server.owner_list_item().await;
    assert_eq!(item["name"], "Renamed");
    assert_eq!(item["is_locked"], true);
    if let Some(owner) = &mut owner {
        let told = owner.receive_batches(3).await;
        assert_eq!(told[0]["operations"], lock(true));
        assert_eq!(told[1]["operations"], lock(false));
        assert_eq!(told[2]["operations"][0]["op"], "document.replace");
        assert_eq!(told[2]["operations"][1], lock(true)[0]);
    }
    assert_locked(&save_there(5, library(true, &[])).await);
}

// AC: DM-12.6
#[tokio::test]
async fn dm_12_6_a_saved_document_changes_nothing_but_the_lock_while_nobody_is_connected() {
    let live = LiveServer::start("lock-saved-alone").await;
    check_saving_over_a_lock(&live, false).await;
}

// AC: DM-12.6
#[tokio::test]
async fn dm_12_6_a_saved_document_changes_nothing_but_the_lock_while_somebody_is_connected() {
    let live = LiveServer::start("lock-saved-open").await;
    check_saving_over_a_lock(&live, true).await;
}

// AC: DM-12.6
#[tokio::test]
async fn dm_12_6_of_a_lock_and_a_change_saved_at_the_same_moment_one_is_stored() {
    let live = LiveServer::start("lock-saved-both").await;
    let server = &live.server;
    let token = server.owner_token.as_str();
    let locked = library(true, &[]);
    let renamed = renamed_library(false);
    let (locking, renaming) = tokio::join!(
        save(server, token, 1, &locked),
        save(server, token, 1, &renamed)
    );
    let mut statuses = [locking.status, renaming.status];
    statuses.sort();
    assert_eq!(statuses, [StatusCode::OK, StatusCode::CONFLICT]);
    let is_locked = locking.status == StatusCode::OK;
    let refused = if is_locked { renaming } else { locking };
    assert_eq!(refused.error_code(), "revision_conflict");
    let (revision, stored) = live.stored().await;
    assert_eq!(revision, 2);
    assert_eq!(stored["settings"]["locked"], is_locked);
    assert_eq!(stored["name"] == "Renamed", !is_locked);
}

// AC: DM-12.7
#[tokio::test]
async fn dm_12_7_a_proposal_for_a_locked_diagram_is_sent_read_and_declined_but_not_applied() {
    let live = LiveServer::start("lock-proposals").await;
    let server = &live.server;
    let owner_token = server.owner_token.as_str();
    server.save(1, &library(true, &[])).await;
    let api_token = make_api_token(server, owner_token, None, "read_write").await;
    let read = v1_get(server, &v1_library_path(), Some(&api_token.token)).await;
    assert_eq!(read.status, StatusCode::OK);

    let sent = proposal_of(&send_proposal(server, &api_token.token, &proposal_body()).await);
    let sent_id = sent["id"].as_str().expect("a proposal has an id");
    let opened = read_proposals(server, owner_token, &format!("/{sent_id}")).await;
    assert_eq!(opened["state"], "open");
    declined(server, owner_token, sent_id, "It is finished.").await;

    // No patch locks or unlocks a diagram.
    let proposals_before = proposal_count(server).await;
    let mut unlocking = proposal_body();
    unlocking["patch"]["ops"] = lock(false);
    let refused = send_proposal(server, &api_token.token, &unlocking).await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(refused.error_code(), "invalid_schema");
    assert_eq!(proposal_count(server).await, proposals_before);

    let proposal_id = numbered_id(0xe1);
    add_proposal_with_patch(server, &proposal_id, "Add the ISBN", STORED_PATCH).await;
    let (_, document) = stored_library(server).await;
    let batch_id = numbered_id(0xb1);
    let body = apply_body(&batch_id, &digest_on(&document, STORED_PATCH));
    let contents_before = everything_but_sessions(server).await;
    // Whatever the person saw of it.
    for refused_body in [&body, &apply_body(&batch_id, &"0".repeat(64))] {
        assert_locked(&send_apply(server, owner_token, &proposal_id, refused_body).await);
    }
    live.grant(Some("comment")).await;
    let forbidden = send_apply(server, &server.member_token, &proposal_id, &body).await;
    assert_eq!(forbidden.status, StatusCode::FORBIDDEN);
    live.grant(None).await;
    assert!(everything_but_sessions(server).await == contents_before);
    let closed = send_apply(server, owner_token, sent_id, &body).await;
    assert_eq!(closed.error_code(), "proposal_closed");

    server.save(2, &library(false, &[])).await;
    let (_, document) = stored_library(server).await;
    let body = apply_body(&batch_id, &digest_on(&document, STORED_PATCH));
    let applied = send_apply(server, owner_token, &proposal_id, &body).await;
    assert_eq!(applied.status, StatusCode::OK, "{}", applied.json());
}

// AC: DM-12.8
#[tokio::test]
async fn dm_12_8_what_stands_beside_a_locked_document_goes_on() {
    let locked = library(true, &[]);
    for rule in ROUTE_RULES {
        let case = format!("{} {}", rule.method, rule.path);
        let route_server = RouteServer::start_public("locked").await;
        let database = &route_server.server.database;
        // At revision 1, which the example requests name.
        for (sql, values) in [
            (
                "UPDATE diagram_documents SET document = ?",
                &[locked.as_str()][..],
            ),
            ("UPDATE diagrams SET is_locked = TRUE", &[] as &[&str]),
        ] {
            assert_eq!(database.execute(sql, values).await, 1, "{sql}");
        }
        route_server.grant_for(rule, AccessLevel::Admin).await;
        let answer = route_server.member_sends(rule, LIBRARY_ID).await;
        if rule.path == "/proposals/{proposal_id}/apply" {
            assert_locked(&answer);
        } else {
            let expected_status = example_request(rule, LIBRARY_ID).allowed_status;
            assert_eq!(answer.status, expected_status, "{case}");
        }
        // The one that saves unlocks it, and the one that deletes leaves none.
        if rule.path.is_empty() && rule.method != Method::GET {
            continue;
        }
        let documents = database
            .text_rows("SELECT document FROM diagram_documents", &[])
            .await;
        assert!(documents == [[locked.as_str()]], "{case}");
    }
}

// AC: DM-12.8
#[tokio::test]
async fn dm_12_8_the_list_says_what_is_locked_and_a_locked_diagram_is_not_renamed() {
    let live = LiveServer::start("lock-list").await;
    let server = &live.server;
    assert_eq!(server.owner_list_item().await["is_locked"], false);
    // A diagram can come with its lock, from a file for example, and is stored as it is.
    let created = server
        .send(
            Method::POST,
            "/api/diagrams",
            Some(&library(true, &[]).replace(LIBRARY_ID, OTHER_DIAGRAM_ID)),
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    let listed = server
        .send(
            Method::GET,
            "/api/diagrams",
            None,
            Some(&server.owner_token),
        )
        .await
        .json();
    for item in listed.as_array().expect("a list") {
        assert_eq!(item["is_locked"], item["id"] == OTHER_DIAGRAM_ID, "{item}");
    }

    // A rename in the list saves the document with another name.
    server.save(1, &library(true, &[])).await;
    let renamed = save(server, &server.owner_token, 2, &renamed_library(true)).await;
    assert_locked(&renamed);
    let item = server.owner_list_item().await;
    assert_ne!(item["name"], "Renamed");
}
