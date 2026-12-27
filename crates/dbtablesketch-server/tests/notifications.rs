//! The mails that tell people what others did for them (AC-06.3 to AC-06.5) over the real router and a
//! real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a sender
//! that keeps the mails. No assertion message prints an address, a token or an id.

mod common;

use std::sync::Arc;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::email::mail_queue::MailQueue;
use dbtablesketch_server::features::notifications::kind::NOTIFICATION_KINDS;
use serde_json::{Value, json};
use tokio::sync::Semaphore;

use common::email_server::{EmailServer, working_email_settings};
use common::invitation_steps::{ACCEPT_PATH, assert_error};
use common::keeping_sender::{HeldTimer, KeepingSender, KeptMail, refused_for_now, settle};
use common::notification_steps::{
    NOTIFICATIONS_PATH, NOTIFYING_TEAM_NAME, grant_to_member, member_grant_path, member_sends,
    owner_sends, prepare_team, stored_choices, take_grant_from_member,
};
use common::sharing_server::{
    LIBRARY_DOCUMENT, LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL, OWNER_NAME, diagram_path,
};
use common::team_server::MEMBER_USER_ID;

const MEMBER_NAME: &str = "Grace Hopper";

/// What an invitation is to.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Place {
    Team,
    Diagram,
}

/// A server with email on, whose team has the library and the member, both with confirmed addresses.
struct NotifyingServer {
    server: EmailServer,
    sender: Arc<KeepingSender>,
    team_id: String,
}

impl NotifyingServer {
    async fn start(test_name: &str) -> Self {
        Self::start_with(test_name, KeepingSender::open()).await
    }

    async fn start_with(test_name: &str, sender: Arc<KeepingSender>) -> Self {
        let mut server = EmailServer::start(&format!("notifications-{test_name}")).await;
        server.mail_sender = sender.clone();
        server.save_accepted(working_email_settings()).await;
        let team_id = prepare_team(&server).await;
        Self {
            server,
            sender,
            team_id,
        }
    }

    async fn change(&self, sql: &'static str, values: &[&str]) {
        self.server.people.database.execute(sql, values).await;
    }

    async fn owner_user_id(&self) -> String {
        let sql = "SELECT id FROM users WHERE email = ?";
        self.server.people.database.text(sql, &[OWNER_EMAIL]).await
    }

    /// The mails that were sent once none waits.
    async fn mails(&self) -> Vec<KeptMail> {
        settle(&self.server.mail_queue).await;
        self.sender.mails()
    }

    /// The owner's invitation of this address, without a mail of its own; answers its token.
    async fn invite(&self, place: Place, email: &str) -> String {
        let (path, body) = match place {
            Place::Team => (
                format!("/api/teams/{}/invitations", self.team_id),
                json!({ "email": email, "role": "admin", "send_email": false }),
            ),
            Place::Diagram => (
                format!("{}/invitations", diagram_path()),
                json!({ "email": email, "level": "comment", "send_email": false }),
            ),
        };
        let made = owner_sends(&self.server, Method::POST, &path, Some(body)).await;
        assert_eq!(made.status, StatusCode::CREATED, "{place:?}");
        let made = made.json();
        let link = made["link"].as_str().expect("the answer has the link");
        let (_, token) = link.split_once('#').expect("the token is after the #");
        token.to_owned()
    }

    /// Lets the member accept an invitation of the owner. For a team they are not in it before.
    async fn member_accepts(&self, place: Place) {
        if place == Place::Team {
            self.change(
                "DELETE FROM team_members WHERE user_id = ?",
                &[MEMBER_USER_ID],
            )
            .await;
        }
        let token = self.invite(place, MEMBER_EMAIL).await;
        let body = Some(json!({ "token": token }));
        let accepted = member_sends(&self.server, Method::POST, ACCEPT_PATH, body).await;
        assert_eq!(accepted.status, StatusCode::OK, "{place:?}");
    }

    /// The member's switches after this change.
    async fn member_changes(&self, changes: Value) -> Value {
        let changed =
            member_sends(&self.server, Method::PUT, NOTIFICATIONS_PATH, Some(changes)).await;
        assert_eq!(changed.status, StatusCode::OK);
        changed.json()
    }

    async fn member_reads(&self) -> Value {
        let read = member_sends(&self.server, Method::GET, NOTIFICATIONS_PATH, None).await;
        assert_eq!(read.status, StatusCode::OK);
        read.json()
    }
}

/// Checks that the mail ends with the link that turns its kind off.
fn assert_ends_with_unsubscribing(mail: &KeptMail, kind_name: &str) {
    let last_line = mail.text.trim_end().lines().last().unwrap_or_default();
    let link_start = format!("https://diagrams.example.com/unsubscribe#{kind_name}.");
    assert!(last_line.starts_with(&link_start), "the last link");
}

// AC: AC-06.3, AC-06.4, TM-06.3
#[tokio::test]
async fn ac_06_3_a_grant_mails_the_person_it_is_for() {
    for (level, right) in [
        ("view", "You can view it."),
        ("comment", "You can view and comment on it."),
        ("edit", "You can edit it."),
        ("admin", "You can edit it and manage access to it."),
    ] {
        let notifying = NotifyingServer::start(&format!("grant-{level}")).await;
        grant_to_member(&notifying.server, level).await;
        let mails = notifying.mails().await;
        assert_eq!(mails.len(), 1, "{level}");
        let mail = &mails[0];
        assert!(mail.recipient == MEMBER_EMAIL, "{level}: the address");
        assert_eq!(
            mail.subject,
            format!("{OWNER_NAME} shared Library with you")
        );
        let sentence = format!(
            "{OWNER_NAME} gave you access to the diagram Library on DBTableSketch. {right}"
        );
        assert!(mail.text.contains(&sentence), "{level}: what happened");
        let diagram_link = format!("https://diagrams.example.com/d/{LIBRARY_ID}");
        assert!(mail.link() == diagram_link, "{level}: the link");
        assert_ends_with_unsubscribing(mail, "diagram_shared");
        assert!(!mail.text.contains(NOTIFYING_TEAM_NAME), "{level}");
        for inside in ["authors", "books", "bigint", "varchar"] {
            assert!(LIBRARY_DOCUMENT.contains(inside), "{inside}");
            assert!(!mail.text.contains(inside), "{level}: {inside}");
        }
    }
}

// AC: AC-06.3
#[tokio::test]
async fn ac_06_3_an_accepted_invitation_mails_the_person_who_made_it() {
    for (place, sentence) in [
        (
            Place::Team,
            format!(
                "to the team {NOTIFYING_TEAM_NAME} on DBTableSketch and is an admin there now."
            ),
        ),
        (
            Place::Diagram,
            "to the diagram Library on DBTableSketch and can view and comment on it now."
                .to_owned(),
        ),
    ] {
        let notifying = NotifyingServer::start(&format!("accepted-{place:?}")).await;
        notifying.member_accepts(place).await;
        let mails = notifying.mails().await;
        assert_eq!(mails.len(), 1, "{place:?}");
        let mail = &mails[0];
        assert!(mail.recipient == OWNER_EMAIL, "{place:?}: the address");
        let sentence = format!("{MEMBER_NAME} accepted your invitation {sentence}");
        assert!(mail.text.contains(&sentence), "{place:?}: what happened");
        let place_path = match place {
            Place::Team => format!("settings/teams/{}", notifying.team_id),
            Place::Diagram => format!("d/{LIBRARY_ID}"),
        };
        let place_link = format!("https://diagrams.example.com/{place_path}");
        assert!(mail.link() == place_link, "{place:?}: the link");
        assert_ends_with_unsubscribing(mail, "invitation_accepted");
    }
}

// AC: AC-06.3
#[tokio::test]
async fn ac_06_3_nobody_hears_of_what_they_did_themself() {
    let notifying = NotifyingServer::start("themself").await;
    let own_grant_path = format!(
        "{}/access/users/{}",
        diagram_path(),
        notifying.owner_user_id().await
    );
    let body = Some(json!({ "level": "edit" }));
    let granted = owner_sends(&notifying.server, Method::PUT, &own_grant_path, body).await;
    assert_eq!(granted.status, StatusCode::OK);
    for place in [Place::Team, Place::Diagram] {
        let token = notifying.invite(place, OWNER_EMAIL).await;
        let body = Some(json!({ "token": token }));
        let accepted = owner_sends(&notifying.server, Method::POST, ACCEPT_PATH, body).await;
        assert_eq!(accepted.status, StatusCode::OK, "{place:?}");
    }
    assert!(notifying.mails().await.is_empty());
}

// AC: AC-06.3
#[tokio::test]
async fn ac_06_3_an_unconfirmed_address_and_a_suspended_account_get_no_mail() {
    for (case, sql) in [
        (
            "unconfirmed",
            "UPDATE users SET email_confirmed_at = NULL WHERE email = ?",
        ),
        (
            "suspended",
            "UPDATE users SET suspended_at = '2026-12-13T09:30:00Z' WHERE email = ?",
        ),
    ] {
        let notifying = NotifyingServer::start(&format!("grant-{case}")).await;
        notifying.change(sql, &[MEMBER_EMAIL]).await;
        grant_to_member(&notifying.server, "view").await;
        assert!(notifying.mails().await.is_empty(), "{case}: a grant");
    }
    // An invitation of a suspended person cannot be accepted, so they are suspended while the mail
    // waits.
    for (case, sql) in [
        (
            "unconfirmed",
            "UPDATE users SET email_confirmed_at = NULL WHERE email = ?",
        ),
        (
            "suspended",
            "UPDATE users SET suspended_at = '2026-12-13T09:30:00Z' WHERE email = ?",
        ),
    ] {
        let (notifying, timer) = start_with_a_waiting_mail(&format!("accepted-{case}")).await;
        notifying.member_accepts(Place::Diagram).await;
        timer.until_waits(1).await;
        notifying.change(sql, &[OWNER_EMAIL]).await;
        timer.end_wait();
        assert!(notifying.mails().await.is_empty(), "{case}: an acceptance");
    }
}

// AC: AC-06.3
#[tokio::test]
async fn ac_06_3_only_a_first_grant_to_a_person_sends_a_mail() {
    let notifying = NotifyingServer::start("first-grant").await;
    let server = &notifying.server;
    let groups_path = format!("/api/teams/{}/groups", notifying.team_id);
    let body = Some(json!({ "name": "Editors", "default_level": null }));
    let group = owner_sends(server, Method::POST, &groups_path, body).await;
    assert_eq!(group.status, StatusCode::CREATED);
    let group = group.json();
    let group_id = group["id"].as_str().expect("a group has an id");
    let member_path = format!("{groups_path}/{group_id}/members/{MEMBER_USER_ID}");
    let joined = owner_sends(server, Method::PUT, &member_path, None).await;
    assert!(joined.status.is_success());
    let group_grant_path = format!("{}/access/groups/{group_id}", diagram_path());
    let body = Some(json!({ "level": "edit" }));
    let granted = owner_sends(server, Method::PUT, &group_grant_path, body).await;
    assert_eq!(granted.status, StatusCode::OK);
    assert!(notifying.mails().await.is_empty(), "a grant to a group");

    let body = Some(json!({ "level": "everything" }));
    let refused = owner_sends(server, Method::PUT, &member_grant_path(), body).await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert!(notifying.mails().await.is_empty(), "a refused grant");

    // The group gives more than the grant, and the mail says what the person really can do.
    grant_to_member(server, "view").await;
    let mails = notifying.mails().await;
    assert_eq!(mails.len(), 1);
    assert!(mails[0].text.contains("You can edit it."));
    for level in ["view", "admin", "comment"] {
        grant_to_member(server, level).await;
        assert_eq!(notifying.mails().await.len(), 1, "changed to {level}");
    }
}

// AC: AC-06.3
#[tokio::test]
async fn ac_06_3_without_email_nothing_waits_and_everything_works() {
    let notifying = NotifyingServer::start("off").await;
    let off = json!({ "enabled": false });
    notifying.server.save_accepted(off).await;
    grant_to_member(&notifying.server, "view").await;
    notifying.member_accepts(Place::Team).await;
    assert_eq!(notifying.server.mail_queue.mail_count(), 0);
    assert!(notifying.sender.mails().is_empty());
}

/// A server whose first mail is refused for now, and the timer it then waits on.
async fn start_with_a_waiting_mail(test_name: &str) -> (NotifyingServer, Arc<HeldTimer>) {
    let sender = KeepingSender::new(vec![refused_for_now()], Semaphore::MAX_PERMITS);
    let mut notifying = NotifyingServer::start_with(test_name, sender).await;
    let timer = HeldTimer::new();
    notifying.server.mail_queue = Arc::new(MailQueue::with_timer(timer.clone()));
    (notifying, timer)
}

// AC: AC-06.4
#[tokio::test]
async fn ac_06_4_the_level_is_read_again_just_before_sending() {
    for (index, (case, sql, expected_text)) in [
        ("the grant is gone", "DELETE FROM diagram_user_grants", None),
        ("the diagram is gone", "DELETE FROM diagrams", None),
        (
            "the level is higher",
            "UPDATE diagram_user_grants SET level = 'edit'",
            Some("You can edit it."),
        ),
        (
            "the diagram has another name",
            "UPDATE diagrams SET name = 'Archive'",
            Some("the diagram Archive on"),
        ),
        (
            "the kind is off",
            "INSERT INTO notification_choices (user_id, kind, is_on) \
             SELECT id, 'diagram_shared', FALSE FROM users",
            None,
        ),
    ]
    .into_iter()
    .enumerate()
    {
        let (notifying, timer) = start_with_a_waiting_mail(&format!("level-{index}")).await;
        grant_to_member(&notifying.server, "view").await;
        timer.until_waits(1).await;
        notifying.change(sql, &[]).await;
        timer.end_wait();
        let mails = notifying.mails().await;
        assert_eq!(mails.len(), usize::from(expected_text.is_some()), "{case}");
        if let Some(expected_text) = expected_text {
            assert!(mails[0].text.contains(expected_text), "{case}");
        }
    }
}

// AC: AC-06.4
#[tokio::test]
async fn ac_06_4_an_acceptance_is_told_only_while_both_are_there() {
    for (index, (place, case, sql)) in [
        (
            Place::Team,
            "the inviter left",
            "DELETE FROM team_members WHERE role = 'owner'",
        ),
        (
            Place::Team,
            "the invited person left",
            "DELETE FROM team_members WHERE role = 'admin'",
        ),
        (
            Place::Diagram,
            "the inviter has no level",
            "DELETE FROM team_members WHERE role = 'owner'",
        ),
        (
            Place::Diagram,
            "the invited person has no level",
            "DELETE FROM diagram_user_grants",
        ),
    ]
    .into_iter()
    .enumerate()
    {
        let (notifying, timer) = start_with_a_waiting_mail(&format!("both-{index}")).await;
        notifying.member_accepts(place).await;
        timer.until_waits(1).await;
        notifying.change(sql, &[]).await;
        timer.end_wait();
        assert!(notifying.mails().await.is_empty(), "{place:?}: {case}");
    }
}

// AC: AC-06.5
#[tokio::test]
async fn ac_06_5_the_switches_are_the_kinds_of_the_registry() {
    let notifying = NotifyingServer::start("registry").await;
    let defaults: Value = NOTIFICATION_KINDS
        .iter()
        .map(|kind| (kind.name.to_owned(), Value::Bool(kind.is_on_by_default)))
        .collect::<serde_json::Map<_, _>>()
        .into();
    assert_eq!(notifying.member_reads().await, defaults);
    assert!(stored_choices(&notifying.server).await.is_empty());

    for kind in NOTIFICATION_KINDS {
        let is_on = !kind.is_on_by_default;
        let mut expected = defaults.clone();
        expected[kind.name] = Value::Bool(is_on);
        let changed = notifying
            .member_changes(json!({ (kind.name): is_on }))
            .await;
        assert_eq!(changed, expected, "{}", kind.name);
        // Each request gets a state of its own, as after a start of the server.
        assert_eq!(notifying.member_reads().await, expected, "{}", kind.name);
        let changed_back = notifying.member_changes(defaults.clone()).await;
        assert_eq!(changed_back, defaults, "{}", kind.name);
    }
}

// AC: AC-06.5
#[tokio::test]
async fn ac_06_5_a_kind_turned_off_sends_nothing_until_it_is_on_again() {
    let notifying = NotifyingServer::start("switched").await;
    let server = &notifying.server;
    // The other kind is named too, as a page that sends every switch does, and is not stored.
    let off = json!({ "diagram_shared": false, "invitation_accepted": true });
    notifying.member_changes(off).await;
    let member_choice = |choice: &str| {
        vec![vec![
            MEMBER_USER_ID.to_owned(),
            "diagram_shared".to_owned(),
            choice.to_owned(),
        ]]
    };
    assert!(stored_choices(server).await == member_choice("off"));
    grant_to_member(server, "view").await;
    assert!(notifying.mails().await.is_empty(), "the kind is off");

    // Neither the other kind nor the other person is affected.
    notifying.member_accepts(Place::Diagram).await;
    let mails = notifying.mails().await;
    assert_eq!(mails.len(), 1);
    assert!(mails[0].recipient == OWNER_EMAIL, "the other person");

    notifying
        .member_changes(json!({ "diagram_shared": true }))
        .await;
    assert!(stored_choices(server).await == member_choice("on"));
    take_grant_from_member(server).await;
    grant_to_member(server, "view").await;
    let mails = notifying.mails().await;
    assert_eq!(mails.len(), 2);
    assert!(mails[1].recipient == MEMBER_EMAIL, "the kind is on again");
}

// AC: AC-06.5
#[tokio::test]
async fn ac_06_5_a_refused_change_stores_nothing() {
    let notifying = NotifyingServer::start("refused").await;
    for (body, field, code) in [
        (
            json!({ "diagram_shared": false, "retired_kind": false }),
            "retired_kind",
            "unknown_notification_kind",
        ),
        (
            json!({ "invitation_accepted": false, "diagram_shared": "no" }),
            "diagram_shared",
            "setting_boolean_required",
        ),
        (
            json!({ "diagram_shared": null }),
            "diagram_shared",
            "setting_boolean_required",
        ),
    ] {
        let refused = member_sends(
            &notifying.server,
            Method::PUT,
            NOTIFICATIONS_PATH,
            Some(body),
        )
        .await;
        assert_error(
            &refused,
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_fields",
            code,
        );
        assert_eq!(refused.json()["error"]["fields"][field]["code"], code);
    }
    let body = Some(json!([{ "diagram_shared": false }]));
    let refused = member_sends(&notifying.server, Method::PUT, NOTIFICATIONS_PATH, body).await;
    assert_error(
        &refused,
        StatusCode::BAD_REQUEST,
        "invalid_json",
        "no object",
    );
    assert!(stored_choices(&notifying.server).await.is_empty());
}
