//! Proposals in the app (PR-02.1's list, PR-04.5 to PR-04.7, PR-06): read, declined, reopened and deleted
//! by a signed-in person (`proposal_applying.rs` applies them), over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). Nothing of the diagram changes in any of them.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::proposals::proposal::MOST_OPEN_PROPOSALS;
use dbtablesketch_server::features::proposals::proposal_texts::REASON_MAX_CHARACTERS;
use dbtablesketch_server::features::proposals::repository::PROPOSAL_NOT_FOUND_MESSAGE;
use dbtablesketch_server::features::proposals::routes::MAX_DECLINE_BODY_BYTES;
use dbtablesketch_server::features::proposals::service::PAGE_PROPOSAL_COUNT;
use dbtablesketch_server::logging::log_subscriber;
use serde_json::{Value, json};
use time::Duration;

use common::captured_logs::CapturedLogs;
use common::diagram_requests::MISSING_DIAGRAM_ID;
use common::discussion_steps::{grant_member, numbered_id, owner_user_id};
use common::fixed_now;
use common::proposal_steps::{
    apply_body, declined, digest_on, everything_but_proposals, ids_of, library_proposals_path,
    read_proposals, send_apply, send_decline, send_delete, send_reopen,
};
use common::sharing_server::{Answer, LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_NAME, SharingServer};
use common::team_server::MEMBER_USER_ID;
use common::v1_proposals::{
    add_open_proposal, add_proposal_sent_by, proposal_body, proposal_of, send_proposal,
};
use common::v1_requests::make_api_token;

const REASON: &str = "It is in the plan of next month.";

/// The library, on which the member has edit, with an open proposal of the member's for each of these
/// numbers.
async fn start(test_name: &str, proposal_numbers: &[u64]) -> SharingServer {
    let server = SharingServer::start(&format!("proposals-{test_name}")).await;
    grant_member(&server, LIBRARY_ID, AccessLevel::Edit).await;
    for number in proposal_numbers {
        add_proposal_sent_by(&server, &numbered_id(*number), MEMBER_USER_ID).await;
    }
    server
}

/// Lets the open proposal expire at this moment.
async fn set_expiry(server: &SharingServer, number: u64, expires_at: &str) {
    let sql = "UPDATE proposals SET expires_at = ? WHERE id = ?";
    let changed = server
        .database
        .execute(sql, &[expires_at, &numbered_id(number)])
        .await;
    assert_eq!(changed, 1);
}

/// Makes the proposal one that the owner applied at revision 2, with this version.
async fn set_applied(server: &SharingServer, number: u64, version_id: &str) {
    let changed = server
        .database
        .execute(
            "UPDATE proposals SET state = 'applied', closed_at = '2026-12-13T09:30:00Z', \
             closed_by = ?, applied_revision = 2, applied_version_id = ? WHERE id = ?",
            &[
                &owner_user_id(server).await,
                version_id,
                &numbered_id(number),
            ],
        )
        .await;
    assert_eq!(changed, 1);
}

fn assert_missing(answer: &Answer, case: &str) {
    assert_eq!(answer.status, StatusCode::NOT_FOUND, "{case}");
    let expected_body =
        json!({ "error": { "code": "not_found", "message": PROPOSAL_NOT_FOUND_MESSAGE } });
    assert_eq!(answer.json(), expected_body, "{case}");
}

/// Checks that the answer is 422 `invalid_fields` with exactly these fields and their codes.
fn assert_invalid_fields(answer: &Answer, expected_codes: &[(&str, &str)], case: &str) {
    assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{case}");
    assert_eq!(answer.error_code(), "invalid_fields", "{case}");
    let body = answer.json();
    let fields = body["error"]["fields"].as_object().expect("the fields");
    assert_eq!(fields.len(), expected_codes.len(), "{case}");
    for (field, code) in expected_codes {
        assert_eq!(fields[*field]["code"], *code, "{case}");
    }
}

#[tokio::test]
async fn a_list_has_who_sent_a_proposal_and_who_closed_it() {
    let server = start("list", &[1, 2]).await;
    add_open_proposal(&server, &numbered_id(3)).await;
    let before = everything_but_proposals(&server).await;
    let owner_token = &server.owner_token;
    let closed_at = fixed_now() + Duration::hours(2);
    server.clock.set(closed_at);
    declined(&server, owner_token, &numbered_id(1), REASON).await;

    let open = read_proposals(&server, &server.member_token, "").await;
    let expected_open = |number: u64, sent_by: Value| {
        json!({
            "id": numbered_id(number),
            "title": "Example",
            "message": null,
            "state": "open",
            "counts": { "added": 1, "changed": 0, "removed": 0, "layout": 0 },
            "sent_by": sent_by,
            "sent_through": "api",
            "created_at": "2026-12-13T09:30:00Z",
            "expires_at": "2027-01-12T09:30:00Z",
            "closed_at": null,
            "closed_by": null,
            "decline_reason": null,
            "applied_revision": null,
            "applied_version_id": null,
        })
    };
    let member = json!({ "id": MEMBER_USER_ID, "name": "Grace Hopper", "avatar_id": null });
    let expected_page = json!({
        // The sender of the newest one has no account any more.
        "proposals": [expected_open(3, Value::Null), expected_open(2, member.clone())],
        "next_after": null,
        "open_count": 2,
    });
    assert_eq!(open, expected_page);
    let asked_for_open = read_proposals(&server, &server.member_token, "?state=open").await;
    assert_eq!(asked_for_open, expected_page);

    let mut expected_closed = expected_open(1, member);
    expected_closed["state"] = json!("declined");
    expected_closed["closed_at"] = json!("2026-12-13T11:30:00Z");
    expected_closed["closed_by"] =
        json!({ "id": owner_user_id(&server).await, "name": OWNER_NAME, "avatar_id": null });
    expected_closed["decline_reason"] = json!(REASON);
    let closed = read_proposals(&server, &server.member_token, "?state=closed").await;
    assert_eq!(
        closed,
        json!({ "proposals": [expected_closed], "next_after": null, "open_count": 2 })
    );
    assert!(everything_but_proposals(&server).await == before);
}

#[tokio::test]
async fn a_list_comes_in_pages_of_50_and_counts_every_open_proposal() {
    let one_more = u64::try_from(PAGE_PROPOSAL_COUNT).expect("a small number") + 1;
    assert_eq!(one_more, 51);
    let numbers: Vec<u64> = (1..=one_more).collect();
    let server = start("pages", &numbers).await;
    let owner_token = &server.owner_token;

    let first_page = read_proposals(&server, owner_token, "").await;
    let newest_ids: Vec<String> = (2..=one_more).rev().map(numbered_id).collect();
    assert_eq!(ids_of(&first_page), newest_ids);
    assert_eq!(first_page["next_after"], numbered_id(2));
    assert_eq!(first_page["open_count"], one_more);

    let rest = format!("?after={}", numbered_id(2));
    let second_page = read_proposals(&server, owner_token, &rest).await;
    assert_eq!(ids_of(&second_page), [numbered_id(1)]);
    assert_eq!(second_page["next_after"], Value::Null);
    assert_eq!(second_page["open_count"], one_more);

    // A full page with nothing behind it.
    send_delete(&server, owner_token, &numbered_id(1)).await;
    let only_page = read_proposals(&server, owner_token, "").await;
    assert_eq!(ids_of(&only_page).len(), PAGE_PROPOSAL_COUNT);
    assert_eq!(only_page["next_after"], Value::Null);
}

#[tokio::test]
async fn a_query_that_names_no_list_is_refused() {
    let server = start("query", &[1]).await;
    for (rest, expected_codes) in [
        ("?state=expired", vec![("state", "state_unknown")]),
        ("?after=%00", vec![("after", "after_invalid")]),
        (
            "?state=all&after=7",
            vec![("state", "state_unknown"), ("after", "after_invalid")],
        ),
        ("?state=open&state=closed", vec![("query", "query_invalid")]),
    ] {
        let path = library_proposals_path(rest);
        let answer = server
            .send(Method::GET, &path, None, Some(&server.owner_token))
            .await;
        assert_invalid_fields(&answer, &expected_codes, rest);
    }
}

#[tokio::test]
async fn one_proposal_has_its_operations_and_what_they_changed_when_it_was_sent() {
    let server = start("one", &[]).await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let sent = proposal_of(&send_proposal(&server, &made.token, &proposal_body()).await);
    let proposal_id = sent["id"].as_str().expect("an id");
    let before = everything_but_proposals(&server).await;

    let mut read = read_proposals(&server, &server.member_token, &format!("/{proposal_id}")).await;
    let stored = server
        .database
        .text_rows("SELECT patch, first_changes FROM proposals", &[])
        .await;
    let fields = read.as_object_mut().expect("an object");
    let ops = fields.remove("ops").expect("the operations");
    let first_changes = fields.remove("first_changes").expect("the first changes");
    assert_eq!(ops[0]["op"], "column.add");
    assert_eq!(ops[0]["column"]["name"], "born_on");
    for (answered, stored_text) in [ops, first_changes].iter().zip(&stored[0]) {
        let stored_value: Value = serde_json::from_str(stored_text).expect("JSON");
        assert_eq!(*answered, stored_value);
    }
    // The rest is what the list has.
    let page = read_proposals(&server, &server.member_token, "").await;
    assert_eq!(page["proposals"], json!([read]));
    assert_eq!(read["message"], "The catalog shows it.");
    assert_eq!(read["sent_by"]["name"], OWNER_NAME);
    assert!(everything_but_proposals(&server).await == before);
}

// AC: PR-04.5
#[tokio::test]
async fn pr_04_5_declining_closes_the_proposal_and_leaves_the_diagram() {
    let server = start("decline", &[1, 2, 3, 4]).await;
    let before = everything_but_proposals(&server).await;
    server.clock.set(fixed_now() + Duration::minutes(5));
    let longest = "\u{1f600}".repeat(REASON_MAX_CHARACTERS);
    let decider =
        json!({ "id": owner_user_id(&server).await, "name": OWNER_NAME, "avatar_id": null });
    for (number, body, expected_reason) in [
        (1, json!({ "reason": longest }), json!(longest)),
        (2, json!({ "reason": null }), Value::Null),
        (3, json!({}), Value::Null),
        (4, json!({ "reason": " \n" }), Value::Null),
    ] {
        let id = numbered_id(number);
        let answer = send_decline(&server, &server.owner_token, &id, &body).await;
        assert_eq!(answer.status, StatusCode::OK, "{number}");
        let proposal = answer.json();
        assert_eq!(proposal["id"], id);
        assert_eq!(proposal["state"], "declined", "{number}");
        assert_eq!(proposal["closed_at"], "2026-12-13T09:35:00Z", "{number}");
        assert_eq!(proposal["closed_by"], decider, "{number}");
        assert!(proposal["decline_reason"] == expected_reason, "{number}");
        let rest = format!("/{id}");
        let read = read_proposals(&server, &server.member_token, &rest).await;
        assert!(read["decline_reason"] == expected_reason, "{number}");
    }
    let open = read_proposals(&server, &server.owner_token, "").await;
    assert_eq!(open["open_count"], 0);
    assert!(everything_but_proposals(&server).await == before);
}

// AC: PR-04.5
#[tokio::test]
async fn pr_04_5_a_reason_that_is_too_long_or_no_text_declines_nothing() {
    let server = start("reason", &[1]).await;
    let contents_before = server.database.contents().await;
    let id = numbered_id(1);
    let too_long = "\u{1f600}".repeat(REASON_MAX_CHARACTERS + 1);
    for (reason, code) in [
        (json!(too_long), "reason_too_long"),
        (json!("before\0after"), "reason_invalid"),
        (json!(7), "reason_invalid"),
    ] {
        let body = json!({ "reason": reason });
        let answer = send_decline(&server, &server.owner_token, &id, &body).await;
        assert_invalid_fields(&answer, &[("reason", code)], code);
    }
    let too_large = json!({ "reason": "a".repeat(MAX_DECLINE_BODY_BYTES) });
    for (body, status, code) in [
        (too_large, StatusCode::PAYLOAD_TOO_LARGE, "body_too_large"),
        (json!("Not now"), StatusCode::BAD_REQUEST, "invalid_json"),
    ] {
        let answer = send_decline(&server, &server.owner_token, &id, &body).await;
        assert_eq!(answer.status, status);
        assert_eq!(answer.error_code(), code);
    }
    assert!(server.database.contents().await == contents_before);
}

// AC: PR-04.6
#[tokio::test]
async fn pr_04_6_a_declined_an_expired_and_an_applied_proposal_open_again() {
    let server = start("reopen", &[1, 2, 3]).await;
    let version_id = server.tag_version("Before", "", 1).await;
    let as_sent = read_proposals(&server, &server.owner_token, "").await;
    declined(&server, &server.member_token, &numbered_id(1), REASON).await;
    set_expiry(&server, 2, "2026-12-13T09:30:00Z").await;
    set_applied(&server, 3, &version_id).await;
    let before = everything_but_proposals(&server).await;
    let closed = read_proposals(&server, &server.owner_token, "?state=closed").await;
    assert_eq!(ids_of(&closed), [3, 2, 1].map(numbered_id));
    for (place, expected_state) in ["applied", "expired", "declined"].iter().enumerate() {
        assert_eq!(closed["proposals"][place]["state"], *expected_state);
    }
    assert_eq!(closed["proposals"][0]["applied_revision"], 2);
    assert_eq!(closed["proposals"][0]["applied_version_id"], version_id);

    for number in 1..=3 {
        let answer = send_reopen(&server, &server.owner_token, &numbered_id(number)).await;
        assert_eq!(answer.status, StatusCode::OK, "{number}");
        assert_eq!(answer.json()["state"], "open", "{number}");
    }
    // Who, when, why, the revision and the version are gone, and all three have 30 days from now.
    let reopened = read_proposals(&server, &server.owner_token, "").await;
    assert_eq!(reopened, as_sent);
    assert!(everything_but_proposals(&server).await == before);
}

// AC: PR-06.2
#[tokio::test]
async fn pr_06_2_reopening_gives_30_days_from_that_moment_and_an_open_one_no_more() {
    let server = start("time", &[1]).await;
    let id = numbered_id(1);
    let owner_token = &server.owner_token;
    declined(&server, owner_token, &id, REASON).await;
    server.clock.set(fixed_now() + Duration::hours(12));
    let reopened = send_reopen(&server, owner_token, &id).await;
    assert_eq!(reopened.status, StatusCode::OK);
    assert_eq!(reopened.json()["expires_at"], "2027-01-12T21:30:00Z");

    server.clock.set(fixed_now() + Duration::hours(18));
    let again = send_reopen(&server, owner_token, &id).await;
    assert_eq!(again.status, StatusCode::OK);
    assert_eq!(again.json(), reopened.json());
}

// AC: PR-01.4, PR-04.6
#[tokio::test]
async fn pr_01_4_reopening_one_beside_100_open_ones_is_refused() {
    let server = start("limit", &[500]).await;
    let owner_token = &server.owner_token;
    declined(&server, owner_token, &numbered_id(500), REASON).await;
    let most = u64::try_from(MOST_OPEN_PROPOSALS).expect("a small number");
    for number in 1..=most {
        add_open_proposal(&server, &numbered_id(number)).await;
    }
    let contents_before = server.database.contents().await;
    let refused = send_reopen(&server, owner_token, &numbered_id(500)).await;
    assert_eq!(refused.status, StatusCode::CONFLICT);
    assert_eq!(refused.error_code(), "too_many_proposals");
    assert!(server.database.contents().await == contents_before);
    let deleted = send_delete(&server, owner_token, &numbered_id(1)).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let reopened = send_reopen(&server, owner_token, &numbered_id(500)).await;
    assert_eq!(reopened.status, StatusCode::OK);
}

// AC: PR-04.7
#[tokio::test]
async fn pr_04_7_a_second_decision_hears_the_state_and_who_made_the_first_when() {
    let server = start("closed", &[1, 2, 3, 4]).await;
    let version_id = server.tag_version("Before", "", 1).await;
    let owner =
        json!({ "id": owner_user_id(&server).await, "name": OWNER_NAME, "avatar_id": null });
    let member = json!({ "id": MEMBER_USER_ID, "name": "Grace Hopper", "avatar_id": null });
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    // Both orders of the two who decide.
    declined(&server, owner_token, &numbered_id(1), REASON).await;
    declined(&server, member_token, &numbered_id(2), REASON).await;
    set_applied(&server, 3, &version_id).await;
    set_expiry(&server, 4, "2026-12-13T09:30:00Z").await;
    let contents_before = server.database.contents().await;
    let closed_at = json!("2026-12-13T09:30:00Z");
    for (number, second_token, state, closed_at, closed_by) in [
        (
            1,
            member_token,
            "declined",
            closed_at.clone(),
            owner.clone(),
        ),
        (2, owner_token, "declined", closed_at.clone(), member),
        (3, member_token, "applied", closed_at, owner),
        (4, owner_token, "expired", Value::Null, Value::Null),
    ] {
        let id = numbered_id(number);
        let answer = send_decline(&server, second_token, &id, &json!({})).await;
        assert_eq!(answer.status, StatusCode::CONFLICT, "{number}");
        assert_eq!(
            answer.json(),
            json!({ "error": {
                "code": "proposal_closed",
                "message": "This proposal is not open any more.",
                "state": state,
                "closed_at": closed_at,
                "closed_by": closed_by,
            } }),
            "{number}"
        );
    }
    assert!(server.database.contents().await == contents_before);
}

// AC: PR-06.1
#[tokio::test]
async fn pr_06_1_an_expired_proposal_is_closed_from_its_second_on() {
    let server = start("expired", &[1, 2]).await;
    let owner_token = &server.owner_token;
    // The server's time is 09:30:00.
    set_expiry(&server, 1, "2026-12-13T09:30:00Z").await;
    set_expiry(&server, 2, "2026-12-13T09:30:01Z").await;
    let open = read_proposals(&server, owner_token, "").await;
    assert_eq!(ids_of(&open), [numbered_id(2)]);
    assert_eq!(open["open_count"], 1);
    let closed = read_proposals(&server, owner_token, "?state=closed").await;
    assert_eq!(ids_of(&closed), [numbered_id(1)]);
    assert_eq!(closed["proposals"][0]["state"], "expired");
    assert_eq!(closed["proposals"][0]["closed_at"], Value::Null);

    server.clock.set(fixed_now() + Duration::seconds(1));
    let open = read_proposals(&server, owner_token, "").await;
    assert_eq!(ids_of(&open), Vec::<&str>::new());
    assert_eq!(open["open_count"], 0);
}

// AC: PR-06.3
#[tokio::test]
async fn pr_06_3_a_deleted_proposal_is_missing_and_the_version_stays() {
    let server = start("delete", &[1, 2, 3]).await;
    let version_id = server.tag_version("Before", "", 1).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    set_applied(&server, 1, &version_id).await;
    declined(&server, owner_token, &numbered_id(2), REASON).await;
    let before = everything_but_proposals(&server).await;
    // An applied, a declined and an open one, anybody's and one's own.
    for (number, session_token) in [(1, owner_token), (2, member_token), (3, member_token)] {
        let id = numbered_id(number);
        let deleted = send_delete(&server, session_token, &id).await;
        assert_eq!(deleted.status, StatusCode::NO_CONTENT, "{number}");
        assert!(deleted.body.is_empty(), "{number}");
        assert_missing(&send_delete(&server, session_token, &id).await, "deleted");
        assert_missing(&send_reopen(&server, session_token, &id).await, "reopened");
        let declined_again = send_decline(&server, session_token, &id, &json!({})).await;
        assert_missing(&declined_again, "declined");
    }
    assert!(everything_but_proposals(&server).await == before);
}

#[tokio::test]
async fn an_id_that_no_proposal_has_is_missing() {
    let server = start("missing", &[1]).await;
    let owner_token = &server.owner_token;
    for unknown_id in [MISSING_DIAGRAM_ID, LIBRARY_ID, "%00", "some-proposal"] {
        let path = library_proposals_path(&format!("/{unknown_id}"));
        let read = server
            .send(Method::GET, &path, None, Some(owner_token))
            .await;
        assert_missing(&read, unknown_id);
        assert_missing(
            &send_decline(&server, owner_token, unknown_id, &json!({})).await,
            unknown_id,
        );
        assert_missing(
            &send_reopen(&server, owner_token, unknown_id).await,
            unknown_id,
        );
        let body = apply_body(&numbered_id(0xe1), &"0".repeat(64));
        assert_missing(
            &send_apply(&server, owner_token, unknown_id, &body).await,
            unknown_id,
        );
        assert_missing(
            &send_delete(&server, owner_token, unknown_id).await,
            unknown_id,
        );
    }
}

#[tokio::test]
async fn no_log_line_has_a_title_a_message_or_a_reason() {
    let server = start("logs", &[]).await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    let _subscriber = tracing::subscriber::set_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        move || log_writer.clone(),
    ));
    let sent = proposal_of(&send_proposal(&server, &made.token, &proposal_body()).await);
    let proposal_id = sent["id"].as_str().expect("an id");
    let owner_token = &server.owner_token;
    let read = read_proposals(&server, owner_token, &format!("/{proposal_id}")).await;
    let digest = digest_on(LIBRARY_DOCUMENT, &read["ops"].to_string());
    declined(&server, owner_token, proposal_id, REASON).await;
    let closed = send_decline(
        &server,
        owner_token,
        proposal_id,
        &json!({ "reason": REASON }),
    )
    .await;
    assert_eq!(closed.status, StatusCode::CONFLICT);
    read_proposals(&server, owner_token, "?state=closed").await;
    send_reopen(&server, owner_token, proposal_id).await;
    for (digest, status) in [
        ("0".repeat(64), StatusCode::CONFLICT),
        (digest, StatusCode::OK),
    ] {
        let body = apply_body(&numbered_id(0xe1), &digest);
        let applied = send_apply(&server, owner_token, proposal_id, &body).await;
        assert_eq!(applied.status, status);
    }
    send_delete(&server, owner_token, proposal_id).await;

    assert!(!captured_logs.lines_with("").is_empty(), "it logs at all");
    for private in ["day of birth", "The catalog", "born_on", "the plan of"] {
        let line_count = captured_logs.lines_with(private).len();
        assert_eq!(line_count, 0, "lines with what somebody wrote");
    }
}
