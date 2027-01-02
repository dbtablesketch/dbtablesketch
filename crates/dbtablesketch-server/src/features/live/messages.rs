//! The messages of a live connection as they are on the wire (`docs/plans/09-core-interface.md`, Live
//! editing): JSON texts with a `type`.

use std::borrow::Cow;
use std::fmt;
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
use crate::features::discussions::told_event::ToldDiscussionEvent;
use crate::features::proposals::told_event::ToldProposalEvent;

/// A message from the editor.
#[derive(Debug)]
pub enum EditorMessage {
    /// Send what came after the editor's revision, and everything from then on.
    Join(JoinMessage),
    /// A change.
    Batch(BatchMessage),
    /// Where the person is and what they have selected, for the others.
    Presence(PersonPosition),
    /// What the person draws while presenting, for the others who present (RT-09).
    Drawing(DrawnNews),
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

/// The most ids a `presence` may have.
pub const MOST_SELECTED_IDS: usize = 1_000;

/// The longest `following` of a `presence`, in bytes: an id of a person is a UUID.
pub const LONGEST_PERSON_ID: usize = 36;

/// A place on the canvas.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct CanvasPoint {
    /// From the left.
    pub x: f64,
    /// From the top.
    pub y: f64,
}

/// The part of the canvas that somebody sees.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct CanvasView {
    /// The left side.
    pub x: f64,
    /// The top.
    pub y: f64,
    /// How wide it is.
    pub width: f64,
    /// How high it is.
    pub height: f64,
}

/// A selection in the DBML text, or the cursor when both are the same.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct CodeSelection {
    /// Where it starts.
    pub from: u64,
    /// Where it ends.
    pub to: u64,
}

/// What somebody has in front of them.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum PersonPlace {
    /// The canvas, alone or beside the code.
    #[default]
    Canvas,
    /// The code alone.
    Code,
    /// The diagram's docs.
    Docs,
    /// Something else over the canvas, such as two versions side by side.
    Other,
}

/// Where somebody is in a diagram and what they have selected.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct PersonPosition {
    /// The pointer, while it is on the canvas.
    pub cursor: Option<CanvasPoint>,
    /// The ids of the selected objects.
    pub selection: Vec<Id>,
    /// The selection in the text, while the person is there.
    pub code_selection: Option<CodeSelection>,
    /// The revision of the text that `code_selection` is placed in.
    pub code_revision: Option<i64>,
    /// What the person sees of the canvas.
    pub view: Option<CanvasView>,
    /// What the person has in front of them.
    pub place: PersonPlace,
    /// Whether the person presents.
    pub is_presenting: bool,
    /// The person they follow (RT-08), passed on as the editor tells it.
    pub following: Option<Id>,
}

/// The fields of a `presence` from the editor. One that can be null has to be there too.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PresenceMessage {
    #[serde(rename = "type")]
    _message_type: IgnoredAny,
    #[serde(deserialize_with = "Option::deserialize")]
    cursor: Option<CanvasPoint>,
    selection: Vec<Id>,
    #[serde(deserialize_with = "Option::deserialize")]
    code_selection: Option<CodeSelection>,
    #[serde(deserialize_with = "Option::deserialize")]
    code_revision: Option<i64>,
    #[serde(deserialize_with = "Option::deserialize")]
    view: Option<CanvasView>,
    place: PersonPlace,
    is_presenting: bool,
    #[serde(deserialize_with = "Option::deserialize")]
    following: Option<Id>,
}

impl TryFrom<PresenceMessage> for PersonPosition {
    type Error = UnreadableMessage;

    /// Holds the message to its bounds. A number that is not finite is no JSON.
    fn try_from(message: PresenceMessage) -> Result<Self, UnreadableMessage> {
        let has_good_ids = message.selection.len() <= MOST_SELECTED_IDS
            && message.selection.iter().all(|id| !id.is_empty());
        let has_good_code = match (message.code_selection, message.code_revision) {
            (None, None) => true,
            (Some(selection), Some(revision)) => selection.from <= selection.to && revision >= 0,
            _ => false,
        };
        let has_good_view = message
            .view
            .is_none_or(|view| view.width >= 0.0 && view.height >= 0.0);
        let has_good_following = message
            .following
            .as_ref()
            .is_none_or(|id| !id.is_empty() && id.len() <= LONGEST_PERSON_ID);
        if !(has_good_ids && has_good_code && has_good_view && has_good_following) {
            return Err(UnreadableMessage);
        }
        Ok(Self {
            cursor: message.cursor,
            selection: message.selection,
            code_selection: message.code_selection,
            code_revision: message.code_revision,
            view: message.view,
            place: message.place,
            is_presenting: message.is_presenting,
            following: message.following,
        })
    }
}

/// The longest id of a stroke, in bytes. The editor gives it, and it is its own for each connection.
pub const LONGEST_STROKE_ID: usize = 36;

/// The farthest place and the greatest width of a drawing. Far above any diagram, and so far below what
/// a number can hold that no number of moves leaves it.
pub const LARGEST_DRAWN_NUMBER: f64 = 1e9;

/// The most places of the laser in one message, which is more than its trail lasts for.
pub const MOST_LASER_PLACES: usize = 32;

/// What a stroke was drawn with.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum StrokeTool {
    /// A line drawn by hand.
    Pen,
    /// A wide one that lets the diagram through.
    Highlighter,
    /// From the first point to the second.
    Arrow,
    /// Around both points.
    Box,
    /// A text whose upper left corner is its one point.
    Text,
}

/// A color of the drawings, which each theme has its own shade of.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
#[expect(missing_docs, reason = "the names say it")]
pub enum DrawingColor {
    Red,
    Blue,
    Green,
    Amber,
    Ink,
}

/// How large the laser is.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
#[expect(missing_docs, reason = "the names say it")]
pub enum LaserSize {
    Thin,
    Medium,
    Thick,
}

/// One thing that somebody drew, in the diagram's places.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct DrawnStroke {
    /// Its id, which only its own person's drawings have to tell apart.
    pub id: String,
    /// What it was drawn with.
    pub tool: StrokeTool,
    /// Its color.
    pub color: DrawingColor,
    /// How wide it is; the size of the letters of a text.
    pub width: f64,
    /// Where it goes, at least one point.
    pub points: Vec<CanvasPoint>,
    /// What a text says, and only a text. It is passed on as it is.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
}

/// Where the laser is.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct LaserPlace {
    /// From the left.
    pub x: f64,
    /// From the top.
    pub y: f64,
    /// Its color.
    pub color: DrawingColor,
    /// Its size.
    pub size: LaserSize,
    /// When it was there, on the clock of [`DrawnNews::at`].
    pub at: f64,
}

/// Where the laser came by on its way.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct LaserWayPlace {
    /// From the left.
    pub x: f64,
    /// From the top.
    pub y: f64,
    /// When it was there, on the clock of [`DrawnNews::at`].
    pub at: f64,
}

impl LaserWayPlace {
    fn is_drawable(&self) -> bool {
        is_drawn_place(self.x, self.y) && is_drawing_time(self.at)
    }
}

/// One step of what somebody draws (D39). Every step but `sharing` goes on to the others as well.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum DrawingStep {
    /// The toggle. On begins with nothing, also when it was on; off takes everything away.
    Sharing {
        /// Whether the drawings are shared from now on.
        is_on: bool,
    },
    /// A stroke that is new, or takes the place of the one with its id.
    PutStroke {
        /// The stroke.
        stroke: DrawnStroke,
        /// The stroke it goes right under; on top of all with null, or when there is none with this id.
        #[serde(deserialize_with = "Option::deserialize")]
        before: Option<String>,
    },
    /// A stroke goes on.
    AddPoints {
        /// The stroke.
        id: String,
        /// The points behind those it has.
        points: Vec<CanvasPoint>,
    },
    /// A stroke is moved, with all its points.
    MoveStroke {
        /// The stroke.
        id: String,
        /// How far to the right.
        x: f64,
        /// How far down.
        y: f64,
    },
    /// Strokes are gone.
    RemoveStrokes {
        /// The strokes.
        ids: Vec<String>,
    },
    /// The laser is somewhere else, or nowhere.
    Laser {
        /// Where it is.
        #[serde(deserialize_with = "Option::deserialize")]
        laser: Option<LaserPlace>,
        /// The places since the last one that was told, the oldest first and `laser` not among them.
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        way: Vec<LaserWayPlace>,
    },
}

impl DrawingStep {
    /// Whether it can be drawn at all. How much one person may share is another question, which is
    /// answered without closing the connection (RT-09.7).
    fn is_drawable(&self) -> bool {
        match self {
            Self::Sharing { .. } => true,
            Self::PutStroke { stroke, before } => {
                is_stroke_id(&stroke.id)
                    && before.as_deref().is_none_or(is_stroke_id)
                    && (0.0..=LARGEST_DRAWN_NUMBER).contains(&stroke.width)
                    && !stroke.points.is_empty()
                    && stroke
                        .points
                        .iter()
                        .all(|point| is_drawn_place(point.x, point.y))
                    && stroke.text.is_some() == (stroke.tool == StrokeTool::Text)
            }
            Self::AddPoints { id, points } => {
                is_stroke_id(id) && points.iter().all(|point| is_drawn_place(point.x, point.y))
            }
            Self::MoveStroke { id, x, y } => is_stroke_id(id) && is_drawn_place(*x, *y),
            Self::RemoveStrokes { ids } => ids.iter().all(|id| is_stroke_id(id)),
            Self::Laser { laser, way } => {
                laser.is_none_or(|laser| {
                    is_drawn_place(laser.x, laser.y) && is_drawing_time(laser.at)
                }) && way.len() < MOST_LASER_PLACES
                    && way.iter().all(LaserWayPlace::is_drawable)
            }
        }
    }
}

fn is_stroke_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= LONGEST_STROKE_ID
}

fn is_drawn_place(x: f64, y: f64) -> bool {
    x.abs() <= LARGEST_DRAWN_NUMBER && y.abs() <= LARGEST_DRAWN_NUMBER
}

fn is_drawing_time(at: f64) -> bool {
    (0.0..=LARGEST_DRAWN_NUMBER).contains(&at)
}

/// What the editor says that its person drew.
#[derive(Clone, Debug, PartialEq)]
pub struct DrawnNews {
    /// When it was told, in milliseconds on a clock of the editor's own that began with its sharing.
    /// The others' editors play what they are told by it (RT-09.9).
    pub at: f64,
    /// What it drew.
    pub steps: Vec<DrawingStep>,
}

/// The fields of a `drawing` from the editor.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct DrawingMessage {
    #[serde(rename = "type")]
    _message_type: IgnoredAny,
    at: f64,
    steps: Vec<DrawingStep>,
}

/// What is new of one connection's drawings.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct DrawingNewsOfPerson {
    /// The connection that shares them.
    pub connection_id: String,
    /// The time of the last message that is in it, on the clock of that connection's editor.
    pub at: f64,
    /// What became of them since the last time, in this order. Empty when somebody only began to share.
    pub steps: Vec<DrawingStep>,
}

/// Why something drawn is not shared (RT-09.7).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum DrawingRefusalCode {
    /// The person shares as many strokes as one may.
    TooManyStrokes,
    /// The stroke has too many points.
    StrokeTooLong,
    /// The text has too many characters.
    TextTooLong,
    /// All that the person shares would be too much.
    TooMuchDrawn,
    /// The message is too long. Nothing of it was taken.
    MessageTooLong,
    /// Too many messages came in a short time. Nothing of this one was taken.
    TooManyMessages,
}

/// What of a `drawing` was not taken. What was shared before stays.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct DrawingRefusal {
    /// The first reason.
    pub code: DrawingRefusalCode,
    /// The strokes that a step was refused for, each once; empty when nothing of the message was taken.
    pub stroke_ids: Vec<String>,
}

/// Somebody who has the diagram open, as everybody else is told: their name, their photo's id and their
/// level, and never their email or the name of a team (RT-02.6).
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct PresentPerson {
    /// The connection; somebody with two tabs has two.
    pub connection_id: String,
    /// The person.
    pub user_id: String,
    /// Their name.
    pub name: String,
    /// The id of their photo for `GET /api/avatars/{avatar_id}`, `null` without one (AC-07.6).
    pub avatar_id: Option<String>,
    /// What they may do.
    pub access: AccessLevel,
    /// Whether they are neither the diagram's owner nor in its team.
    pub is_guest: bool,
    /// What they do.
    #[serde(flatten)]
    pub position: PersonPosition,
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
            "presence" => {
                let presence: PresenceMessage = serde_json::from_str(text)?;
                Ok(Self::Presence(presence.try_into()?))
            }
            "drawing" => {
                let drawing: DrawingMessage = serde_json::from_str(text)?;
                if !is_drawing_time(drawing.at)
                    || !drawing.steps.iter().all(DrawingStep::is_drawable)
                {
                    return Err(UnreadableMessage);
                }
                Ok(Self::Drawing(DrawnNews {
                    at: drawing.at,
                    steps: drawing.steps,
                }))
            }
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
        /// Everybody who is here, in the order of joining, this connection last.
        people: Vec<&'message PresentPerson>,
        /// The diagram's count of what happened in its discussions. Events up to it are no news.
        discussion_count: i64,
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
    /// What is new of the others who are here. `left` goes first: a connection that is in both has
    /// joined again.
    Presence {
        /// Those who came or changed, each whole, in the order of joining.
        people: Vec<&'message PresentPerson>,
        /// The connections that are gone.
        left: &'message [String],
    },
    /// What is new of the drawings of the others, for somebody who presents. `left` goes first: a
    /// connection that is in both has begun to share anew.
    Drawings {
        /// Whether it is the first one since the person began to present: whatever came before it is
        /// void.
        is_first: bool,
        /// Those who share something new, each with their steps.
        people: &'message [DrawingNewsOfPerson],
        /// The connections that share nothing any more.
        left: &'message [String],
    },
    /// Something drawn that is not shared.
    DrawingRefused(&'message DrawingRefusal),
    /// Something happened in a discussion.
    Discussion(&'message ToldDiscussionEvent),
    /// Something happened in the discussions that this server does not know, since another one on the
    /// same database stored it. The editor reads them again.
    DiscussionCount {
        /// The diagram's count now.
        discussion_count: i64,
    },
    /// The person has read something, maybe in another tab. Nobody else is told.
    DiscussionRead {
        /// The thread; null after Mark all as read, after which the editor reads the numbers again.
        thread_id: Option<&'message str>,
        /// The number of the last message read in it; null exactly when `thread_id` is.
        last_read_number: Option<i64>,
    },
    /// A proposal was sent, decided about, opened again or deleted.
    Proposal(&'message ToldProposalEvent),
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

/// A written message about a discussion or a proposal, shared by all whom it is told to. Its `Debug`
/// leaves the text out, which can hold what somebody wrote.
#[derive(Clone)]
pub struct ToldText(Utf8Bytes);

impl ToldText {
    pub(super) fn new(text: Utf8Bytes) -> Self {
        Self(text)
    }

    pub(super) fn into_text(self) -> Utf8Bytes {
        self.0
    }
}

impl fmt::Debug for ToldText {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("ToldText").finish_non_exhaustive()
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
    use time::OffsetDateTime;
    use time::format_description::well_known::Rfc3339;

    use super::super::sent_batch::RefusalCode;
    use super::*;
    use crate::features::discussions::anchor::Anchor;
    use crate::features::discussions::dto::{MessageBody, ThreadBody, ThreadStateBody};
    use crate::features::discussions::pin::PinPlace;
    use crate::features::discussions::repository::{Participant, StoredMessage, StoredThread};
    use crate::features::discussions::told_event::DiscussionChange;
    use crate::features::proposals::told_event::ProposalChange;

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
        let ada = PresentPerson {
            connection_id: "0193b8a0-0000-7000-8000-0000000000c1".to_owned(),
            user_id: "0193b8a0-0000-7000-8000-0000000000d1".to_owned(),
            name: "Ada Lovelace".to_owned(),
            avatar_id: Some(ADA_AVATAR_ID.to_owned()),
            access: AccessLevel::Edit,
            is_guest: false,
            position: PersonPosition::default(),
        };
        let grace = PresentPerson {
            connection_id: "0193b8a0-0000-7000-8000-0000000000c2".to_owned(),
            user_id: "0193b8a0-0000-7000-8000-0000000000d2".to_owned(),
            name: "Grace Hopper".to_owned(),
            avatar_id: None,
            access: AccessLevel::Comment,
            is_guest: true,
            position: PersonPosition {
                cursor: Some(CanvasPoint { x: 12.5, y: -40.5 }),
                selection: vec!["0193b8a0-0000-7000-8000-0000000000a1".to_owned()],
                code_selection: Some(CodeSelection { from: 3, to: 9 }),
                code_revision: Some(4),
                view: Some(CanvasView {
                    x: 0.5,
                    y: 0.5,
                    width: 1280.5,
                    height: 720.5,
                }),
                place: PersonPlace::Canvas,
                is_presenting: true,
                following: Some("0193b8a0-0000-7000-8000-0000000000d1".to_owned()),
            },
        };
        let left = ["0193b8a0-0000-7000-8000-0000000000c3".to_owned()];
        let drawn_people = [drawing_news()];
        let refused_drawing = DrawingRefusal {
            code: DrawingRefusalCode::TooManyStrokes,
            stroke_ids: vec!["stroke-9".to_owned()],
        };
        let from_server = [
            ServerMessage::Joined {
                revision: 4,
                access: AccessLevel::Edit,
                connection_id: "0193b8a0-0000-7000-8000-0000000000c1",
                user_id: "0193b8a0-0000-7000-8000-0000000000d1",
                people: vec![&ada],
                discussion_count: 12,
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
            ServerMessage::Presence {
                people: vec![&grace],
                left: &left,
            },
            ServerMessage::Drawings {
                is_first: true,
                people: &drawn_people,
                left: &left,
            },
            ServerMessage::DrawingRefused(&refused_drawing),
        ];
        let discussion_events = discussion_events();
        let from_discussions = discussion_events.iter().map(ServerMessage::Discussion);
        let proposal_events = proposal_events();
        let from_proposals = proposal_events.iter().map(ServerMessage::Proposal);
        let from_server = from_server
            .into_iter()
            .chain(from_discussions)
            .chain([
                ServerMessage::DiscussionCount {
                    discussion_count: 24,
                },
                ServerMessage::DiscussionRead {
                    thread_id: Some(THREAD_ID),
                    last_read_number: Some(2),
                },
                ServerMessage::DiscussionRead {
                    thread_id: None,
                    last_read_number: None,
                },
            ])
            .chain(from_proposals)
            .collect::<Vec<_>>();
        let written = serde_json::to_value(from_server).expect("the messages are written");
        assert_eq!(written, examples["from_server"]);
    }

    /// Every step that goes on to the others, as the examples have them.
    fn drawing_news() -> DrawingNewsOfPerson {
        let stroke = |id: &str, tool, text: Option<&str>| DrawnStroke {
            id: id.to_owned(),
            tool,
            color: DrawingColor::Red,
            width: 4.5,
            points: vec![CanvasPoint { x: 1.5, y: 2.5 }],
            text: text.map(str::to_owned),
        };
        DrawingNewsOfPerson {
            connection_id: "0193b8a0-0000-7000-8000-0000000000c2".to_owned(),
            at: 1200.5,
            steps: vec![
                DrawingStep::RemoveStrokes {
                    ids: vec!["stroke-1".to_owned()],
                },
                DrawingStep::PutStroke {
                    stroke: stroke("stroke-2", StrokeTool::Pen, None),
                    before: Some("stroke-3".to_owned()),
                },
                DrawingStep::PutStroke {
                    stroke: stroke("stroke-4", StrokeTool::Text, Some("<b>Here</b>")),
                    before: None,
                },
                DrawingStep::MoveStroke {
                    id: "stroke-3".to_owned(),
                    x: 10.5,
                    y: -0.5,
                },
                DrawingStep::AddPoints {
                    id: "stroke-3".to_owned(),
                    points: vec![CanvasPoint { x: 3.5, y: 4.5 }],
                },
                DrawingStep::Laser {
                    laser: Some(LaserPlace {
                        x: 5.5,
                        y: 6.5,
                        color: DrawingColor::Ink,
                        size: LaserSize::Thick,
                        at: 1190.5,
                    }),
                    way: vec![LaserWayPlace {
                        x: 5.25,
                        y: 6.25,
                        at: 1160.5,
                    }],
                },
            ],
        }
    }

    // AC: RT-09.7
    #[test]
    fn rt_09_7_a_step_that_nobody_can_draw_makes_the_message_unreadable() {
        let read = |step: &Value| {
            EditorMessage::read(&json!({ "type": "drawing", "at": 0, "steps": [step] }).to_string())
        };
        let changed = |step: &Value, path: &str, value: Value| {
            let mut step = step.clone();
            *step.pointer_mut(path).expect("the field is there") = value;
            step
        };
        let without = |step: &Value, field: &str| {
            let mut step = step.clone();
            step.as_object_mut().expect("an object").remove(field);
            step
        };
        let longest_id = "a".repeat(LONGEST_STROKE_ID);
        let pen = json!({ "kind": "put_stroke", "before": null, "stroke": { "id": longest_id,
            "tool": "pen", "color": "ink", "width": 0, "points": [{ "x": -1e9, "y": 1e9 }] } });
        let written = json!({ "kind": "put_stroke", "before": "b", "stroke": { "id": "a",
            "tool": "text", "color": "red", "width": 2, "points": [{ "x": 0, "y": 0 }],
            "text": "" } });
        let more = json!({ "kind": "add_points", "id": "a", "points": [{ "x": 1, "y": 1 }] });
        let moved = json!({ "kind": "move_stroke", "id": "a", "x": 1, "y": 1 });
        let removed = json!({ "kind": "remove_strokes", "ids": ["a"] });
        let laser = json!({ "kind": "laser",
            "laser": { "x": 1, "y": 1, "color": "red", "size": "thin", "at": 9 },
            "way": vec![json!({ "x": 0, "y": 1, "at": 0 }); MOST_LASER_PLACES - 1] });
        let no_laser = json!({ "kind": "laser", "laser": null });
        let sharing = json!({ "kind": "sharing", "is_on": true });
        for step in [
            &pen, &written, &more, &moved, &removed, &laser, &no_laser, &sharing,
        ] {
            assert!(read(step).is_ok(), "{step}");
        }

        let too_long_id = json!("a".repeat(LONGEST_STROKE_ID + 1));
        for step in [
            json!({ "kind": "clear" }),
            changed(&pen, "/stroke/id", json!("")),
            changed(&pen, "/stroke/id", too_long_id.clone()),
            changed(&pen, "/stroke/tool", json!("eraser")),
            changed(&pen, "/stroke/tool", json!("text")),
            changed(&pen, "/stroke/color", json!("#ff0000")),
            changed(&pen, "/stroke/width", json!(-0.5)),
            changed(&pen, "/stroke/width", json!(1e10)),
            changed(&pen, "/stroke/points", json!([])),
            changed(&pen, "/stroke/points/0/x", json!(1e10)),
            changed(&pen, "/before", json!("")),
            without(&pen, "before"),
            changed(&written, "/stroke/tool", json!("pen")),
            changed(&more, "/id", too_long_id),
            changed(&more, "/points/0/y", json!(-1e10)),
            changed(&moved, "/x", json!(1e10)),
            changed(&moved, "/y", json!("1")),
            changed(&removed, "/ids", json!([""])),
            changed(&laser, "/laser/size", json!("huge")),
            changed(&laser, "/laser/x", json!(1e10)),
            changed(&laser, "/laser/at", json!(-1)),
            changed(&laser, "/way/0/y", json!(1e10)),
            changed(&laser, "/way/0/at", json!(1e10)),
            changed(
                &laser,
                "/way",
                json!(vec![json!({ "x": 0, "y": 1, "at": 0 }); MOST_LASER_PLACES]),
            ),
            without(&no_laser, "laser"),
            changed(&sharing, "/is_on", json!(1)),
            json!({ "kind": "sharing", "is_on": true, "name": "Ada" }),
        ] {
            assert!(read(&step).is_err(), "{step}");
        }
        let endless = r#"{"type":"drawing","at":0,"steps":[{"kind":"move_stroke","id":"a","x":1e999,"y":0}]}"#;
        assert!(EditorMessage::read(endless).is_err());
        for unreadable in [
            r#"{"type":"drawing","at":0}"#,
            r#"{"type":"drawing","steps":[]}"#,
            r#"{"type":"drawing","at":-1,"steps":[]}"#,
        ] {
            assert!(EditorMessage::read(unreadable).is_err(), "{unreadable}");
        }
    }

    const THREAD_ID: &str = "0193b8a0-0000-7000-8000-0000000000e1";
    const ADA_AVATAR_ID: &str = "5f0c2a9be1d4473f8a6b0c9d2e7f1a34";

    fn time_of(text: &str) -> OffsetDateTime {
        OffsetDateTime::parse(text, &Rfc3339).expect("a time")
    }

    fn ada_and_grace() -> [Participant; 2] {
        [
            ("d1", "Ada Lovelace", Some(ADA_AVATAR_ID)),
            ("d2", "Grace Hopper", None),
        ]
        .map(|(id_end, name, avatar_id)| Participant {
            id: format!("0193b8a0-0000-7000-8000-0000000000{id_end}"),
            name: name.to_owned(),
            avatar_id: avatar_id.map(str::to_owned),
        })
    }

    /// One event of each kind, two of a deleted message, as the examples have them.
    fn discussion_events() -> Vec<ToldDiscussionEvent> {
        let [ada, grace] = ada_and_grace();
        let sent_at = time_of("2026-12-28T09:30:00Z");
        let later = time_of("2026-12-28T09:31:00Z");
        let message = |number: i64, author: &Participant, text: Option<&str>| StoredMessage {
            id: format!("0193b8a0-0000-7000-8000-0000000000f{number}"),
            number,
            author: Some(author.clone()),
            text: text.map(str::to_owned),
            created_at: sent_at,
            edited_at: None,
            mentions: Vec::new(),
        };
        let written = |message| MessageBody::from_stored(message).expect("a message");
        let open_thread = StoredThread {
            id: THREAD_ID.to_owned(),
            anchor: Anchor::Table {
                id: "0193b8a0-0000-7000-8000-0000000000a1".to_owned(),
            },
            started_by: Some(ada.clone()),
            started_at: sent_at,
            resolved_at: None,
            resolved_by: None,
            last_anchor_name: None,
            pin: Some(PinPlace { x: 24.5, y: 40.5 }),
            last_spot: None,
            messages: vec![message(1, &ada, Some("Is this complete?"))],
        };
        let resolved_thread = StoredThread {
            resolved_at: Some(later),
            resolved_by: Some(grace.clone()),
            ..open_thread.clone()
        };
        let attached_thread = StoredThread {
            anchor: Anchor::Diagram,
            pin: Some(PinPlace {
                x: 1200.5,
                y: -80.5,
            }),
            ..resolved_thread.clone()
        };
        let emptied = message(1, &ada, None);
        let changes = [
            (
                &ada,
                DiscussionChange::ThreadStarted {
                    thread: ThreadBody::from_stored(open_thread).expect("a thread"),
                },
            ),
            (
                &grace,
                DiscussionChange::MessageAdded {
                    message: written(message(2, &grace, Some("Not yet."))),
                },
            ),
            (
                &grace,
                DiscussionChange::MessageChanged {
                    message: written(StoredMessage {
                        edited_at: Some(later),
                        mentions: vec![ada.clone()],
                        ..message(
                            2,
                            &grace,
                            Some("Yes. @{0193b8a0-0000-7000-8000-0000000000d1}"),
                        )
                    }),
                },
            ),
            (
                &ada,
                DiscussionChange::MessageDeleted {
                    message_id: emptied.id.clone(),
                    message: Some(written(emptied)),
                },
            ),
            (
                &grace,
                DiscussionChange::StatusChanged {
                    thread: ThreadStateBody::from_stored(resolved_thread).expect("a thread"),
                },
            ),
            (
                &ada,
                DiscussionChange::AnchorChanged {
                    thread: ThreadStateBody::from_stored(attached_thread).expect("a thread"),
                },
            ),
            (
                &ada,
                DiscussionChange::MessageDeleted {
                    message_id: message(3, &ada, None).id,
                    message: None,
                },
            ),
            (&ada, DiscussionChange::ThreadDeleted),
        ];
        (13..)
            .zip(changes)
            .map(|(discussion_count, (person, change))| ToldDiscussionEvent {
                discussion_count,
                thread_id: THREAD_ID.to_owned(),
                user_id: person.id.clone(),
                user_name: person.name.clone(),
                change,
            })
            .collect()
    }

    /// One event of each kind, as the examples have them.
    fn proposal_events() -> Vec<ToldProposalEvent> {
        let [ada, grace] = ada_and_grace();
        [
            (&grace, ProposalChange::Sent, 2),
            (&ada, ProposalChange::Declined, 1),
            (&ada, ProposalChange::Reopened, 2),
            (&ada, ProposalChange::Applied, 1),
            (&grace, ProposalChange::Deleted, 1),
        ]
        .into_iter()
        .map(|(person, change, open_count)| ToldProposalEvent {
            proposal_id: "0193b8a0-0000-7000-8000-000000000091".to_owned(),
            change,
            user_name: person.name.clone(),
            open_count,
        })
        .collect()
    }

    #[test]
    fn no_debug_text_of_an_event_holds_what_somebody_wrote() {
        for event in discussion_events() {
            let message = ServerMessage::Discussion(&event);
            let told = ToldText::new(message.text().expect("a message"));
            for debug_text in [format!("{message:?}"), format!("{told:?}")] {
                for written in ["complete", "Not yet", "Yes."] {
                    assert!(!debug_text.contains(written));
                }
            }
        }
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
            "selection": ["a"], "code_selection": { "from": 2, "to": 2 }, "code_revision": 4,
            "view": { "x": -1.5, "y": 0, "width": 0, "height": 9 },
            "place": "other", "is_presenting": false, "following": "a".repeat(LONGEST_PERSON_ID) });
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
            with_field(presence.clone(), "name", json!("Ada")),
            with_field(presence.clone(), "cursor", Value::Null),
            with_field(presence.clone(), "cursor", json!({ "x": 1 })),
            with_field(presence.clone(), "cursor", json!({ "x": 1, "y": "2" })),
            presence.to_string().replace(r#""x":-1.5"#, r#""x":1e999"#),
            with_field(presence.clone(), "selection", Value::Null),
            with_field(presence.clone(), "selection", json!([1])),
            with_field(presence.clone(), "selection", json!([""])),
            with_field(
                presence.clone(),
                "selection",
                json!(vec!["a"; MOST_SELECTED_IDS + 1]),
            ),
            with_field(
                presence.clone(),
                "code_selection",
                json!({ "from": 3, "to": 2 }),
            ),
            with_field(
                presence.clone(),
                "code_selection",
                json!({ "from": -1, "to": 2 }),
            ),
            with_field(presence.clone(), "code_revision", json!(-1)),
            presence
                .to_string()
                .replace(r#""code_revision":4"#, r#""code_revision":null"#),
            with_field(presence.clone(), "place", Value::Null),
            with_field(presence.clone(), "place", json!("garden")),
            with_field(presence.clone(), "is_presenting", Value::Null),
            with_field(presence.clone(), "is_presenting", json!(1)),
            with_field(presence.clone(), "following", Value::Null),
            with_field(presence.clone(), "following", json!("")),
            with_field(
                presence.clone(),
                "following",
                json!("a".repeat(LONGEST_PERSON_ID + 1)),
            ),
            with_field(
                presence,
                "view",
                json!({ "x": 0, "y": 0, "width": -1, "height": 9 }),
            ),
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
