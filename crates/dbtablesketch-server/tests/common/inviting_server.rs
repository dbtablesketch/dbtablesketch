//! A server whose owner invites people to a team, to a diagram and to the instance, for the tests of
//! the mails about it.

use std::sync::Arc;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::auth::clock::Clock;
use serde_json::{Value, json};
use time::Duration;

use super::email_server::{EmailServer, working_email_settings};
use super::invitation_steps::{READ_PATH, token_body};
use super::keeping_sender::{KeepingSender, settle};
use super::sharing_server::{Answer, LIBRARY_ID, diagram_path};

/// A name that is in no other text of a mail.
pub const TEAM_NAME: &str = "Bookbinders";

/// What an invitation is to.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Place {
    Team,
    Diagram,
    Instance,
}

pub const PLACES: [Place; 3] = [Place::Team, Place::Diagram, Place::Instance];

/// A server whose owner invites to a team, to the library in it and to the instance.
pub struct InvitingServer {
    pub server: EmailServer,
    pub team_id: String,
}

impl InvitingServer {
    /// With email on and this sender.
    pub async fn start(test_name: &str, mail_sender: Arc<KeepingSender>) -> Self {
        let mut inviting = Self::start_without_email(test_name).await;
        inviting.server.mail_sender = mail_sender;
        inviting
            .server
            .save_accepted(working_email_settings())
            .await;
        inviting
    }

    pub async fn start_without_email(test_name: &str) -> Self {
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

    pub async fn owner_sends(&self, method: Method, path: &str, body: Option<&str>) -> Answer {
        let owner_token = Some(self.server.people.owner_token.as_str());
        self.server.send(method, path, body, owner_token).await
    }

    pub fn invitations_path(&self, place: Place) -> String {
        match place {
            Place::Team => format!("/api/teams/{}/invitations", self.team_id),
            Place::Diagram => format!("{}/invitations", diagram_path()),
            Place::Instance => "/api/instance/invitations".to_owned(),
        }
    }

    /// The owner's invitation of this email, with these fields beside it.
    pub async fn invite_with(&self, place: Place, email: &str, other_fields: &Value) -> Value {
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

    pub async fn invite(&self, place: Place, email: &str) -> Value {
        self.invite_with(place, email, &json!({})).await
    }

    pub async fn send_again(&self, place: Place, invitation_id: &str) -> Answer {
        let path = format!(
            "{}/{invitation_id}/send-again",
            self.invitations_path(place)
        );
        self.owner_sends(Method::POST, &path, None).await
    }

    /// The mail status of each pending invitation, by email.
    pub async fn listed_statuses(&self, place: Place) -> Vec<Value> {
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
    pub async fn settle(&self) {
        settle(&self.server.mail_queue).await;
    }

    /// What the link's page answers to somebody signed out.
    pub async fn open(&self, link: &str) -> Answer {
        let (_, token) = link.split_once('#').expect("the token is after the #");
        self.server
            .send(Method::POST, READ_PATH, Some(&token_body(token)), None)
            .await
    }

    pub fn advance(&self, length: Duration) {
        let clock = &self.server.people.clock;
        clock.set(clock.now() + length);
    }
}

pub fn text_of<'a>(made: &'a Value, field_name: &str) -> &'a str {
    made[field_name].as_str().expect("the field is a text")
}
