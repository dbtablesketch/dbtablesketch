//! Invitations sent as mails (TM-09) over the real router and a real database (SQLite, or PostgreSQL
//! when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a fixed clock and a sender that keeps the
//! mails. No assertion message prints an address, a link or an id.

mod common;

use std::io::{self, Write};
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};
use std::time::{Duration as StdDuration, Instant};

use axum::extract::FromRef;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::features::auth::clock::Clock;
use dbtablesketch_server::features::email::mail_queue::{MAIL_QUEUE_CAPACITY, MailQueue};
use dbtablesketch_server::features::email::mail_sender::Mail;
use dbtablesketch_server::features::email::mail_text::TestMail;
use dbtablesketch_server::features::invitations::mail_limits::{
    ADDRESS_LIMIT_WINDOW, INVITER_LIMIT_WINDOW, MAILS_PER_INVITED_ADDRESS, MAILS_PER_INVITER,
};
use dbtablesketch_server::features::invitations::service::InvitationService;
use dbtablesketch_server::logging::log_subscriber;
use serde_json::{Value, json};
use time::Duration;
use tokio::sync::Semaphore;

use common::email_server::{EmailServer, working_email_settings};
use common::invitation_steps::{
    ACCEPT_PATH, NEW_EMAIL, READ_PATH, assert_error, field_names, token_body,
};
use common::keeping_sender::{HeldTimer, KeepingSender, refused_for_good, refused_for_now, settle};
use common::sharing_server::{Answer, LIBRARY_ID, MEMBER_EMAIL, OWNER_NAME, diagram_path};

/// How long a test waits for the background before it fails.
const PATIENCE: StdDuration = StdDuration::from_secs(30);

/// A name that is in no other text of a mail.
const TEAM_NAME: &str = "Bookbinders";

/// What an invitation is to.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Place {
    Team,
    Diagram,
    Instance,
}

const PLACES: [Place; 3] = [Place::Team, Place::Diagram, Place::Instance];

/// Every log line of the test's own thread, which also runs its tasks.
#[derive(Clone, Default)]
struct CapturedLogs(Arc<Mutex<Vec<u8>>>);

impl CapturedLogs {
    fn text(&self) -> String {
        let captured = self.0.lock().expect("the log buffer is not poisoned");
        String::from_utf8_lossy(&captured).into_owned()
    }
}

impl Write for CapturedLogs {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        let mut captured = self.0.lock().expect("the log buffer is not poisoned");
        captured.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

/// A server whose owner invites to a team, to the library in it and to the instance.
struct InvitingServer {
    server: EmailServer,
    team_id: String,
}

impl InvitingServer {
    /// With email on and this sender.
    async fn start(test_name: &str, mail_sender: Arc<KeepingSender>) -> Self {
        let mut inviting = Self::start_without_email(test_name).await;
        inviting.server.mail_sender = mail_sender;
        inviting
            .server
            .save_accepted(working_email_settings())
            .await;
        inviting
    }

    async fn start_without_email(test_name: &str) -> Self {
        let server = EmailServer::start(&format!("invitations-{test_name}")).await;
        let body = json!({ "name": TEAM_NAME }).to_string();
        let owner_token = Some(server.people.owner_token.as_str());
        let made = server
            .send(Method::POST, "/api/teams", Some(&body), owner_token)
            .await;
        assert_eq!(made.status, StatusCode::CREATED);
        let team_id = made.json()["id"]
            .as_str()
            .expect("a team has an id")
            .to_owned();
        server
            .people
            .database
            .execute(
                "UPDATE diagrams SET team_id = ?, owner_user_id = NULL WHERE id = ?",
                &[&team_id, LIBRARY_ID],
            )
            .await;
        Self { server, team_id }
    }

    async fn owner_sends(&self, method: Method, path: &str, body: Option<&str>) -> Answer {
        let owner_token = Some(self.server.people.owner_token.as_str());
        self.server.send(method, path, body, owner_token).await
    }

    fn invitations_path(&self, place: Place) -> String {
        match place {
            Place::Team => format!("/api/teams/{}/invitations", self.team_id),
            Place::Diagram => format!("{}/invitations", diagram_path()),
            Place::Instance => "/api/instance/invitations".to_owned(),
        }
    }

    /// The owner's invitation of this email, with these fields beside it.
    async fn invite_with(&self, place: Place, email: &str, other_fields: &Value) -> Value {
        let mut body = match place {
            Place::Team => json!({ "email": email, "role": "admin" }),
            Place::Diagram => json!({ "email": email, "level": "comment" }),
            Place::Instance => json!({ "email": email }),
        };
        for (name, value) in other_fields.as_object().expect("the fields are an object") {
            body[name] = value.clone();
        }
        let made = self
            .owner_sends(
                Method::POST,
                &self.invitations_path(place),
                Some(&body.to_string()),
            )
            .await;
        assert_eq!(made.status, StatusCode::CREATED, "{place:?}");
        made.json()
    }

    async fn invite(&self, place: Place, email: &str) -> Value {
        self.invite_with(place, email, &json!({})).await
    }

    async fn send_again(&self, place: Place, invitation_id: &str) -> Answer {
        let path = format!(
            "{}/{invitation_id}/send-again",
            self.invitations_path(place)
        );
        self.owner_sends(Method::POST, &path, None).await
    }

    /// The mail status of each pending invitation, by email.
    async fn listed_statuses(&self, place: Place) -> Vec<Value> {
        let path = match place {
            Place::Diagram => format!("{}/access", diagram_path()),
            Place::Team | Place::Instance => self.invitations_path(place),
        };
        let listed = self.owner_sends(Method::GET, &path, None).await;
        assert_eq!(listed.status, StatusCode::OK, "{place:?}");
        let body = listed.json();
        let invitations = match place {
            Place::Diagram => &body["invitations"],
            Place::Team | Place::Instance => &body,
        };
        invitations
            .as_array()
            .expect("the invitations are a list")
            .iter()
            .map(|invitation| invitation["email_status"].clone())
            .collect()
    }

    /// Waits until every mail is sent or dropped, and that is stored.
    async fn settle(&self) {
        settle(&self.server.mail_queue).await;
    }

    /// What the link's page answers to somebody signed out.
    async fn open(&self, link: &str) -> Answer {
        let (_, token) = link.split_once('#').expect("the token is after the #");
        self.server
            .send(Method::POST, READ_PATH, Some(&token_body(token)), None)
            .await
    }

    fn advance(&self, length: Duration) {
        let clock = &self.server.people.clock;
        clock.set(clock.now() + length);
    }
}

fn text_of<'a>(made: &'a Value, field_name: &str) -> &'a str {
    made[field_name].as_str().expect("the field is a text")
}

// AC: TM-09.1
#[tokio::test]
async fn tm_09_1_inviting_sends_the_link_of_the_answer_whoever_has_an_account() {
    for place in PLACES {
        let sender = KeepingSender::open();
        let inviting = InvitingServer::start("sent", sender.clone()).await;
        let mut answered_names = Vec::new();
        for (index, email) in [NEW_EMAIL, MEMBER_EMAIL].into_iter().enumerate() {
            let made = inviting.invite(place, email).await;
            assert_eq!(made["email_status"], "queued", "{place:?}");
            answered_names.push(field_names(&made));
            inviting.settle().await;
            let mails = sender.mails();
            assert_eq!(mails.len(), index + 1, "{place:?}");
            assert!(mails[index].recipient == email, "{place:?}: the address");
            let link = text_of(&made, "link");
            assert!(link.starts_with("https://diagrams.example.com/invite#"));
            assert!(mails[index].link() == link, "{place:?}: the same link");
            assert_eq!(inviting.open(link).await.status, StatusCode::OK);
        }
        assert_eq!(answered_names[0], answered_names[1], "{place:?}");
    }
}

// AC: TM-09.1
#[tokio::test]
async fn tm_09_1_nothing_is_sent_when_the_request_says_so() {
    let sender = KeepingSender::open();
    let inviting = InvitingServer::start("not-wanted", sender.clone()).await;
    for place in PLACES {
        let made = inviting
            .invite_with(place, NEW_EMAIL, &json!({ "send_email": false }))
            .await;
        assert_eq!(made["email_status"], "not_sent", "{place:?}");
        assert_eq!(
            inviting.open(text_of(&made, "link")).await.status,
            StatusCode::OK
        );
        assert_eq!(inviting.listed_statuses(place).await, ["not_sent"]);
    }
    inviting.settle().await;
    assert!(sender.mails().is_empty());
}

// AC: TM-09.2
#[tokio::test]
async fn tm_09_2_with_email_off_an_invitation_is_made_with_its_link() {
    let inviting = InvitingServer::start_without_email("off").await;
    for place in PLACES {
        let made = inviting
            .invite_with(place, NEW_EMAIL, &json!({ "send_email": true }))
            .await;
        assert_eq!(made["email_status"], "not_sent", "{place:?}");
        let again = inviting.send_again(place, text_of(&made, "id")).await;
        assert_eq!(again.status, StatusCode::OK, "{place:?}");
        let again = again.json();
        assert_eq!(again["email_status"], "not_sent", "{place:?}");
        assert_eq!(
            inviting.open(text_of(&again, "link")).await.status,
            StatusCode::OK
        );
    }
    assert_eq!(inviting.server.mail_queue.mail_count(), 0);
}

// AC: TM-09.3, TM-06.3
#[tokio::test]
async fn tm_09_3_the_mail_says_who_invites_to_what_and_until_when() {
    for place in PLACES {
        let sender = KeepingSender::open();
        let inviting = InvitingServer::start("text", sender.clone()).await;
        let mut texts = Vec::new();
        for email in [NEW_EMAIL, MEMBER_EMAIL] {
            let made = inviting.invite(place, email).await;
            inviting.settle().await;
            let mail = sender.mails().pop().expect("a mail arrived");
            let right = match place {
                Place::Team => format!("to the team {TEAM_NAME} on DBTableSketch, as an admin."),
                Place::Diagram => {
                    "to view and comment on the diagram Library on DBTableSketch.".to_owned()
                }
                Place::Instance => "to DBTableSketch, as a member of the server.".to_owned(),
            };
            for part in [
                format!("{OWNER_NAME} invited you {right}"),
                "until 20 December 2026, 09:30 UTC.".to_owned(),
            ] {
                assert!(mail.text.contains(&part), "{place:?} says: {part}");
            }
            assert!(mail.subject.starts_with(OWNER_NAME), "{place:?}");
            if place == Place::Diagram {
                let names_the_team =
                    mail.text.contains(TEAM_NAME) || mail.subject.contains(TEAM_NAME);
                assert!(!names_the_team, "a guest reads the team's name");
            }
            texts.push(mail.text.replace(text_of(&made, "link"), ""));
        }
        assert!(
            texts[0] == texts[1],
            "{place:?}: the mail tells of an account"
        );
    }
}

// AC: TM-09.4
#[tokio::test]
async fn tm_09_4_the_list_says_what_became_of_each_mail() {
    for (index, (failures, expected_status)) in
        [(Vec::new(), "sent"), (vec![refused_for_good()], "not_sent")]
            .into_iter()
            .enumerate()
    {
        for place in PLACES {
            let case = format!("{place:?}, {expected_status}");
            let sender = KeepingSender::new(failures.clone(), 0);
            let inviting = InvitingServer::start(&format!("list-{index}"), sender.clone()).await;
            let made = inviting.invite(place, NEW_EMAIL).await;
            assert_eq!(inviting.listed_statuses(place).await, ["queued"], "{case}");
            sender.gate.add_permits(1);
            inviting.settle().await;
            assert_eq!(
                inviting.listed_statuses(place).await,
                [expected_status],
                "{case}"
            );
            // The link works with and without the mail.
            let opened = inviting.open(text_of(&made, "link")).await;
            assert_eq!(opened.status, StatusCode::OK, "{case}");
        }
    }
}

// AC: TM-09.4
#[tokio::test]
async fn tm_09_4_an_invitation_from_before_the_mails_has_no_status() {
    let inviting = InvitingServer::start("before", KeepingSender::open()).await;
    inviting.invite(Place::Team, NEW_EMAIL).await;
    inviting.settle().await;
    inviting
        .server
        .people
        .database
        .execute("UPDATE invitations SET email_status = NULL", &[])
        .await;
    assert_eq!(inviting.listed_statuses(Place::Team).await, [Value::Null]);
}

// AC: TM-09.4
#[tokio::test]
async fn tm_09_4_sending_again_makes_a_new_link_and_ends_the_old_one() {
    let sender = KeepingSender::open();
    let inviting = InvitingServer::start("again", sender.clone()).await;
    for place in PLACES {
        let made = inviting.invite(place, NEW_EMAIL).await;
        inviting.settle().await;
        inviting.advance(Duration::days(1));
        let again = inviting.send_again(place, text_of(&made, "id")).await;
        assert_eq!(again.status, StatusCode::OK, "{place:?}");
        let again = again.json();
        assert_eq!(field_names(&again), field_names(&made), "{place:?}");
        assert!(again["id"] == made["id"], "{place:?}: another invitation");
        assert_eq!(again["email_status"], "queued", "{place:?}");
        assert!(
            text_of(&again, "expires_at") > text_of(&made, "expires_at"),
            "{place:?}: the time starts anew"
        );
        inviting.settle().await;
        let mail = sender.mails().pop().expect("a mail arrived");
        assert!(mail.recipient == NEW_EMAIL, "{place:?}: the address");
        assert!(
            mail.link() == text_of(&again, "link"),
            "{place:?}: the link"
        );
        assert_eq!(inviting.listed_statuses(place).await, ["sent"], "{place:?}");

        let old_answer = inviting.open(text_of(&made, "link")).await;
        let case = format!("{place:?}: the old link");
        assert_error(
            &old_answer,
            StatusCode::NOT_FOUND,
            "invitation_not_found",
            &case,
        );
        let new_answer = inviting.open(text_of(&again, "link")).await;
        assert_eq!(new_answer.status, StatusCode::OK, "{place:?}");
    }
    assert_eq!(sender.mails().len(), 2 * PLACES.len());
}

// AC: TM-09.4
#[tokio::test]
async fn tm_09_4_only_an_invitation_of_the_same_place_is_sent_again() {
    let sender = KeepingSender::open();
    let inviting = InvitingServer::start("elsewhere", sender.clone()).await;
    let mut invitation_ids = Vec::new();
    for place in PLACES {
        let made = inviting
            .invite_with(place, NEW_EMAIL, &json!({ "send_email": false }))
            .await;
        invitation_ids.push((place, text_of(&made, "id").to_owned()));
    }
    let contents_before = inviting.server.people.database.contents().await;
    for place in PLACES {
        for (other_place, invitation_id) in &invitation_ids {
            if place == *other_place {
                continue;
            }
            let refused = inviting.send_again(place, invitation_id).await;
            assert_error(
                &refused,
                StatusCode::NOT_FOUND,
                "invitation_not_found",
                &format!("{place:?}, one of {other_place:?}"),
            );
        }
    }
    let contents = inviting.server.people.database.contents().await;
    assert!(
        contents == contents_before,
        "a refused request changed a table"
    );
    assert!(sender.mails().is_empty());
}

// AC: TM-09.4
#[tokio::test]
async fn tm_09_4_the_mail_of_an_older_link_says_nothing_about_a_newer_one() {
    let sender = KeepingSender::new(vec![refused_for_good()], 0);
    let inviting = InvitingServer::start("older-link", sender.clone()).await;
    let made = inviting.invite(Place::Team, NEW_EMAIL).await;
    let started_at = Instant::now();
    // Until the first mail is with the sender, so that it is the one that fails.
    while sender.arrived_count.load(Ordering::SeqCst) == 0 {
        assert!(started_at.elapsed() < PATIENCE, "the first mail never came");
        tokio::time::sleep(StdDuration::from_millis(5)).await;
    }
    let again = inviting.send_again(Place::Team, text_of(&made, "id")).await;
    assert_eq!(again.status, StatusCode::OK);
    sender.gate.add_permits(1);
    while inviting.server.mail_queue.mail_count() > 1 {
        assert!(
            started_at.elapsed() < PATIENCE,
            "the first mail still waits"
        );
        tokio::time::sleep(StdDuration::from_millis(5)).await;
    }
    assert_eq!(inviting.listed_statuses(Place::Team).await, ["queued"]);
    sender.gate.add_permits(1);
    inviting.settle().await;
    assert_eq!(inviting.listed_statuses(Place::Team).await, ["sent"]);
}

// AC: TM-09.4
#[tokio::test]
async fn tm_09_4_a_waiting_mail_whose_link_works_no_more_is_dropped() {
    for place in PLACES {
        for ending in ["sent again", "revoked", "accepted", "without rights"] {
            if place == Place::Instance && ending != "revoked" && ending != "sent again" {
                continue;
            }
            let case = format!("{place:?}, {ending}");
            let sender = KeepingSender::new(vec![refused_for_now()], Semaphore::MAX_PERMITS);
            let mut inviting = InvitingServer::start("ended", sender.clone()).await;
            let timer = HeldTimer::new();
            inviting.server.mail_queue = Arc::new(MailQueue::with_timer(timer.clone()));
            let made = inviting.invite(place, MEMBER_EMAIL).await;
            timer.until_waits(1).await;

            let path = format!(
                "{}/{}",
                inviting.invitations_path(place),
                text_of(&made, "id")
            );
            let (_, token) = text_of(&made, "link")
                .split_once('#')
                .expect("the token is after the #");
            let ended_status = match ending {
                "sent again" => {
                    let again = inviting.send_again(place, text_of(&made, "id")).await;
                    again.status
                }
                "revoked" => {
                    let revoked = inviting.owner_sends(Method::DELETE, &path, None).await;
                    revoked.status
                }
                "accepted" => {
                    let member_token = Some(inviting.server.people.member_token.as_str());
                    let body = token_body(token);
                    let accepted = inviting
                        .server
                        .send(Method::POST, ACCEPT_PATH, Some(&body), member_token)
                        .await;
                    accepted.status
                }
                _ => {
                    let database = &inviting.server.people.database;
                    let sql = "UPDATE team_members SET role = 'member'";
                    database.execute(sql, &[]).await;
                    StatusCode::OK
                }
            };
            assert!(ended_status.is_success(), "{case}");
            timer.end_wait();
            inviting.settle().await;
            let mails = sender.mails();
            assert_eq!(mails.len(), usize::from(ending == "sent again"), "{case}");
            assert!(
                mails.iter().all(|mail| !mail.text.contains(token)),
                "{case}: the old link was sent"
            );
        }
    }
}

// AC: TM-09.4
#[tokio::test]
async fn tm_09_4_a_mail_that_waited_when_the_server_stopped_was_not_sent() {
    let sender = KeepingSender::closed();
    let mut inviting = InvitingServer::start("restart", sender.clone()).await;
    let mut links = Vec::new();
    for place in PLACES {
        let made = inviting.invite(place, NEW_EMAIL).await;
        links.push(text_of(&made, "link").to_owned());
    }
    assert_eq!(inviting.server.mail_queue.stop(), PLACES.len());

    inviting.server.mail_queue = Arc::new(MailQueue::default());
    InvitationService::from_ref(&inviting.server.state())
        .give_up_waiting_emails()
        .await
        .expect("the statuses are stored");
    for (place, link) in PLACES.into_iter().zip(links) {
        assert_eq!(
            inviting.listed_statuses(place).await,
            ["not_sent"],
            "{place:?}"
        );
        assert_eq!(inviting.open(&link).await.status, StatusCode::OK);
    }
    assert!(sender.mails().is_empty());
}

// AC: TM-09.4, SV-11.6
#[tokio::test]
async fn tm_09_4_an_invitation_whose_mail_finds_the_queue_full_is_made_and_not_sent() {
    let sender = KeepingSender::closed();
    let inviting = InvitingServer::start("full", sender.clone()).await;
    for _ in 0..MAIL_QUEUE_CAPACITY {
        inviting
            .server
            .enqueue(Mail::new("other@example.com".to_owned(), &TestMail));
    }
    for place in PLACES {
        let made = inviting.invite(place, NEW_EMAIL).await;
        assert_eq!(made["email_status"], "not_sent", "{place:?}");
        assert_eq!(inviting.listed_statuses(place).await, ["not_sent"]);
        let opened = inviting.open(text_of(&made, "link")).await;
        assert_eq!(opened.status, StatusCode::OK, "{place:?}");
    }
}

// AC: TM-09.5
#[tokio::test]
async fn tm_09_5_one_person_sends_20_mails_an_hour() {
    assert_eq!(MAILS_PER_INVITER, 20);
    assert_eq!(INVITER_LIMIT_WINDOW, Duration::hours(1));
    let sender = KeepingSender::open();
    let inviting = InvitingServer::start("hour", sender.clone()).await;
    // The three kinds count together.
    for (number, place) in PLACES
        .into_iter()
        .cycle()
        .take(MAILS_PER_INVITER)
        .enumerate()
    {
        let made = inviting
            .invite(place, &format!("person-{number}@example.com"))
            .await;
        assert_eq!(made["email_status"], "queued", "number {number}");
    }
    inviting.advance(INVITER_LIMIT_WINDOW - Duration::seconds(1));
    for place in PLACES {
        let made = inviting.invite(place, NEW_EMAIL).await;
        assert_eq!(made["email_status"], "not_sent", "{place:?}");
        let opened = inviting.open(text_of(&made, "link")).await;
        assert_eq!(opened.status, StatusCode::OK, "{place:?}");
    }
    inviting.settle().await;
    assert_eq!(sender.mails().len(), MAILS_PER_INVITER);

    inviting.advance(Duration::seconds(1));
    let made = inviting.invite(Place::Team, NEW_EMAIL).await;
    assert_eq!(made["email_status"], "queued");
}

// AC: TM-09.5
#[tokio::test]
async fn tm_09_5_one_person_sends_3_mails_a_day_to_one_address() {
    assert_eq!(MAILS_PER_INVITED_ADDRESS, 3);
    assert_eq!(ADDRESS_LIMIT_WINDOW, Duration::days(1));
    let sender = KeepingSender::open();
    let inviting = InvitingServer::start("day", sender.clone()).await;
    let first = inviting.invite(Place::Team, NEW_EMAIL).await;
    // Each mail goes out before its link is replaced, which would drop it.
    inviting.settle().await;
    let invitation_id = text_of(&first, "id");
    // Sending again counts too, and so does the address in other letters.
    let second = inviting.send_again(Place::Team, invitation_id).await;
    assert_eq!(second.json()["email_status"], "queued");
    inviting.settle().await;
    let third = inviting.invite(Place::Diagram, "NEW@Example.com").await;
    assert_eq!(third["email_status"], "queued");

    inviting.advance(ADDRESS_LIMIT_WINDOW - Duration::seconds(1));
    let fourth = inviting.send_again(Place::Team, invitation_id).await;
    assert_eq!(fourth.status, StatusCode::OK);
    let fourth = fourth.json();
    assert_eq!(fourth["email_status"], "not_sent");
    let opened = inviting.open(text_of(&fourth, "link")).await;
    assert_eq!(opened.status, StatusCode::OK);
    assert_eq!(inviting.listed_statuses(Place::Team).await, ["not_sent"]);
    let other = inviting.invite(Place::Team, "other@example.com").await;
    assert_eq!(other["email_status"], "queued", "another address");

    inviting.advance(Duration::seconds(1));
    let fifth = inviting.send_again(Place::Team, invitation_id).await;
    assert_eq!(fifth.json()["email_status"], "queued");
    inviting.settle().await;
    assert_eq!(sender.mails().len(), 5);
}

// AC: TM-09.5
#[tokio::test]
async fn tm_09_5_a_refused_request_counts_for_nothing() {
    let inviting = InvitingServer::start("refused", KeepingSender::open()).await;
    for _ in 0..MAILS_PER_INVITER {
        let refused = inviting.send_again(Place::Team, "no-such-invitation").await;
        assert_eq!(refused.status, StatusCode::NOT_FOUND);
    }
    let made = inviting.invite(Place::Team, NEW_EMAIL).await;
    assert_eq!(made["email_status"], "queued");
}

// AC: SV-11.6
#[tokio::test]
async fn sv_11_6_no_table_and_no_log_line_holds_the_token_or_the_text_of_an_invitations_mail() {
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    let _subscriber = tracing::subscriber::set_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Debug,
        move || log_writer.clone(),
    ));
    let sender = KeepingSender::new(vec![refused_for_good()], Semaphore::MAX_PERMITS);
    let inviting = InvitingServer::start("secrets", sender.clone()).await;
    let mut tokens = Vec::new();
    for place in PLACES {
        let made = inviting.invite(place, NEW_EMAIL).await;
        let (_, token) = text_of(&made, "link")
            .split_once('#')
            .expect("the token is after the #");
        tokens.push(token.to_owned());
        inviting.settle().await;
    }
    let logs = captured_logs.text();
    assert!(
        logs.contains("team_invitation"),
        "the failed mail is logged"
    );
    let tables = format!("{:?}", inviting.server.people.database.contents().await);
    for (place, text) in [("a log line", &logs), ("a table", &tables)] {
        assert!(!text.contains("invited you"), "{place} holds a mail's text");
        assert!(
            tokens.iter().all(|token| !text.contains(token)),
            "{place} holds a token"
        );
    }
    assert!(!logs.contains(NEW_EMAIL), "a log line holds the address");
}
