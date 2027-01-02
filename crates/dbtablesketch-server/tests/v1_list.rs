//! The diagrams a token lists (AP-02), over the real router and a real database (SQLite, or PostgreSQL
//! when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use std::collections::HashSet;

use axum::http::{Method, StatusCode};
use serde_json::{Value, json};
use time::format_description::well_known::Rfc3339;
use time::{Duration, OffsetDateTime};

use common::fixed_now;
use common::sharing_server::{LIBRARY_DOCUMENT, LIBRARY_ID, SharingServer, respaced_library};
use common::team_server::{MEMBER_USER_ID, TeamServer};
use common::v1_requests::{add_diagram, make_api_token, v1_get};

/// Somebody who never signs in.
const THIRD_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";

const SECOND_TEAM_ID: &str = "second-team";

const CREATED_AT: &str = "2026-12-01T10:00:00Z";

/// A page as it was answered.
struct Page {
    diagrams: Vec<Value>,
    next_cursor: Option<String>,
}

impl Page {
    fn ids(&self) -> Vec<String> {
        self.diagrams.iter().map(id_of).collect()
    }
}

fn id_of(diagram: &Value) -> String {
    diagram["id"].as_str().expect("the id is text").to_owned()
}

/// Reads a page with this query, `?limit=1` for example.
async fn read_page(server: &SharingServer, token: &str, query: &str) -> Page {
    let answer = v1_get(server, &format!("/v1/diagrams{query}"), Some(token)).await;
    assert_eq!(answer.status, StatusCode::OK, "{query}");
    let body = answer.json();
    Page {
        diagrams: body["data"].as_array().expect("a list").clone(),
        next_cursor: body["next_cursor"].as_str().map(str::to_owned),
    }
}

/// Reads the page after this one.
async fn read_next(server: &SharingServer, token: &str, limit: usize, page: &Page) -> Page {
    let cursor = page.next_cursor.as_ref().expect("a page follows");
    read_page(server, token, &format!("?limit={limit}&cursor={cursor}")).await
}

async fn grant(server: &SharingServer, diagram_id: &str, user_id: &str, level: &str) {
    server
        .database
        .execute(
            "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, ?)",
            &[diagram_id, user_id, level],
        )
        .await;
}

async fn revoke_grants(server: &SharingServer, diagram_id: &str) {
    server
        .database
        .execute(
            "DELETE FROM diagram_user_grants WHERE diagram_id = ?",
            &[diagram_id],
        )
        .await;
}

// AC: AP-02.1
#[tokio::test]
async fn ap_02_1_a_token_lists_its_place_and_only_what_its_person_can_open() {
    let team_server = TeamServer::start("v1-list-places").await;
    let server = &team_server.server;
    let owner_id = team_server.owner_user_id.as_str();
    let first_team = team_server.team_id.as_str();
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server
        .add_person(THIRD_USER_ID, "mary@example.com", "member")
        .await;
    team_server
        .change(
            "INSERT INTO teams (id, name) VALUES (?, 'Second')",
            &[SECOND_TEAM_ID],
        )
        .await;
    for (user_id, role) in [(owner_id, "owner"), (MEMBER_USER_ID, "member")] {
        team_server
            .change(
                "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)",
                &[SECOND_TEAM_ID, user_id, role],
            )
            .await;
    }
    for (diagram_id, owner_user_id, team_id) in [
        ("own-of-owner", owner_id, None),
        ("own-of-member", MEMBER_USER_ID, None),
        ("own-of-third", THIRD_USER_ID, None),
        ("first-granted", owner_id, Some(first_team)),
        ("first-hidden", owner_id, Some(first_team)),
        ("second-hidden", owner_id, Some(SECOND_TEAM_ID)),
    ] {
        add_diagram(server, diagram_id, owner_user_id, team_id, CREATED_AT).await;
    }
    grant(server, "first-granted", MEMBER_USER_ID, "comment").await;
    // As a guest: in no place of one's own.
    grant(server, "own-of-third", MEMBER_USER_ID, "admin").await;
    grant(server, "own-of-third", owner_id, "admin").await;

    for (case, session_token, team_id, expected) in [
        (
            "the owner's own",
            &server.owner_token,
            None,
            vec![(LIBRARY_ID, "admin"), ("own-of-owner", "admin")],
        ),
        (
            "the owner's first team",
            &server.owner_token,
            Some(first_team),
            vec![("first-hidden", "admin"), ("first-granted", "admin")],
        ),
        (
            "the owner's second team",
            &server.owner_token,
            Some(SECOND_TEAM_ID),
            vec![("second-hidden", "admin")],
        ),
        (
            "the member's own",
            &server.member_token,
            None,
            vec![("own-of-member", "admin")],
        ),
        (
            "the member's first team",
            &server.member_token,
            Some(first_team),
            vec![("first-granted", "comment")],
        ),
        (
            "the member's second team",
            &server.member_token,
            Some(SECOND_TEAM_ID),
            vec![],
        ),
    ] {
        let made = make_api_token(server, session_token, team_id, "read").await;
        // `limit` as long as the list: a hidden diagram would show as a page that follows.
        for query in [String::new(), format!("?limit={}", expected.len().max(1))] {
            let page = read_page(server, &made.token, &query).await;
            let listed: Vec<(String, &str)> = page
                .diagrams
                .iter()
                .map(|diagram| {
                    let access = diagram["access"].as_str().expect("access is a level");
                    (id_of(diagram), access)
                })
                .collect();
            let expected: Vec<(String, &str)> = expected
                .iter()
                .map(|(id, level)| ((*id).to_owned(), *level))
                .collect();
            assert_eq!(listed, expected, "{case}");
            assert_eq!(page.next_cursor, None, "{case}");
            for diagram in &page.diagrams {
                let path = format!("/v1/diagrams/{}", id_of(diagram));
                let one = v1_get(server, &path, Some(&made.token)).await;
                assert_eq!(one.json()["data"], *diagram, "{case}");
            }
        }
    }
}

// AC: AP-02.2
#[tokio::test]
async fn ap_02_2_a_page_has_up_to_limit_diagrams_and_names_the_next_one() {
    let team_server = TeamServer::start("v1-list-limit").await;
    let server = &team_server.server;
    let owner_id = team_server.owner_user_id.as_str();
    let made = make_api_token(server, &server.owner_token, None, "read").await;
    let token = made.token.as_str();
    // With the library there are 100.
    for number in 1..100 {
        let diagram_id = format!("diagram-{number}");
        add_diagram(server, &diagram_id, owner_id, None, CREATED_AT).await;
    }

    let whole = read_page(server, token, "?limit=100").await;
    assert_eq!(whole.diagrams.len(), 100);
    assert_eq!(whole.next_cursor, None);
    for query in ["", "?limit=50"] {
        let first = read_page(server, token, query).await;
        assert_eq!(first.ids(), whole.ids()[..50]);
        let second = read_next(server, token, 50, &first).await;
        assert_eq!(second.ids(), whole.ids()[50..]);
        assert_eq!(second.next_cursor, None);
    }
    let first = read_page(server, token, "?limit=1").await;
    assert_eq!(first.ids(), whole.ids()[..1]);
    let second = read_next(server, token, 99, &first).await;
    assert_eq!(second.ids(), whole.ids()[1..]);
    assert_eq!(second.next_cursor, None);

    let cursor = first.next_cursor.expect("a page follows");
    for (query, refused_fields) in [
        ("limit=0".to_owned(), vec!["limit"]),
        ("limit=101".to_owned(), vec!["limit"]),
        ("limit=-1".to_owned(), vec!["limit"]),
        ("limit=".to_owned(), vec!["limit"]),
        ("limit=many".to_owned(), vec!["limit"]),
        ("cursor=".to_owned(), vec!["cursor"]),
        ("cursor=first".to_owned(), vec!["cursor"]),
        ("cursor=%FF".to_owned(), vec!["cursor"]),
        (format!("cursor={cursor}A"), vec!["cursor"]),
        (format!("cursor={}", &cursor[1..]), vec!["cursor"]),
        ("limit=0&cursor=first".to_owned(), vec!["cursor", "limit"]),
        ("limit=1&limit=2".to_owned(), vec!["query"]),
    ] {
        let answer = v1_get(server, &format!("/v1/diagrams?{query}"), Some(token)).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{query}");
        assert_eq!(answer.error_code(), "invalid_fields", "{query}");
        let body = answer.json();
        let fields = body["error"]["fields"].as_object().expect("an object");
        let mut names: Vec<&str> = fields.keys().map(String::as_str).collect();
        names.sort_unstable();
        assert_eq!(names, refused_fields, "{query}");
    }
}

/// The time a diagram of the walk was made at: a few share each one, and those of one second differ
/// only in a fraction, which is stored without its last zeros.
fn walk_time(number: usize) -> String {
    let fraction = ["", ".5", ".51", ".123456789", ".000001"][number / 4 % 5];
    format!("2026-12-01T10:00:{:02}{fraction}Z", number / 20)
}

/// An id of the walk, which the databases order alike only byte by byte.
fn walk_id(number: usize) -> String {
    let start = ["a", "B", "ä", "_&/ "][number % 4];
    format!("{start}{number}")
}

// AC: AP-02.3
#[tokio::test]
async fn ap_02_3_a_walk_meets_every_diagram_that_stays_exactly_once() {
    let team_server = TeamServer::start("v1-list-walk").await;
    let server = &team_server.server;
    let owner_id = team_server.owner_user_id.as_str();
    let owner_token = server.owner_token.as_str();
    let made = make_api_token(server, owner_token, None, "read").await;
    // The library is the newest, then come 249 others.
    let mut stored = vec![(fixed_now(), LIBRARY_ID.to_owned())];
    for number in 0..249 {
        let created_at = walk_time(number);
        add_diagram(server, &walk_id(number), owner_id, None, &created_at).await;
        let created_at = OffsetDateTime::parse(&created_at, &Rfc3339).expect("a time");
        stored.push((created_at, walk_id(number)));
    }
    stored.sort_unstable();
    let in_order: Vec<String> = stored.into_iter().rev().map(|(_, id)| id).collect();
    let deleted_ids = [&in_order[50], &in_order[99], &in_order[150], &in_order[249]];

    let mut met = Vec::new();
    let mut page = read_page(server, &made.token, "?limit=100").await;
    let mut pages = 1;
    met.extend(page.ids());
    while page.next_cursor.is_some() {
        server
            .clock
            .set(fixed_now() + Duration::minutes(i64::from(pages)));
        // Saved and renamed, after it was met.
        let renamed = respaced_library().replacen("\"Library\"", "\"Renamed\"", 1);
        server.save(i64::from(pages), &renamed).await;
        // Renamed on a page that is still to come.
        server
            .database
            .execute(
                "UPDATE diagrams SET name = 'Renamed', revision = revision + 1, \
                 updated_at = '2026-12-14T10:00:00Z' WHERE id = ?",
                &[&in_order[220]],
            )
            .await;
        let new_document =
            LIBRARY_DOCUMENT.replacen(LIBRARY_ID, &format!("made-meanwhile-{pages}"), 1);
        let created = server
            .send(
                Method::POST,
                "/api/diagrams",
                Some(&new_document),
                Some(owner_token),
            )
            .await;
        assert_eq!(created.status, StatusCode::CREATED);
        if pages == 1 {
            // One in the page that was read, its last one, whose place the cursor names, and two to come.
            for diagram_id in deleted_ids {
                server
                    .database
                    .execute("DELETE FROM diagrams WHERE id = ?", &[diagram_id])
                    .await;
            }
        }
        page = read_next(server, &made.token, 100, &page).await;
        pages += 1;
        met.extend(page.ids());
    }

    assert_eq!(pages, 3);
    let unique_ids: HashSet<&String> = met.iter().collect();
    assert_eq!(unique_ids.len(), met.len(), "none is met twice");
    // The two deleted before their page are the only ones missing, and nothing new is among them.
    let expected: Vec<String> = in_order
        .iter()
        .filter(|id| **id != in_order[150] && **id != in_order[249])
        .cloned()
        .collect();
    assert_eq!(met, expected);
}

// AC: AP-02.4
#[tokio::test]
async fn ap_02_4_each_page_is_judged_by_the_rights_of_its_moment() {
    let team_server = TeamServer::start("v1-list-rights").await;
    let server = &team_server.server;
    let owner_id = team_server.owner_user_id.as_str();
    let team_id = Some(team_server.team_id.as_str());
    team_server.set_role(MEMBER_USER_ID, "member").await;
    for number in 1..=5 {
        let diagram_id = format!("diagram-{number}");
        add_diagram(server, &diagram_id, owner_id, team_id, CREATED_AT).await;
        if number != 2 {
            grant(server, &diagram_id, MEMBER_USER_ID, "view").await;
        }
    }
    let of_member = make_api_token(server, &server.member_token, team_id, "read").await;
    let token = of_member.token.as_str();

    let first = read_page(server, token, "?limit=1").await;
    assert_eq!(first.ids(), ["diagram-5"]);
    // One is lost, one is gained, and the one the cursor names is lost too.
    revoke_grants(server, "diagram-4").await;
    revoke_grants(server, "diagram-5").await;
    grant(server, "diagram-2", MEMBER_USER_ID, "edit").await;
    let rest = read_next(server, token, 100, &first).await;
    assert_eq!(rest.ids(), ["diagram-3", "diagram-2", "diagram-1"]);
    assert_eq!(rest.diagrams[1]["access"], json!("edit"));

    // Another person's cursor opens nothing of theirs.
    let of_owner = make_api_token(server, &server.owner_token, team_id, "read").await;
    let owners_first = read_page(server, &of_owner.token, "?limit=1").await;
    assert_eq!(owners_first.ids(), ["diagram-5"]);
    let with_owners_cursor = read_next(server, token, 100, &owners_first).await;
    assert_eq!(with_owners_cursor.ids(), rest.ids());

    for number in 1..=3 {
        revoke_grants(server, &format!("diagram-{number}")).await;
    }
    let nothing = read_next(server, token, 100, &first).await;
    assert!(nothing.diagrams.is_empty());
    assert_eq!(nothing.next_cursor, None);
}
