//! When a mail about a discussion is sent and when it is not (DS-09.6), over the real router and a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a clock the test
//! moves. No assertion message prints an address, a text or an id.

mod common;

use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use axum::extract::FromRef;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::discussions::hearers::DISCUSSION_MAIL_DELAY;
use dbtablesketch_server::features::email::mail_queue::{
    DELAYED_MAIL_CAPACITY, MailMaker, MailOutcome, MailOutcomeReceiver, MailQueueService,
    RETRY_DELAYS,
};
use dbtablesketch_server::features::email::mail_sender::Mail;
use dbtablesketch_server::features::email::mail_text::PasswordResetMail;
use dbtablesketch_server::logging::log_subscriber;
use serde_json::json;
use tokio::sync::Semaphore;

use common::captured_logs::CapturedLogs;
use common::discussion_mails::{DiscussionMailServer, Person};
use common::discussion_steps::{
    delete_message, delete_thread, discussion_count, discussions_path, mention_of, numbered_id,
    read_discussions,
};
use common::keeping_sender::{KeepingSender, refused_for_good, refused_for_now};
use common::sharing_server::LIBRARY_ID;
use common::team_server::MEMBER_USER_ID;

const MENTION: &str = "discussion_mention";
const REPLY: &str = "discussion_reply";
const ONE_SECOND: Duration = Duration::from_secs(1);

/// The two kinds, by whether the message mentions the owner.
const KINDS: [(&str, bool); 2] = [(MENTION, true), (REPLY, false)];

/// Lets the member start a thread on the owner's library, which mails the owner by this kind.
async fn start_with_question(test_name: &str, is_mention: bool) -> DiscussionMailServer {
    let mailed = DiscussionMailServer::start(test_name).await;
    mailed
        .starts(Person::Member, 0x100, 0x200, &question(&mailed, is_mention))
        .await;
    mailed
}

fn question(mailed: &DiscussionMailServer, is_mention: bool) -> String {
    if is_mention {
        format!("Is it complete, {}?", mention_of(&mailed.owner_user_id))
    } else {
        "Is it complete?".to_owned()
    }
}

/// Marks all discussions of the library as read by the owner.
async fn owner_marks_all_read(mailed: &DiscussionMailServer) {
    owner_marks_kind_read(mailed, "discussion").await;
}

/// Marks all threads of one kind in the library as read by the owner.
async fn owner_marks_kind_read(mailed: &DiscussionMailServer, kind: &str) {
    let count = discussion_count(&mailed.server.people).await;
    let body = json!({ "discussion_count": count, "kind": kind }).to_string();
    let path = format!("{}/read", discussions_path(LIBRARY_ID));
    let owner_token = Some(mailed.token(Person::Owner));
    let marked = mailed
        .server
        .send(Method::PUT, &path, Some(&body), owner_token)
        .await;
    assert_eq!(marked.status, StatusCode::NO_CONTENT);
}

// AC: DS-09.6
#[tokio::test]
async fn ds_09_6_a_mail_waits_two_minutes() {
    assert_eq!(DISCUSSION_MAIL_DELAY, Duration::from_secs(120));
    for (kind, is_mention) in KINDS {
        let mailed = start_with_question(&format!("waits-{is_mention}"), is_mention).await;
        assert_eq!(mailed.server.mail_queue.mail_count(), 1, "{kind}");
        let mails = mailed.mails_after(DISCUSSION_MAIL_DELAY - ONE_SECOND).await;
        assert!(mails.is_empty(), "{kind}: too early");
        assert_eq!(mailed.mails_after(ONE_SECOND).await.len(), 1, "{kind}");
        assert_eq!(mailed.server.mail_queue.mail_count(), 0, "{kind}");
        // Reading it afterwards changes nothing.
        mailed.reads(Person::Owner, 0x100, 0x200).await;
        assert_eq!(mailed.heard().await, [("owner", kind)]);
    }
}

// AC: DS-09.6
#[tokio::test]
async fn ds_09_6_nobody_gets_a_mail_about_what_they_have_read_by_then() {
    for (kind, is_mention) in KINDS {
        let mailed = start_with_question(&format!("read-{is_mention}"), is_mention).await;
        mailed.reads(Person::Owner, 0x100, 0x200).await;
        assert!(mailed.heard().await.is_empty(), "{kind}: read");

        let mailed = start_with_question(&format!("all-read-{is_mention}"), is_mention).await;
        owner_marks_all_read(&mailed).await;
        assert!(mailed.heard().await.is_empty(), "{kind}: all read");

        // The first look makes everything count as read but a mention (DS-03.6).
        let mailed = start_with_question(&format!("looked-{is_mention}"), is_mention).await;
        let owner_token = mailed.token(Person::Owner);
        read_discussions(&mailed.server.people, owner_token, "/summary").await;
        let heard_count = usize::from(is_mention);
        assert_eq!(mailed.heard().await.len(), heard_count, "{kind}: looked");
    }
}

// AC: DS-09.6
#[tokio::test]
async fn ds_09_6_a_deleted_message_mails_nobody() {
    for (kind, is_mention) in KINDS {
        let mailed = start_with_question(&format!("thread-gone-{is_mention}"), is_mention).await;
        let people = &mailed.server.people;
        let owner_token = &people.owner_token;
        let deleted = delete_thread(people, owner_token, &numbered_id(0x100)).await;
        assert_eq!(deleted.status, StatusCode::NO_CONTENT);
        assert!(mailed.heard().await.is_empty(), "{kind}: the thread");

        // The first message stays without its text, since there is an answer.
        let mailed = start_with_question(&format!("emptied-{is_mention}"), is_mention).await;
        mailed.answers(Person::Owner, 0x100, 0x201, "Yes.").await;
        let people = &mailed.server.people;
        let (thread_id, message_id) = (numbered_id(0x100), numbered_id(0x200));
        let member_token = &people.member_token;
        let deleted = delete_message(people, member_token, &thread_id, &message_id).await;
        assert_eq!(deleted.status, StatusCode::NO_CONTENT);
        assert_eq!(mailed.heard().await, [("member", REPLY)], "{kind}: emptied");
    }
}

// AC: DS-09.6
#[tokio::test]
async fn ds_09_6_somebody_without_a_level_by_then_gets_no_mail() {
    for (kind, is_mention) in KINDS {
        let mailed = DiscussionMailServer::start_in_team(&format!("level-{is_mention}")).await;
        mailed.starts(Person::Member, 0x100, 0x200, "Why?").await;
        let text = if is_mention {
            format!("Ask {}.", mention_of(MEMBER_USER_ID))
        } else {
            "Because.".to_owned()
        };
        mailed.answers(Person::Owner, 0x100, 0x201, &text).await;
        assert_eq!(mailed.server.mail_queue.mail_count(), 1, "{kind}");
        mailed
            .change(
                "DELETE FROM diagram_user_grants WHERE user_id = ?",
                &[MEMBER_USER_ID],
            )
            .await;
        assert!(mailed.heard().await.is_empty(), "{kind}");
    }
}

// AC: DS-09.4, DS-09.6
#[tokio::test]
async fn ds_09_6_a_mention_that_is_taken_out_mails_nobody_and_one_put_in_again_mails_once() {
    let mailed = start_with_question("taken-out", true).await;
    let with_mention = question(&mailed, true);
    mailed.changes(Person::Member, 0x100, 0x200, "Is it?").await;
    assert!(mailed.heard().await.is_empty(), "taken out");

    mailed
        .changes(Person::Member, 0x100, 0x200, &with_mention)
        .await;
    mailed.changes(Person::Member, 0x100, 0x200, "Is it?").await;
    mailed
        .changes(Person::Member, 0x100, 0x200, &with_mention)
        .await;
    assert_eq!(mailed.server.mail_queue.mail_count(), 2);
    assert_eq!(mailed.heard().await, [("owner", MENTION)]);
}

// AC: DS-09.4, DS-09.6
#[tokio::test]
async fn ds_09_6_a_mention_added_while_the_mail_about_the_message_waits_takes_its_place() {
    let mailed = start_with_question("changed-while-waiting", false).await;
    let with_mention = question(&mailed, true);
    mailed
        .changes(Person::Member, 0x100, 0x200, &with_mention)
        .await;
    assert_eq!(mailed.server.mail_queue.mail_count(), 2);
    assert_eq!(mailed.heard().await, [("owner", MENTION)]);
}

// AC: DS-09.6
#[tokio::test]
async fn ds_09_6_after_an_answers_mail_no_other_goes_out_until_the_thread_is_read() {
    let mailed = start_with_question("one-for-many", false).await;
    mailed
        .answers(Person::Member, 0x100, 0x201, "Or not?")
        .await;
    mailed.answers(Person::Member, 0x100, 0x202, "Hello?").await;
    assert_eq!(mailed.server.mail_queue.mail_count(), 3);
    assert_eq!(
        mailed.heard().await,
        [("owner", REPLY)],
        "three in a minute"
    );

    mailed.answers(Person::Member, 0x100, 0x203, "Well?").await;
    assert_eq!(mailed.heard().await.len(), 1, "still unread");

    // A mention always mails, and another thread is another matter.
    let mention = question(&mailed, true);
    mailed.answers(Person::Member, 0x100, 0x204, &mention).await;
    assert_eq!(mailed.heard().await, [("owner", MENTION), ("owner", REPLY)]);
    mailed
        .starts(Person::Member, 0x101, 0x205, "And this?")
        .await;
    assert_eq!(mailed.heard().await.len(), 3, "another thread");

    mailed.reads(Person::Owner, 0x100, 0x204).await;
    mailed
        .answers(Person::Member, 0x100, 0x206, "Thanks.")
        .await;
    assert_eq!(mailed.heard().await.len(), 4, "read again");
    mailed.answers(Person::Member, 0x100, 0x207, "Bye.").await;
    assert_eq!(mailed.heard().await.len(), 4, "unread again");
    owner_marks_all_read(&mailed).await;
    mailed
        .answers(Person::Member, 0x100, 0x208, "One more.")
        .await;
    assert_eq!(mailed.heard().await.len(), 5, "all read");
}

// AC: DS-12.6
#[tokio::test]
async fn ds_12_6_only_marking_the_canvas_threads_lets_the_next_answer_in_one_mail() {
    let mailed = DiscussionMailServer::start("canvas-thread").await;
    // The first look would mark both kinds.
    let owner_token = mailed.token(Person::Owner);
    read_discussions(&mailed.server.people, owner_token, "/summary").await;
    mailed.starts(Person::Member, 0x100, 0x200, "Why?").await;
    mailed
        .change("UPDATE discussion_threads SET pin_x = 1, pin_y = 2", &[])
        .await;
    assert_eq!(mailed.heard().await, [("owner", REPLY)]);
    owner_marks_kind_read(&mailed, "discussion").await;
    mailed.answers(Person::Member, 0x100, 0x201, "Hello?").await;
    assert_eq!(mailed.heard().await.len(), 1, "still unread");
    owner_marks_kind_read(&mailed, "canvas_thread").await;
    mailed.answers(Person::Member, 0x100, 0x202, "Well?").await;
    assert_eq!(mailed.heard().await.len(), 2, "all read");
}

// AC: DS-09.6
#[tokio::test]
async fn ds_09_6_when_what_was_mailed_about_is_deleted_the_next_answer_mails() {
    let mailed = DiscussionMailServer::start("mailed-deleted").await;
    mailed.starts(Person::Owner, 0x100, 0x200, "Why?").await;
    mailed.answers(Person::Member, 0x100, 0x201, "Hm.").await;
    assert_eq!(mailed.heard().await.len(), 1);
    let people = &mailed.server.people;
    let (thread_id, message_id) = (numbered_id(0x100), numbered_id(0x201));
    let deleted = delete_message(people, &people.member_token, &thread_id, &message_id).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    mailed
        .answers(Person::Member, 0x100, 0x202, "Because.")
        .await;
    assert_eq!(mailed.heard().await.len(), 2);
}

// AC: DS-09.6
#[tokio::test]
async fn ds_09_6_a_mail_that_is_tried_again_keeps_its_thread_and_one_that_fails_gives_it_back() {
    let sender = KeepingSender::new(vec![refused_for_now()], Semaphore::MAX_PERMITS);
    let mailed = DiscussionMailServer::start_with("tried-again", sender).await;
    mailed.starts(Person::Member, 0x100, 0x200, "Why?").await;
    assert!(mailed.mails().await.is_empty(), "refused for now");
    mailed.answers(Person::Member, 0x100, 0x201, "Hello?").await;
    let mails = mailed.mails_after(RETRY_DELAYS[0]).await;
    assert_eq!(mails.len(), 1, "the next try");
    assert_eq!(mailed.heard().await.len(), 1, "the later answer");

    let sender = KeepingSender::new(vec![refused_for_good()], Semaphore::MAX_PERMITS);
    let mailed = DiscussionMailServer::start_with("given-back", sender).await;
    mailed.starts(Person::Member, 0x100, 0x200, "Why?").await;
    assert!(mailed.heard().await.is_empty(), "refused for good");
    mailed.answers(Person::Member, 0x100, 0x201, "Hello?").await;
    assert_eq!(mailed.heard().await, [("owner", REPLY)]);
}

// AC: DS-09.6
#[tokio::test]
async fn ds_09_6_a_kind_that_is_off_claims_no_thread() {
    let mailed = DiscussionMailServer::start("reply-off").await;
    mailed.turn_off(&mailed.owner_user_id, REPLY).await;
    mailed.starts(Person::Member, 0x100, 0x200, "Why?").await;
    assert!(mailed.heard().await.is_empty(), "the kind is off");
    mailed.change("DELETE FROM notification_choices", &[]).await;
    mailed.answers(Person::Member, 0x100, 0x201, "Hello?").await;
    assert_eq!(mailed.heard().await, [("owner", REPLY)]);
}

// AC: DS-09.6, DS-09.7
#[tokio::test]
async fn ds_09_6_without_email_nothing_waits_and_messages_are_stored() {
    let mailed = start_with_question("turned-off", true).await;
    let off = json!({ "enabled": false });
    mailed.server.save_accepted(off).await;
    assert!(mailed.heard().await.is_empty(), "turned off meanwhile");
    let mention = question(&mailed, true);
    mailed.answers(Person::Member, 0x100, 0x201, &mention).await;
    assert_eq!(mailed.server.mail_queue.mail_count(), 0);
    let owner_token = mailed.token(Person::Owner);
    let summary = read_discussions(&mailed.server.people, owner_token, "/summary").await;
    assert_eq!(summary["unread_count"], 1, "the mention is unread");
}

/// A mail that only fills a place.
struct PlaceHolder;

#[async_trait]
impl MailMaker for PlaceHolder {
    fn kind_name(&self) -> &'static str {
        "place_holder"
    }

    async fn make(&self) -> Result<Option<Mail>, AppError> {
        Ok(None)
    }
}

#[async_trait]
impl MailOutcomeReceiver for PlaceHolder {
    async fn receive(&self, _outcome: MailOutcome) {}
}

// AC: DS-09.6, SV-11.6
#[tokio::test]
async fn ds_09_6_1000_mails_wait_beside_the_queue_and_push_out_no_password_reset() {
    assert_eq!(DELAYED_MAIL_CAPACITY, 1000);
    let mailed = DiscussionMailServer::start("full").await;
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    let _subscriber = tracing::subscriber::set_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Info,
        move || log_writer.clone(),
    ));
    let mail_queue = MailQueueService::from_ref(&mailed.server.state());
    for _ in 0..DELAYED_MAIL_CAPACITY {
        mail_queue.enqueue_after(
            DISCUSSION_MAIL_DELAY,
            Box::new(PlaceHolder),
            Arc::new(PlaceHolder),
        );
    }
    let warning = "too many mails are waiting";
    assert!(captured_logs.lines_with(warning).is_empty());

    // The message is stored, and only its mail is dropped.
    mailed.starts(Person::Member, 0x100, 0x200, "Why?").await;
    let warnings = captured_logs.lines_with(warning);
    assert_eq!(warnings.len(), 1);
    assert!(warnings[0].contains("WARN") && warnings[0].contains(REPLY));
    for private in ["example.com", "Library", "Grace", &numbered_id(0x100)] {
        assert!(!warnings[0].contains(private), "what the line names");
    }
    assert_eq!(mailed.server.mail_queue.mail_count(), DELAYED_MAIL_CAPACITY);

    let reset_link = "https://diagrams.example.com/reset-password#token".to_owned();
    let reset = Mail::new(
        "ada@example.com".to_owned(),
        &PasswordResetMail { reset_link },
    );
    mailed.server.enqueue(reset);
    assert_eq!(mailed.mails_after(Duration::ZERO).await.len(), 1);

    // Afterwards there is room again.
    assert_eq!(mailed.mails().await.len(), 1);
    assert_eq!(mailed.server.mail_queue.mail_count(), 0);
    mailed.answers(Person::Member, 0x100, 0x201, "Hello?").await;
    assert_eq!(mailed.mails().await.len(), 2);
}
