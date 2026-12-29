//! What the tests of the mails about discussions share: a server with email on, whose queue waits on a
//! clock the test moves, the owner and the member of the library with comment on it, and a colleague
//! who never signs in. Everybody's address is confirmed. No assertion message prints an address, a text
//! or an id.

use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::auth::clock::Timer;
use dbtablesketch_server::features::discussions::hearers::DISCUSSION_MAIL_DELAY;
use dbtablesketch_server::features::email::mail_queue::MailQueue;
use serde_json::json;

use super::clock_timer::ClockTimer;
use super::discussion_steps::{
    discussions_path, grant_member, insert_thread, mark_read, message_body, message_path,
    messages_path, numbered_id, owner_user_id, thread_body,
};
use super::email_server::{EmailServer, working_email_settings};
use super::keeping_sender::{KeepingSender, KeptMail};
use super::sharing_server::{LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL};

/// How long a test waits for the background before it fails.
const PATIENCE: Duration = Duration::from_secs(30);

pub const COLLEAGUE_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";
pub const COLLEAGUE_EMAIL: &str = "mary@example.com";

/// Who writes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Person {
    Owner,
    Member,
}

pub struct DiscussionMailServer {
    pub server: EmailServer,
    pub sender: Arc<KeepingSender>,
    pub timer: Arc<ClockTimer>,
    pub owner_user_id: String,
}

impl DiscussionMailServer {
    /// With the library as the owner's personal diagram.
    pub async fn start(test_name: &str) -> Self {
        Self::start_with(test_name, KeepingSender::open()).await
    }

    /// The owner and the colleague have written in another thread before, so that the member, who is a
    /// guest here, may mention them.
    pub async fn start_with(test_name: &str, sender: Arc<KeepingSender>) -> Self {
        let mailed = Self::prepare(test_name, sender).await;
        let earlier_thread_id = numbered_id(0x900);
        let database = &mailed.server.people.database;
        insert_thread(
            database,
            &earlier_thread_id,
            LIBRARY_ID,
            &mailed.owner_user_id,
        )
        .await;
        mailed
            .change(
                "INSERT INTO discussion_messages (id, thread_id, number, author_user_id, text, \
                 created_at, stored_at_count) \
                 VALUES (?, ?, 2, ?, 'Nearly.', '2026-12-13T09:30:00Z', 2)",
                &[&numbered_id(0x901), &earlier_thread_id, COLLEAGUE_USER_ID],
            )
            .await;
        mailed
            .change(
                "UPDATE discussion_threads SET last_message_number = 2, newest_stored_at_count = 2",
                &[],
            )
            .await;
        mailed
            .change(
                "UPDATE diagrams SET discussion_count = 2 WHERE id = ?",
                &[LIBRARY_ID],
            )
            .await;
        mailed
    }

    async fn prepare(test_name: &str, sender: Arc<KeepingSender>) -> Self {
        let mut server = EmailServer::start(&format!("discussion-{test_name}")).await;
        let timer = ClockTimer::new();
        let queue_timer: Arc<dyn Timer> = timer.clone();
        server.mail_queue = Arc::new(MailQueue::with_timer(queue_timer));
        server.mail_sender = sender.clone();
        server.save_accepted(working_email_settings()).await;
        let owner_user_id = owner_user_id(&server.people).await;
        grant_member(&server.people, LIBRARY_ID, AccessLevel::Comment).await;
        let database = &server.people.database;
        database
            .execute(
                "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
                 VALUES (?, 'Mary Shaw', ?, 'unused', 'member', '2026-12-13T09:30:00Z', \
                 '2026-12-13T09:30:00Z')",
                &[COLLEAGUE_USER_ID, COLLEAGUE_EMAIL],
            )
            .await;
        database
            .execute(
                "INSERT INTO diagram_user_grants (diagram_id, user_id, level) \
                 VALUES (?, ?, 'comment')",
                &[LIBRARY_ID, COLLEAGUE_USER_ID],
            )
            .await;
        database
            .execute(
                "UPDATE users SET email_confirmed_at = '2026-12-13T09:30:00Z'",
                &[],
            )
            .await;
        Self {
            server,
            sender,
            timer,
            owner_user_id,
        }
    }

    /// With the library in a team, whose owner is the library's: nobody hears of a thread there only
    /// because the diagram is theirs.
    pub async fn start_in_team(test_name: &str) -> Self {
        let mailed = Self::prepare(test_name, KeepingSender::open()).await;
        let owner_token = Some(mailed.server.people.owner_token.as_str());
        let body = json!({ "name": "Bookbinders" }).to_string();
        let made = mailed
            .server
            .send(Method::POST, "/api/teams", Some(&body), owner_token)
            .await;
        assert_eq!(made.status, StatusCode::CREATED);
        let team = made.json();
        let team_id = team["id"].as_str().expect("a team has an id");
        mailed
            .change(
                "UPDATE diagrams SET team_id = ?, owner_user_id = NULL WHERE id = ?",
                &[team_id, LIBRARY_ID],
            )
            .await;
        mailed
    }

    pub async fn change(&self, sql: &'static str, values: &[&str]) {
        self.server.people.database.execute(sql, values).await;
    }

    pub fn token(&self, person: Person) -> &str {
        match person {
            Person::Owner => &self.server.people.owner_token,
            Person::Member => &self.server.people.member_token,
        }
    }

    async fn sends(
        &self,
        person: Person,
        method: Method,
        path: &str,
        body: &str,
        expected_status: StatusCode,
    ) {
        let token = Some(self.token(person));
        let answer = self.server.send(method, path, Some(body), token).await;
        assert_eq!(answer.status, expected_status, "{person:?}");
    }

    /// Starts a thread about the whole library. Threads and messages are named by their numbers.
    pub async fn starts(&self, person: Person, thread: u64, message: u64, text: &str) {
        let anchor = json!({ "kind": "diagram" });
        let body = thread_body(&numbered_id(thread), &numbered_id(message), &anchor, text);
        let path = discussions_path(LIBRARY_ID);
        self.sends(person, Method::POST, &path, &body, StatusCode::CREATED)
            .await;
    }

    pub async fn answers(&self, person: Person, thread: u64, message: u64, text: &str) {
        let path = messages_path(LIBRARY_ID, &numbered_id(thread));
        let body = message_body(&numbered_id(message), text);
        self.sends(person, Method::POST, &path, &body, StatusCode::CREATED)
            .await;
    }

    pub async fn changes(&self, person: Person, thread: u64, message: u64, text: &str) {
        let path = message_path(&numbered_id(thread), &numbered_id(message));
        let body = json!({ "text": text }).to_string();
        self.sends(person, Method::PUT, &path, &body, StatusCode::OK)
            .await;
    }

    pub async fn reads(&self, person: Person, thread: u64, message: u64) {
        let (thread_id, message_id) = (numbered_id(thread), numbered_id(message));
        let people = &self.server.people;
        let marked = mark_read(people, self.token(person), &thread_id, &message_id).await;
        assert_eq!(marked.status, StatusCode::NO_CONTENT, "{person:?}");
    }

    /// Turns a kind off for a person.
    pub async fn turn_off(&self, user_id: &str, kind_name: &str) {
        self.change(
            "INSERT INTO notification_choices (user_id, kind, is_on) VALUES (?, ?, FALSE)",
            &[user_id, kind_name],
        )
        .await;
    }

    /// Lets this much time pass for the mails, and answers those sent so far once every other one waits
    /// again.
    pub async fn mails_after(&self, length: Duration) -> Vec<KeptMail> {
        self.until_at_rest().await;
        self.timer.advance(length);
        self.until_at_rest().await;
        self.sender.mails()
    }

    /// The mails sent so far, after the time that each waits first.
    pub async fn mails(&self) -> Vec<KeptMail> {
        self.mails_after(DISCUSSION_MAIL_DELAY).await
    }

    /// Who got a mail so far, as [`DiscussionMailServer::mails`], with its kind, in the order of the
    /// names.
    pub async fn heard(&self) -> Vec<(&'static str, &'static str)> {
        let mut heard: Vec<_> = self.mails().await.iter().map(hearer_and_kind).collect();
        heard.sort_unstable();
        heard
    }

    async fn until_at_rest(&self) {
        let started_at = Instant::now();
        while !self
            .timer
            .is_at_rest_with(self.server.mail_queue.mail_count())
        {
            assert!(
                started_at.elapsed() < PATIENCE,
                "a mail is still on its way"
            );
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    }
}

/// The person a mail is to and its kind, which its last link names.
fn hearer_and_kind(mail: &KeptMail) -> (&'static str, &'static str) {
    let person = match mail.recipient.as_str() {
        OWNER_EMAIL => "owner",
        MEMBER_EMAIL => "member",
        COLLEAGUE_EMAIL => "colleague",
        _ => "somebody else",
    };
    let kind = ["discussion_mention", "discussion_reply"]
        .into_iter()
        .find(|kind| mail.text.contains(&format!("/unsubscribe#{kind}.")))
        .unwrap_or("another kind");
    (person, kind)
}
