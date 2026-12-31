//! One question of a person as the provider gets it (AI-06.1): the chat's messages, and before the last
//! one the diagram as it is now. The diagram is in no earlier message, so that what a provider keeps of
//! the beginning of a chat stays right.
//!
//! Nothing here has a `Debug`, so that no message of a person can reach a log line by accident.

use std::borrow::Cow;

use serde::Deserialize;

use super::instructions::instructions;
use super::provider::{AssistantMessage, AssistantRequest};
use super::review_facts::review_facts_text;
use super::schema_for_a_model::{AskedDiagram, RequestMark, names_between_marks};
use super::tools::tools;
use crate::error::{AppError, FieldError};

/// The most characters a person's message may have (AI-11.7).
pub const LONGEST_MESSAGE: usize = 10_000;

/// The most characters of a chat that are sent, the last message among them.
pub const LONGEST_CHAT: usize = 60_000;

/// What stands between two messages of the same author.
const BETWEEN_MESSAGES: &str = "\n\n";

/// What stands before the diagram.
const DIAGRAM_AS_IT_IS: &str = "This is the diagram as it is now.";

/// The same when the model goes on with an answer (AI-03.5).
const DIAGRAM_WITH_KEPT_CHANGES: &str = "Your last answer reached its longest length, and you go on \
    with it now. The changes you suggested in it are kept, and the person has not applied them yet. Do \
    not suggest them again: suggest only what is still missing, and use the ids of what they made.\n\n\
    This is the diagram with these changes.";

/// What stands before the counts and the issues of a review (AI-04.1).
const REVIEW_FACTS: &str = "\nThe person asks for a review. Here is what the app counted in the whole \
    diagram: how the names are written, and the issues it shows the person already.";

const MESSAGE_MISSING: FieldError = FieldError {
    field: Cow::Borrowed("messages"),
    code: "message_missing",
    message: "The last message has to be the person's, and not empty.",
};

const MESSAGE_TOO_LONG: FieldError = FieldError {
    field: Cow::Borrowed("messages"),
    code: "message_too_long",
    message: "A message has at most 10,000 characters.",
};

/// Who wrote a message of a chat.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ChatAuthor {
    /// The person who asks.
    Person,
    /// The model.
    Assistant,
}

/// A message of the chat, as the browser keeps it. Anybody could have written it, whoever its author is
/// said to be.
#[derive(Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ChatMessage {
    /// Who wrote it.
    pub author: ChatAuthor,
    /// Its words.
    pub text: String,
}

/// What a person asks.
#[derive(Clone)]
pub struct Question {
    /// The chat, oldest first. The last message is the question.
    pub messages: Vec<ChatMessage>,
    /// The ids of the tables selected in the editor. One that the diagram does not have is passed over:
    /// somebody else can have deleted the table.
    pub selected_table_ids: Vec<String>,
    /// Whether it asks for a review of the schema.
    pub is_review: bool,
    /// Whether it goes on with an answer that was cut off, whose changes the diagram given with the
    /// question has already.
    pub goes_on: bool,
}

/// The request a question begins with, with the tools of every question. 422 `invalid_fields` when the
/// last message is not one of the person's or is too long. The mark is a new one for each request.
pub fn request_for_question(
    question: Question,
    asked_diagram: &AskedDiagram,
    mark: &RequestMark,
) -> Result<AssistantRequest, AppError> {
    let mut messages = messages_to_send(question.messages)?;
    let Some(AssistantMessage::Person(last_message)) = messages.last_mut() else {
        return Err(AppError::InvalidFields(vec![MESSAGE_MISSING]));
    };
    let introduction = if question.goes_on {
        DIAGRAM_WITH_KEPT_CHANGES
    } else {
        DIAGRAM_AS_IT_IS
    };
    let diagram_part = diagram_part(
        introduction,
        asked_diagram,
        &question.selected_table_ids,
        mark,
    )?;
    let review_part = if question.is_review {
        review_part(asked_diagram, &question.selected_table_ids, mark)?
    } else {
        String::new()
    };
    *last_message = format!("{diagram_part}{review_part}\nThe person's message:\n\n{last_message}");
    Ok(AssistantRequest {
        instructions: instructions().to_owned(),
        messages,
        tools: tools(),
    })
}

/// The newest messages that fit, whole ones only, in turns: a model's API can refuse two messages in a
/// row from one author, which a chat has after a question that was not answered, and one that begins with
/// an answer.
fn messages_to_send(chat: Vec<ChatMessage>) -> Result<Vec<AssistantMessage>, AppError> {
    let refused = |field_error| Err(AppError::InvalidFields(vec![field_error]));
    match chat.last() {
        Some(last) if last.author == ChatAuthor::Person && !last.text.trim().is_empty() => {
            if character_count(&last.text) > LONGEST_MESSAGE {
                return refused(MESSAGE_TOO_LONG);
            }
        }
        _ => return refused(MESSAGE_MISSING),
    }
    let mut room = LONGEST_CHAT;
    let mut newest_first = Vec::new();
    for message in chat.into_iter().rev() {
        let Some(left) = room.checked_sub(character_count(&message.text)) else {
            break;
        };
        room = left;
        if !message.text.trim().is_empty() {
            newest_first.push(message);
        }
    }
    let mut turns: Vec<ChatMessage> = Vec::new();
    for message in newest_first.into_iter().rev() {
        match turns.last_mut() {
            Some(turn) if turn.author == message.author => {
                turn.text.push_str(BETWEEN_MESSAGES);
                turn.text.push_str(&message.text);
            }
            None if message.author == ChatAuthor::Assistant => {}
            _ => turns.push(message),
        }
    }
    Ok(turns.into_iter().map(message_of_turn).collect())
}

fn character_count(text: &str) -> usize {
    text.chars().count()
}

fn message_of_turn(turn: ChatMessage) -> AssistantMessage {
    match turn.author {
        ChatAuthor::Person => AssistantMessage::Person(turn.text),
        ChatAuthor::Assistant => AssistantMessage::Model {
            text: turn.text,
            tool_calls: Vec::new(),
            answered_turn: None,
        },
    }
}

/// What the app counted for a review, between marks: the names in it are what people typed.
fn review_part(
    asked_diagram: &AskedDiagram,
    selected_table_ids: &[String],
    mark: &RequestMark,
) -> Result<String, AppError> {
    let facts = review_facts_text(&asked_diagram.diagram, selected_table_ids);
    Ok(format!("{REVIEW_FACTS}\n\n{}", mark.around(&facts)?))
}

/// The diagram as it is now, and what is selected in it. Everything people typed stands between marks,
/// the names of the selected tables too.
fn diagram_part(
    introduction: &str,
    asked_diagram: &AskedDiagram,
    selected_table_ids: &[String],
    mark: &RequestMark,
) -> Result<String, AppError> {
    let schema = asked_diagram.schema_text(mark)?;
    let mut part = format!(
        "{introduction} Its database is {}.\n\n{}",
        asked_diagram.diagram.dialect.display_name(),
        schema.text
    );
    let selected_tables = asked_diagram.named_tables(selected_table_ids);
    if selected_tables.is_empty() {
        return Ok(part);
    }
    let names = selected_tables.iter().map(|(_, name)| name.as_str());
    part.push_str("\nThe person has selected these tables:\n\n");
    part.push_str(&names_between_marks(names, mark)?);
    if schema.is_names_only {
        let table_ids: Vec<&str> = selected_tables.iter().map(|(id, _)| *id).collect();
        part.push_str("\nHere are the selected tables:\n\n");
        part.push_str(&asked_diagram.tables_text(&table_ids, mark)?.text);
    }
    Ok(part)
}
