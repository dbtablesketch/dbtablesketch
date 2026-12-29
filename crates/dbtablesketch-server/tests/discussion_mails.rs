//! Who gets a mail about a message in a discussion, and what it says (DS-09.4, DS-09.5), over the real
//! router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set),
//! with a sender that keeps the mails. No assertion message prints an address, a text or an id.

mod common;

use axum::http::{Method, StatusCode};
use serde_json::json;

use common::discussion_mails::{COLLEAGUE_USER_ID, DiscussionMailServer, Person};
use common::discussion_steps::{
    discussions_path, insert_thread, mention_of, message_body, messages_path, numbered_id,
};
use common::sharing_server::{LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_NAME};
use common::team_server::MEMBER_USER_ID;

const MENTION: &str = "discussion_mention";
const REPLY: &str = "discussion_reply";

// AC: DS-09.4
#[tokio::test]
async fn ds_09_4_a_mention_mails_the_person_mentioned() {
    let mailed = DiscussionMailServer::start_in_team("mention").await;
    let text = format!("Is it complete, {}?", mention_of(MEMBER_USER_ID));
    mailed.starts(Person::Owner, 0x100, 0x200, &text).await;
    assert_eq!(mailed.heard().await, [("member", MENTION)]);

    let text = format!("Ask {}.", mention_of(COLLEAGUE_USER_ID));
    mailed.answers(Person::Owner, 0x100, 0x201, &text).await;
    // The member was mentioned in the thread, so they take part in it.
    assert_eq!(
        mailed.heard().await,
        [
            ("colleague", MENTION),
            ("member", MENTION),
            ("member", REPLY)
        ]
    );
}

// AC: DS-09.4
#[tokio::test]
async fn ds_09_4_a_message_mails_whoever_started_the_thread() {
    let mailed = DiscussionMailServer::start_in_team("starter").await;
    let thread_id = numbered_id(0x100);
    let database = &mailed.server.people.database;
    insert_thread(database, &thread_id, LIBRARY_ID, COLLEAGUE_USER_ID).await;
    // Only the thread names them now, not its first message.
    mailed
        .change(
            "UPDATE discussion_messages SET author_user_id = NULL WHERE thread_id = ?",
            &[&thread_id],
        )
        .await;
    mailed.answers(Person::Member, 0x100, 0x201, "Yes.").await;
    assert_eq!(mailed.heard().await, [("colleague", REPLY)]);
}

// AC: DS-09.4
#[tokio::test]
async fn ds_09_4_a_message_mails_those_who_wrote_in_the_thread() {
    let mailed = DiscussionMailServer::start_in_team("writers").await;
    let thread_id = numbered_id(0x100);
    let database = &mailed.server.people.database;
    insert_thread(database, &thread_id, LIBRARY_ID, COLLEAGUE_USER_ID).await;
    mailed
        .change(
            "UPDATE discussion_threads SET started_by = NULL WHERE id = ?",
            &[&thread_id],
        )
        .await;
    mailed.answers(Person::Member, 0x100, 0x201, "Yes.").await;
    assert_eq!(mailed.heard().await, [("colleague", REPLY)]);
    mailed.answers(Person::Owner, 0x100, 0x202, "Good.").await;
    assert_eq!(
        mailed.heard().await,
        [("colleague", REPLY), ("member", REPLY)]
    );
}

// AC: DS-09.4
#[tokio::test]
async fn ds_09_4_every_thread_of_a_personal_diagram_mails_its_owner() {
    let mailed = DiscussionMailServer::start("personal").await;
    mailed.starts(Person::Member, 0x100, 0x200, "Why?").await;
    assert_eq!(mailed.heard().await, [("owner", REPLY)]);

    let in_team = DiscussionMailServer::start_in_team("not-personal").await;
    in_team.starts(Person::Member, 0x100, 0x200, "Why?").await;
    assert!(in_team.heard().await.is_empty(), "a diagram of a team");
}

// AC: DS-09.4
#[tokio::test]
async fn ds_09_4_nobody_gets_a_mail_for_their_own_message_or_two_for_one() {
    let mailed = DiscussionMailServer::start("once").await;
    mailed.starts(Person::Owner, 0x100, 0x200, "Why?").await;
    assert!(mailed.heard().await.is_empty(), "their own message");

    // The owner started the thread, has written in it, owns the diagram and is mentioned.
    let text = format!("Ask {}.", mention_of(&mailed.owner_user_id));
    mailed.answers(Person::Member, 0x100, 0x201, &text).await;
    assert_eq!(mailed.heard().await, [("owner", MENTION)]);

    // The same request again stores nothing and mails nobody.
    let path = messages_path(LIBRARY_ID, &numbered_id(0x100));
    let body = message_body(&numbered_id(0x201), &text);
    let member_token = Some(mailed.token(Person::Member));
    let sent_again = mailed
        .server
        .send(Method::POST, &path, Some(&body), member_token)
        .await;
    assert!(sent_again.status.is_success());
    assert_eq!(mailed.heard().await.len(), 1, "sent again");
}

// AC: DS-09.4
#[tokio::test]
async fn ds_09_4_a_mention_goes_before_an_answer_also_when_mentions_are_off() {
    let mailed = DiscussionMailServer::start("mentions-off").await;
    mailed.turn_off(&mailed.owner_user_id, MENTION).await;
    let text = format!("Ask {}.", mention_of(&mailed.owner_user_id));
    mailed.starts(Person::Member, 0x100, 0x200, &text).await;
    assert!(mailed.heard().await.is_empty(), "a mention");
    mailed
        .answers(Person::Member, 0x100, 0x201, "Please.")
        .await;
    assert_eq!(mailed.heard().await, [("owner", REPLY)]);
}

// AC: DS-09.4
#[tokio::test]
async fn ds_09_4_a_changed_message_mails_only_whom_it_newly_mentions() {
    let mailed = DiscussionMailServer::start("changed").await;
    let first_text = format!("Ask {}.", mention_of(&mailed.owner_user_id));
    mailed
        .starts(Person::Member, 0x100, 0x200, &first_text)
        .await;
    assert_eq!(mailed.heard().await, [("owner", MENTION)]);

    let second_text = format!("{first_text} Soon.");
    mailed
        .changes(Person::Member, 0x100, 0x200, &second_text)
        .await;
    assert_eq!(mailed.heard().await.len(), 1, "nobody new");

    let third_text = format!("{second_text} Or {}.", mention_of(COLLEAGUE_USER_ID));
    mailed
        .changes(Person::Member, 0x100, 0x200, &third_text)
        .await;
    assert_eq!(
        mailed.heard().await,
        [("colleague", MENTION), ("owner", MENTION)]
    );
}

// AC: DS-09.5
#[tokio::test]
async fn ds_09_5_a_mail_says_who_wrote_where_and_why_and_nothing_of_the_message() {
    let mailed = DiscussionMailServer::start("text").await;
    let anchor = json!({ "kind": "table", "id": "books" });
    let text = format!("Rename the shelfmark, {}!", mention_of(MEMBER_USER_ID));
    let body = json!({
        "thread_id": numbered_id(0x100),
        "message_id": numbered_id(0x200),
        "anchor": anchor,
        "text": text,
    })
    .to_string();
    let started = mailed
        .server
        .send(
            Method::POST,
            &discussions_path(LIBRARY_ID),
            Some(&body),
            Some(mailed.token(Person::Owner)),
        )
        .await;
    assert_eq!(started.status, StatusCode::CREATED);
    let answer = "The shelfmark stays.";
    mailed.answers(Person::Member, 0x100, 0x201, answer).await;
    let mails = mailed.mails().await;
    assert_eq!(mails.len(), 2);

    let link = format!(
        "https://diagrams.example.com/d/{LIBRARY_ID}?discussion={}",
        numbered_id(0x100)
    );
    for (kind, subject, sentence) in [
        (
            MENTION,
            format!("{OWNER_NAME} mentioned you in Library"),
            format!("{OWNER_NAME} mentioned you in a discussion of the diagram Library"),
        ),
        (
            REPLY,
            "Grace Hopper wrote in a discussion of Library".to_owned(),
            "Grace Hopper wrote in a discussion of the diagram Library".to_owned(),
        ),
    ] {
        let mail = mails
            .iter()
            .find(|mail| mail.subject == subject)
            .unwrap_or_else(|| panic!("{kind}: no mail has the subject"));
        assert!(mail.link() == link, "{kind}: the link");
        let unsubscribe_start = format!("https://diagrams.example.com/unsubscribe#{kind}.");
        for (part_name, part) in [("text", &mail.text), ("HTML", &mail.html)] {
            assert!(part.contains(&sentence), "{kind}: the {part_name} part");
            assert!(part.contains(&link), "{kind}: the {part_name} part's link");
            assert!(part.contains(&unsubscribe_start), "{kind}: {part_name}");
        }
        for part in [&mail.subject, &mail.text, &mail.html] {
            for inside in ["shelfmark", "Rename", "stays", "books", "@{"] {
                assert!(!part.contains(inside), "{kind}: {inside}");
            }
        }
    }
    assert!(LIBRARY_DOCUMENT.contains("books"));
}
