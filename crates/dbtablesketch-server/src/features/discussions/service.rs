//! The rules of discussions (DS-01.1 to DS-01.3, DS-04.2, DS-10.4): whoever has comment on a diagram
//! starts threads about what is in it and answers in them, and a request sent again changes nothing.

use std::borrow::Cow;
use std::sync::Arc;

use axum::extract::FromRef;
use dbtablesketch_core::file_format::read_document;
use uuid::Uuid;

use super::anchor::Anchor;
use super::message_text::text_field_error;
use super::repository::{DiscussionRepository, NewMessage, NewThread, StoredMessage, StoredThread};
use crate::error::{AppError, FieldError};
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::access::service::AccessService;
use crate::features::accounts::repository::User;
use crate::features::auth::clock::Clock;
use crate::features::diagrams::repository::DiagramRepository;
use crate::features::diagrams::service::diagram_not_found;
use crate::state::AppState;

/// The message a missing thread answers with; a thread of another diagram answers the same.
pub const THREAD_NOT_FOUND_MESSAGE: &str = "No discussion has this id.";

/// What a person gives to send a message. Not `Debug`, so the text stays out of every log line.
pub struct MessageInput {
    /// The id their browser made for it.
    pub message_id: String,
    /// The text as typed.
    pub text: String,
}

/// What a person gives to start a thread. Not `Debug`, as the message is not.
pub struct ThreadInput {
    /// The id their browser made for it.
    pub thread_id: String,
    /// What it is about.
    pub anchor: Anchor,
    /// Its first message.
    pub first_message: MessageInput,
}

/// Starts threads and answers in them for the signed-in user, with the ports it needs.
#[derive(Clone)]
pub struct DiscussionService {
    discussions: Arc<dyn DiscussionRepository>,
    diagrams: Arc<dyn DiagramRepository>,
    access: AccessService,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for DiscussionService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            discussions: state.discussions.clone(),
            diagrams: state.diagrams.clone(),
            access: AccessService::from_ref(state),
            clock: state.clock.clone(),
        }
    }
}

impl DiscussionService {
    /// Starts a thread with its first message (DS-01.1), which needs comment. The level is asked
    /// first, so nobody without it makes the server read the document, and again in the transaction.
    pub async fn start_thread(
        &self,
        user: &User,
        diagram_id: &str,
        input: ThreadInput,
    ) -> Result<StoredThread, AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::Comment)
            .await?;
        check_fields([
            id_field_error("thread_id", &input.thread_id),
            id_field_error("message_id", &input.first_message.message_id),
            text_field_error(&input.first_message.text),
        ])?;
        let is_anchor_in_diagram = self.has_object(diagram_id, &input.anchor).await?;
        self.discussions
            .start_thread(
                LevelCheck::new(&user.id, AccessLevel::Comment),
                NewThread {
                    id: input.thread_id,
                    diagram_id: diagram_id.to_owned(),
                    anchor: input.anchor,
                    is_anchor_in_diagram,
                    first_message: self.new_message(input.first_message),
                },
            )
            .await
    }

    /// Answers in a thread (DS-01.2), which needs comment.
    pub async fn add_message(
        &self,
        user: &User,
        diagram_id: &str,
        thread_id: &str,
        input: MessageInput,
    ) -> Result<StoredMessage, AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::Comment)
            .await?;
        // No thread has another kind of id, and PostgreSQL refuses some texts with an error.
        if !is_uuid_v7(thread_id) {
            return Err(thread_not_found());
        }
        check_fields([
            id_field_error("message_id", &input.message_id),
            text_field_error(&input.text),
        ])?;
        self.discussions
            .add_message(
                LevelCheck::new(&user.id, AccessLevel::Comment),
                diagram_id,
                thread_id,
                self.new_message(input),
            )
            .await
    }

    /// Whether the diagram, with every confirmed change, has the anchor's object. A large document
    /// takes many milliseconds, so it is read before the transaction and away from the threads that
    /// answer requests.
    async fn has_object(&self, diagram_id: &str, anchor: &Anchor) -> Result<bool, AppError> {
        if *anchor == Anchor::Diagram {
            return Ok(true);
        }
        let stored = self
            .diagrams
            .find(diagram_id)
            .await?
            .ok_or_else(diagram_not_found)?;
        let anchor = anchor.clone();
        tokio::task::spawn_blocking(move || {
            let read = read_document(stored.document.as_bytes())
                .map_err(|_| AppError::internal("a stored document is not readable"))?;
            Ok(anchor.is_in(&read.diagram))
        })
        .await
        .map_err(AppError::internal)?
    }

    fn new_message(&self, input: MessageInput) -> NewMessage {
        NewMessage {
            id: input.message_id,
            text: input.text,
            created_at: self.clock.now(),
        }
    }
}

/// The 404 a missing thread answers with.
pub(crate) fn thread_not_found() -> AppError {
    AppError::NotFound {
        message: THREAD_NOT_FOUND_MESSAGE.to_owned(),
    }
}

/// Refuses the request with every field that breaks its rule.
fn check_fields<const COUNT: usize>(
    field_errors: [Option<FieldError>; COUNT],
) -> Result<(), AppError> {
    let field_errors: Vec<_> = field_errors.into_iter().flatten().collect();
    if field_errors.is_empty() {
        Ok(())
    } else {
        Err(AppError::InvalidFields(field_errors))
    }
}

fn id_field_error(field: &'static str, id: &str) -> Option<FieldError> {
    (!is_uuid_v7(id)).then_some(FieldError {
        field: Cow::Borrowed(field),
        code: "id_invalid",
        message: "Give a UUID v7.",
    })
}

/// Whether the text is a UUID v7 in its one usual spelling, so that no id has two.
fn is_uuid_v7(text: &str) -> bool {
    Uuid::try_parse(text)
        .is_ok_and(|uuid| uuid.get_version_num() == 7 && uuid.hyphenated().to_string() == text)
}
