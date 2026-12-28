//! The messages of a live connection as they are on the wire (`docs/plans/09-core-interface.md`, Live
//! editing): JSON texts with a `type`.

use std::borrow::Cow;
use std::sync::{Arc, OnceLock};

use axum::extract::ws::Utf8Bytes;
use dbtablesketch_core::live::{CreatedObject, OwnWaiting, ReplacedValue, TypedChange};
use dbtablesketch_core::model::Id;
use dbtablesketch_core::protocol::TextChange;
use serde::de::IgnoredAny;
use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;
use uuid::Uuid;

use super::repository::StoredBatch;
use super::sent_batch::{RefusedBatch, SentChange, SentCode};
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
#[derive(Debug)]
pub struct BatchMessage {
    /// The id the editor gave it, a UUID v7.
    pub batch_id: String,
    /// The last revision the editor had received.
    pub base_revision: i64,
    /// What it changes.
    pub change: SentChange,
}

/// The fields of a `batch` of operations.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct OperationsMessage {
    #[serde(rename = "type")]
    _message_type: IgnoredAny,
    batch_id: String,
    base_revision: i64,
    created_ids: Vec<Id>,
    operations: Box<RawValue>,
}

/// The fields of a `batch` of typed code.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct CodeMessage {
    #[serde(rename = "type")]
    _message_type: IgnoredAny,
    batch_id: String,
    base_revision: i64,
    code_changes: Vec<TextChange>,
    own_waiting: Vec<OwnWaiting>,
    created_objects: Vec<CreatedObject>,
    reverts: Option<Box<RawValue>>,
}

impl From<OperationsMessage> for BatchMessage {
    fn from(message: OperationsMessage) -> Self {
        Self {
            batch_id: message.batch_id,
            base_revision: message.base_revision,
            change: SentChange::Operations {
                operations: message.operations,
                created_ids: message.created_ids,
            },
        }
    }
}

impl From<CodeMessage> for BatchMessage {
    fn from(message: CodeMessage) -> Self {
        Self {
            batch_id: message.batch_id,
            base_revision: message.base_revision,
            change: SentChange::Code(SentCode {
                code_changes: message.code_changes,
                own_waiting: message.own_waiting,
                created_objects: message.created_objects,
                reverts: message.reverts,
            }),
        }
    }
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
            code_changes: Option<IgnoredAny>,
        }

        let message: TypedMessage<'_> = serde_json::from_str(text)?;
        match message.message_type.as_ref() {
            "join" => Ok(Self::Join(serde_json::from_str(text)?)),
            "batch" => {
                // Each has only its own fields, so a batch with both is neither.
                let batch: BatchMessage = if message.code_changes.is_some() {
                    serde_json::from_str::<CodeMessage>(text)?.into()
                } else {
                    serde_json::from_str::<OperationsMessage>(text)?.into()
                };
                if !is_uuid_v7(&batch.batch_id) {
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
        /// The person whose connection it is, so that the editor knows whether the same one signs in
        /// again (RT-04.4).
        user_id: &'message str,
        /// Who is here; nobody is named yet.
        people: [(); 0],
    },
    /// The editor has to load the diagram again and then join.
    ReloadNeeded {
        /// The server's version, when the app in the browser has another one: then the page has to be
        /// loaded again, not only the diagram.
        #[serde(skip_serializing_if = "Option::is_none")]
        app_version: Option<&'message str>,
    },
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
    /// The diagram alone has to be loaded again.
    pub(super) const RELOAD_NEEDED: Self = Self::ReloadNeeded { app_version: None };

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
    /// The person's name, and never their email; null once their account is deleted.
    user_name: Option<&'batch str>,
    /// Either these or the change that typed code made.
    #[serde(skip_serializing_if = "Option::is_none")]
    operations: Option<&'batch RawValue>,
    #[serde(skip_serializing_if = "Option::is_none")]
    schema_change: Option<&'batch TypedChange>,
    /// Null when the diagram has no text.
    code_changes: Option<&'batch [TextChange]>,
    is_code_written_again: bool,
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
            user_name: batch.user_name.as_deref(),
            operations: content.operations.as_deref(),
            schema_change: content.schema_change.as_ref(),
            code_changes: content.code_changes.as_deref(),
            is_code_written_again: content.is_code_written_again,
            created_ids: &content.created_ids,
            updated_at: &content.updated_at,
            replaced: &content.replaced,
        }
    }
}

#[cfg(test)]
mod tests {
    use dbtablesketch_core::live::WrittenFields;
    use dbtablesketch_core::protocol::ErrorCode;
    use serde_json::{Value, json};

    use super::super::sent_batch::RefusalCode;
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

    /// The examples that the app's types are compared with (`packages/core-protocol/src/live.test.ts`).
    #[test]
    fn the_shared_examples_are_what_is_read_and_written() {
        let path = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../packages/core-protocol/fixtures/live-messages.json"
        );
        let text = std::fs::read_to_string(path).expect("the examples can be read");
        let examples: Value = serde_json::from_str(&text).expect("the examples are JSON");

        let from_editor = examples["from_editor"].as_array().expect("a list");
        for example in from_editor {
            let read = EditorMessage::read(&example.to_string());
            assert!(read.is_ok(), "{example}");
        }

        let batches = examples["from_server"].as_array().expect("a list");
        let batches = batches.iter().filter(|example| example["type"] == "batch");
        let batches = batches.map(|example| StoredBatch {
            revision: example["revision"].as_i64().expect("a revision"),
            batch_id: example["batch_id"].as_str().expect("an id").to_owned(),
            user_id: example["user_id"].as_str().map(str::to_owned),
            user_name: example["user_name"].as_str().map(str::to_owned),
            content: serde_json::from_str(&example.to_string()).expect("a batch"),
            written: WrittenFields::default(),
        });
        let batches: Vec<StoredBatch> = batches.collect();
        let details = json!({ "user_id": "0193b8a0-0000-7000-8000-0000000000d2" });
        let refusals = [
            RefusedBatch {
                batch_id: "0193b8a0-0000-7000-8000-0000000000b3".to_owned(),
                code: RefusalCode::Server("code_conflict"),
                message: "Somebody else changed this text".to_owned(),
                details: details.as_object().cloned(),
            },
            RefusedBatch {
                batch_id: "0193b8a0-0000-7000-8000-0000000000b4".to_owned(),
                code: RefusalCode::Core(ErrorCode::NotFound),
                message: "The table is gone".to_owned(),
                details: None,
            },
        ];
        let from_server = [
            ServerMessage::Joined {
                revision: 4,
                access: AccessLevel::Edit,
                connection_id: "0193b8a0-0000-7000-8000-0000000000c1",
                user_id: "0193b8a0-0000-7000-8000-0000000000d1",
                people: [],
            },
            ServerMessage::RELOAD_NEEDED,
            ServerMessage::ReloadNeeded {
                app_version: Some("0.3.1"),
            },
            ServerMessage::Batch((&batches[0]).into()),
            ServerMessage::Batch((&batches[1]).into()),
            ServerMessage::Refused(&refusals[0]),
            ServerMessage::Refused(&refusals[1]),
            ServerMessage::Access {
                access: AccessLevel::View,
            },
        ];
        let written = serde_json::to_value(from_server).expect("the messages are written");
        assert_eq!(written, examples["from_server"]);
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
        let SentChange::Operations {
            operations: read, ..
        } = batch.change
        else {
            panic!("the batch has operations");
        };
        assert_eq!(read.get(), operations);

        let message = ServerMessage::Batch(ConfirmedBatch {
            revision: 5,
            batch_id: BATCH_ID,
            connection_id: None,
            user_id: None,
            user_name: None,
            operations: Some(&read),
            schema_change: None,
            code_changes: None,
            is_code_written_again: false,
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
        let code = json!({ "type": "batch", "batch_id": BATCH_ID, "base_revision": 4,
            "code_changes": [{ "from": 0, "to": 2, "insert": "é" }],
            "own_waiting": [{ "batch_id": BATCH_ID, "code_changes": null }],
            "created_objects": [{ "id": "new", "kind": "table", "name": "tags" }] });
        let undo = with_field(
            code.clone(),
            "reverts",
            json!({ "mode": "fields", "changes": [] }),
        );
        for readable in [code.to_string(), undo] {
            let read = EditorMessage::read(&readable);
            assert!(read.is_ok(), "{readable}");
        }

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
            with_field(code.clone(), "operations", json!([])),
            with_field(code.clone(), "created_ids", json!([])),
            with_field(
                code.clone(),
                "code_changes",
                json!([{ "from": -1, "to": 0, "insert": "" }]),
            ),
            with_field(code.clone(), "own_waiting", Value::Null),
            with_field(code, "created_objects", Value::Null),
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
