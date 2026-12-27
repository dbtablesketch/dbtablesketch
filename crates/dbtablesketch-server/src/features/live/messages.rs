//! The messages of a live connection as they are on the wire (`docs/plans/09-core-interface.md`, Live
//! editing): JSON texts with a `type`.

use std::borrow::Cow;
use std::sync::{Arc, OnceLock};

use axum::extract::ws::Utf8Bytes;
use dbtablesketch_core::live::ReplacedValue;
use dbtablesketch_core::model::Id;
use serde::de::IgnoredAny;
use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;
use uuid::Uuid;

use super::repository::StoredBatch;
use super::sent_batch::RefusedBatch;
use crate::error::AppError;
use crate::features::access::level::AccessLevel;

/// A message from the editor.
#[derive(Debug)]
pub enum EditorMessage {
    /// Send what came after the editor's revision, and everything from then on.
    Join(JoinMessage),
    /// A change.
    Batch(BatchMessage),
    /// Where the person is, which nobody is told yet.
    Presence(PresenceMessage),
}

/// `join`.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct JoinMessage {
    #[serde(rename = "type")]
    _message_type: IgnoredAny,
    /// The revision the editor has.
    pub revision: i64,
    /// The version of the app in the browser.
    pub app_version: String,
}

/// `batch`, with either operations or typed code.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BatchMessage {
    #[serde(rename = "type")]
    _message_type: IgnoredAny,
    /// The id the editor gave it, a UUID v7.
    pub batch_id: String,
    /// The last revision the editor had received.
    pub base_revision: i64,
    /// The ids it made in the editor's core, in order.
    pub created_ids: Vec<Id>,
    /// The list of operations, as the editor wrote it.
    pub operations: Option<Box<RawValue>>,
    /// Edits of the DBML text, which the server cannot take yet.
    pub code_changes: Option<IgnoredAny>,
}

/// `presence`. Only its names are read until it is passed on.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PresenceMessage {
    #[serde(rename = "type")]
    _message_type: IgnoredAny,
    #[serde(rename = "cursor")]
    _cursor: Option<IgnoredAny>,
    #[serde(rename = "selection")]
    _selection: Option<IgnoredAny>,
    #[serde(rename = "code_selection")]
    _code_selection: Option<IgnoredAny>,
    #[serde(rename = "view")]
    _view: Option<IgnoredAny>,
}

/// A text that is none of the editor's messages. It says nothing of what the text holds, so that
/// nothing of it reaches the log.
#[derive(Debug, PartialEq, Eq)]
pub struct UnreadableMessage;

impl From<serde_json::Error> for UnreadableMessage {
    fn from(_: serde_json::Error) -> Self {
        Self
    }
}

impl EditorMessage {
    /// Reads a message: a field that is missing, unknown or of another kind makes it unreadable.
    pub fn read(text: &str) -> Result<Self, UnreadableMessage> {
        // In two steps, since an enum with the type inside would write the numbers of the operations
        // anew.
        #[derive(Deserialize)]
        struct TypedMessage<'text> {
            #[serde(borrow, rename = "type")]
            message_type: Cow<'text, str>,
        }

        let message: TypedMessage<'_> = serde_json::from_str(text)?;
        match message.message_type.as_ref() {
            "join" => Ok(Self::Join(serde_json::from_str(text)?)),
            "batch" => {
                let batch: BatchMessage = serde_json::from_str(text)?;
                let has_one_kind_of_change =
                    batch.operations.is_some() != batch.code_changes.is_some();
                if !has_one_kind_of_change || !is_uuid_v7(&batch.batch_id) {
                    return Err(UnreadableMessage);
                }
                Ok(Self::Batch(batch))
            }
            "presence" => Ok(Self::Presence(serde_json::from_str(text)?)),
            _ => Err(UnreadableMessage),
        }
    }
}

/// Whether the text is a UUID v7 in its one usual spelling, so that no id has two.
fn is_uuid_v7(text: &str) -> bool {
    Uuid::try_parse(text)
        .is_ok_and(|uuid| uuid.get_version_num() == 7 && uuid.hyphenated().to_string() == text)
}

/// A message to the editor.
#[derive(Debug, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ServerMessage<'message> {
    /// The editor has joined. The batches it misses follow, then all others.
    Joined {
        /// The diagram's revision now.
        revision: i64,
        /// What the person may do.
        access: AccessLevel,
        /// This connection, as its batches name it.
        connection_id: &'message str,
        /// Who is here; nobody is named yet.
        people: [(); 0],
    },
    /// The editor has to load the diagram again and then join.
    ReloadNeeded,
    /// A change, for its sender the confirmation.
    Batch(ConfirmedBatch<'message>),
    /// A change that was not taken.
    Refused(&'message RefusedBatch),
    /// The person's level is another one now.
    Access {
        /// The new level.
        access: AccessLevel,
    },
}

impl ServerMessage<'_> {
    /// The message as it is written to the editor.
    pub(super) fn text(&self) -> Result<Utf8Bytes, AppError> {
        serde_json::to_string(self)
            .map(Utf8Bytes::from)
            .map_err(AppError::internal)
    }
}

/// A batch that everybody who has joined is told of. Its message is written once, by whoever needs it
/// first, and shared by all.
#[derive(Clone, Debug)]
pub struct ToldBatch {
    /// The batch.
    pub batch: Arc<StoredBatch>,
    /// `None` inside when it cannot be written.
    text: Arc<OnceLock<Option<Utf8Bytes>>>,
}

impl ToldBatch {
    pub(super) fn new(batch: Arc<StoredBatch>) -> Self {
        Self {
            batch,
            text: Arc::default(),
        }
    }

    /// The batch's message.
    pub(super) fn text(&self) -> Result<Utf8Bytes, AppError> {
        self.text
            .get_or_init(|| ServerMessage::Batch(self.batch.as_ref().into()).text().ok())
            .clone()
            .ok_or_else(|| AppError::internal("the message of a batch cannot be written"))
    }
}

/// The fields of a `batch` to the editor.
#[derive(Debug, Serialize)]
pub struct ConfirmedBatch<'batch> {
    revision: i64,
    batch_id: &'batch str,
    connection_id: Option<&'batch str>,
    user_id: Option<&'batch str>,
    operations: &'batch RawValue,
    created_ids: &'batch [Id],
    updated_at: &'batch str,
    replaced: &'batch [ReplacedValue],
}

impl<'batch> From<&'batch StoredBatch> for ConfirmedBatch<'batch> {
    fn from(batch: &'batch StoredBatch) -> Self {
        let content = &batch.content;
        Self {
            revision: batch.revision,
            batch_id: &batch.batch_id,
            connection_id: content.connection_id.as_deref(),
            user_id: batch.user_id.as_deref(),
            operations: &content.operations,
            created_ids: &content.created_ids,
            updated_at: &content.updated_at,
            replaced: &content.replaced,
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;

    const BATCH_ID: &str = "0193b8a0-0000-7000-8000-0000000000b1";

    fn batch() -> Value {
        json!({ "type": "batch", "batch_id": BATCH_ID, "base_revision": 4, "created_ids": ["new"],
            "operations": [] })
    }

    /// The message with this field set, or taken away with null.
    fn with_field(mut message: Value, field: &str, value: Value) -> String {
        message[field] = value;
        if message[field].is_null() {
            message.as_object_mut().expect("an object").remove(field);
        }
        message.to_string()
    }

    #[test]
    fn the_operations_of_a_batch_stay_as_they_were_written() {
        let operations = r#"[{"op": "layout.move", "x": 1.50, "y":0.10000000000000000555}]"#;
        let text = format!(
            r#"{{"operations":{operations},"type":"batch","batch_id":"{BATCH_ID}","base_revision":4,"created_ids":[]}}"#
        );
        let Ok(EditorMessage::Batch(batch)) = EditorMessage::read(&text) else {
            panic!("the batch is read");
        };
        let read = batch.operations.expect("the batch has operations");
        assert_eq!(read.get(), operations);

        let message = ServerMessage::Batch(ConfirmedBatch {
            revision: 5,
            batch_id: BATCH_ID,
            connection_id: None,
            user_id: None,
            operations: &read,
            created_ids: &[],
            updated_at: "2026-12-13T09:30:00.000Z",
            replaced: &[],
        });
        let written = serde_json::to_string(&message).expect("the message is written");
        assert!(written.contains(operations), "{written}");
        assert!(written.contains(r#""type":"batch""#), "{written}");
    }

    #[test]
    fn a_message_that_is_not_exactly_one_of_the_protocols_is_unreadable() {
        let join = json!({ "type": "join", "revision": 1, "app_version": "0.3.0" });
        let presence = json!({ "type": "presence", "cursor": { "x": 1, "y": 2 },
            "selection": [], "code_selection": null, "view": null });
        for readable in [&join, &presence, &batch()] {
            let read = EditorMessage::read(&readable.to_string());
            assert!(read.is_ok(), "{readable}");
        }
        let code = with_field(batch(), "operations", Value::Null).replacen(
            '{',
            "{\"code_changes\":[],",
            1,
        );
        assert!(EditorMessage::read(&code).is_ok(), "{code}");

        for unreadable in [
            String::new(),
            "[]".to_owned(),
            "{}".to_owned(),
            json!({ "type": "leave" }).to_string(),
            with_field(join.clone(), "revision", Value::Null),
            with_field(join.clone(), "revision", json!("1")),
            with_field(join, "email", json!("ada@example.com")),
            with_field(presence, "name", json!("Ada")),
            // Neither operations nor code, and both.
            with_field(batch(), "operations", Value::Null),
            with_field(batch(), "code_changes", json!([])),
            with_field(batch(), "created_ids", json!([1])),
            with_field(batch(), "user_id", json!("somebody-else")),
            with_field(batch(), "batch_id", json!("first")),
            with_field(batch(), "batch_id", json!(BATCH_ID.to_uppercase())),
            with_field(
                batch(),
                "batch_id",
                json!("0193b8a0-0000-4000-8000-0000000000b1"),
            ),
        ] {
            let read = EditorMessage::read(&unreadable);
            assert!(read.is_err(), "{unreadable}");
        }
    }
}
