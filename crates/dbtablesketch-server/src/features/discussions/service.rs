//! The rules of discussions (DS-01.1 to DS-01.3, DS-04, DS-05, DS-10.4): whoever has comment on a
//! diagram starts threads about what is in it, answers in them, resolves them, opens them again and
//! attaches them to something else, and a request sent again changes nothing. They change and delete
//! what they wrote themselves, and whoever has edit deletes anybody's (DS-06).
//! Whoever can open the diagram reads them (DS-02.6, DS-03.7) and has marks of their own for what they
//! have read (DS-03.5, DS-03.6). A message mentions people who can open the diagram (DS-09.3). What is
//! stored is told to everybody who has the diagram open (RT-03), and people who are away get a mail
//! about it (DS-09.4).

use std::borrow::Cow;
use std::sync::Arc;

use axum::extract::FromRef;
use dbtablesketch_core::file_format::read_document;
use serde_json::value::RawValue;
use tokio::task::JoinHandle;
use uuid::Uuid;

use super::anchor::Anchor;
use super::dto::{MessageBody, ThreadBody, ThreadStateBody};
use super::hearers::{Hearers, WrittenMessage};
use super::mentions::mentioned_ids;
use super::message_text::text_field_error;
use super::page::{ThreadListQuery, ThreadQuery, end_page, read_kind};
use super::pin::read_pin;
use super::repository::{
    AnchorNumbers, DeletedMessage, DiscussionRepository, ListedThread, NewAnchor, NewMessage,
    NewText, NewThread, Participant, PinnedThread, Reader, StoredMessage, StoredThread, ThreadKind,
    ThreadStatus,
};
use super::told_event::{DiscussionChange, DiscussionNews, ToldDiscussionEvent, ToldReadMark};
use crate::error::{AppError, FieldError};
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::access::service::AccessService;
use crate::features::accounts::repository::User;
use crate::features::auth::clock::Clock;
use crate::features::diagrams::repository::DiagramRepository;
use crate::features::diagrams::service::diagram_not_found;
use crate::features::live::service::LiveService;
use crate::features::notifications::service::NotificationService;
use crate::state::AppState;

/// The message a missing thread answers with; a thread of another diagram answers the same.
pub const THREAD_NOT_FOUND_MESSAGE: &str = "No discussion has this id.";

/// The message a missing message answers with; one of another thread answers the same.
pub const MESSAGE_NOT_FOUND_MESSAGE: &str = "No message of this discussion has this id.";

/// The message somebody gets who wants to change what another person wrote.
pub const NOT_THE_AUTHOR_MESSAGE: &str = "Only the person who wrote a message can change it.";

/// How many threads a page of the list has.
pub const PAGE_THREAD_COUNT: usize = 50;

/// How many messages a page of a thread has.
pub const PAGE_MESSAGE_COUNT: usize = 100;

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
    /// Where its pin is, as it was sent; `None` for a discussion.
    pub pin: Option<Box<RawValue>>,
    /// Its first message.
    pub first_message: MessageInput,
}

/// One page of a diagram's threads. Not `Debug`, as the threads are not.
pub struct ThreadListPage {
    /// The threads, the one with the newest message first.
    pub threads: Vec<ListedThread>,
    /// The cursor of the next page, `None` on the last.
    pub next_cursor: Option<String>,
    /// The diagram's `discussion_count` from before the threads were read.
    pub discussion_count: i64,
}

/// A thread with one page of its messages. Not `Debug`, as the thread is not.
pub struct ThreadPage {
    /// The thread, its messages in their order.
    pub thread: StoredThread,
    /// The cursor of the messages before these, `None` when there are none.
    pub next_cursor: Option<String>,
}

/// How many discussions a diagram has and which canvas threads, for one person.
#[derive(Debug)]
pub struct DiscussionSummary {
    /// The anchors with an open discussion.
    pub open_anchors: Vec<AnchorNumbers>,
    /// All unread discussions, open or resolved.
    pub unread_count: i64,
    /// The canvas threads, open or resolved.
    pub pinned_threads: Vec<PinnedThread>,
    /// The unread ones of these.
    pub unread_pinned_count: i64,
    /// The diagram's `discussion_count` from before the threads were counted.
    pub discussion_count: i64,
}

/// Starts threads, answers in them and reads them for the signed-in user, with the ports it needs.
#[derive(Clone)]
pub struct DiscussionService {
    discussions: Arc<dyn DiscussionRepository>,
    diagrams: Arc<dyn DiagramRepository>,
    access: AccessService,
    live: LiveService,
    hearers: Hearers,
    clock: Arc<dyn Clock>,
}

/// Who writes, for as long as the write runs, which can be longer than the request.
struct Writer {
    user_id: String,
    user_name: String,
}

impl Writer {
    fn new(user: &User) -> Self {
        Self {
            user_id: user.id.clone(),
            user_name: user.name.clone(),
        }
    }

    /// The lowest level that may write in discussions, judged in the transaction of a write.
    fn comment_check(&self) -> LevelCheck<'_> {
        LevelCheck::new(&self.user_id, AccessLevel::Comment)
    }

    /// The level that one's own marks need, judged in the transaction of a mark.
    fn view_check(&self) -> LevelCheck<'_> {
        LevelCheck::new(&self.user_id, AccessLevel::View)
    }

    /// The news of what this person did in the thread, stored at this count.
    fn news(
        self,
        discussion_count: i64,
        thread_id: String,
        change: DiscussionChange,
    ) -> DiscussionNews {
        DiscussionNews::Event(Box::new(ToldDiscussionEvent {
            discussion_count,
            thread_id,
            user_id: self.user_id,
            user_name: self.user_name,
            change,
        }))
    }
}

impl FromRef<AppState> for DiscussionService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            discussions: state.discussions.clone(),
            diagrams: state.diagrams.clone(),
            access: AccessService::from_ref(state),
            live: LiveService::from_ref(state),
            hearers: Hearers {
                discussions: state.discussions.clone(),
                notifications: NotificationService::from_ref(state),
            },
            clock: state.clock.clone(),
        }
    }
}

impl DiscussionService {
    /// Starts a thread with its first message (DS-01.1), a canvas thread when it has a pin (DS-11.3),
    /// which needs comment. The level is asked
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
        let pin = read_pin(input.pin.as_deref(), &input.anchor);
        check_fields([
            id_field_error("thread_id", &input.thread_id),
            id_field_error("message_id", &input.first_message.message_id),
            text_field_error(&input.first_message.text),
            pin.as_ref().err().cloned(),
        ])?;
        let is_anchor_in_diagram = self.has_object(diagram_id, &input.anchor).await?;
        let new_thread = NewThread {
            id: input.thread_id,
            diagram_id: diagram_id.to_owned(),
            anchor: input.anchor,
            pin: pin.unwrap_or_default(),
            is_anchor_in_diagram,
            first_message: self.new_message(input.first_message),
        };
        let (discussions, writer) = (self.discussions.clone(), Writer::new(user));
        let (hearers, id_of_diagram) = (self.hearers.clone(), diagram_id.to_owned());
        let message_id = new_thread.first_message.id.clone();
        let write = async move {
            let stored = discussions
                .start_thread(writer.comment_check(), new_thread)
                .await?;
            let thread = stored.answer;
            let Some(discussion_count) = stored.discussion_count else {
                return Ok(((thread, None), None));
            };
            let mailing = hearers.tell(WrittenMessage {
                author_user_id: writer.user_id.clone(),
                diagram_id: id_of_diagram,
                thread_id: thread.id.clone(),
                message_id,
                message_number: 1,
                stored_at_count: discussion_count,
                is_new: true,
            });
            let change = DiscussionChange::ThreadStarted {
                thread: ThreadBody::from_stored(thread.clone())?,
            };
            let news = writer.news(discussion_count, thread.id.clone(), change);
            Ok(((thread, Some(mailing)), Some(news)))
        };
        let (thread, mailing) = self.live.write_discussion(diagram_id, write).await?;
        mails_enqueued(mailing).await;
        Ok(thread)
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
        let new_message = self.new_message(input);
        let (discussions, writer) = (self.discussions.clone(), Writer::new(user));
        let hearers = self.hearers.clone();
        let (id_of_diagram, thread_id) = (diagram_id.to_owned(), thread_id.to_owned());
        let write = async move {
            let stored = discussions
                .add_message(
                    writer.comment_check(),
                    &id_of_diagram,
                    &thread_id,
                    new_message,
                )
                .await?;
            let message = stored.answer;
            let Some(discussion_count) = stored.discussion_count else {
                return Ok(((message, None), None));
            };
            let mailing = hearers.tell(WrittenMessage {
                author_user_id: writer.user_id.clone(),
                diagram_id: id_of_diagram,
                thread_id: thread_id.clone(),
                message_id: message.id.clone(),
                message_number: message.number,
                stored_at_count: discussion_count,
                is_new: true,
            });
            let change = DiscussionChange::MessageAdded {
                message: MessageBody::from_stored(message.clone())?,
            };
            let news = writer.news(discussion_count, thread_id, change);
            Ok(((message, Some(mailing)), Some(news)))
        };
        let (message, mailing) = self.live.write_discussion(diagram_id, write).await?;
        mails_enqueued(mailing).await;
        Ok(message)
    }

    /// Resolves a thread or opens it again (DS-04.1), which needs comment. A thread that has the status
    /// already stays as it is (DS-04.3).
    pub async fn set_thread_status(
        &self,
        user: &User,
        diagram_id: &str,
        thread_id: &str,
        status: ThreadStatus,
    ) -> Result<StoredThread, AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::Comment)
            .await?;
        if !is_uuid_v7(thread_id) {
            return Err(thread_not_found());
        }
        let changed_at = self.clock.now();
        let (discussions, writer) = (self.discussions.clone(), Writer::new(user));
        let (id_of_diagram, thread_id) = (diagram_id.to_owned(), thread_id.to_owned());
        let write = async move {
            let stored = discussions
                .set_thread_status(
                    writer.comment_check(),
                    &id_of_diagram,
                    &thread_id,
                    status,
                    changed_at,
                )
                .await?;
            let thread = stored.answer;
            let Some(discussion_count) = stored.discussion_count else {
                return Ok((thread, None));
            };
            let change = DiscussionChange::StatusChanged {
                thread: ThreadStateBody::from_stored(thread.clone())?,
            };
            let news = writer.news(discussion_count, thread_id, change);
            Ok((thread, Some(news)))
        };
        self.live.write_discussion(diagram_id, write).await
    }

    /// Attaches a thread to another object or to the whole diagram (DS-05.3), a canvas thread with its
    /// pin there, which also moves, connects and frees it (DS-13.3). It needs comment. The level is asked before the document is read, as in [`DiscussionService::start_thread`].
    pub async fn attach_thread(
        &self,
        user: &User,
        diagram_id: &str,
        thread_id: &str,
        anchor: Anchor,
        given_pin: Option<&RawValue>,
    ) -> Result<StoredThread, AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::Comment)
            .await?;
        if !is_uuid_v7(thread_id) {
            return Err(thread_not_found());
        }
        let pin = read_pin(given_pin, &anchor)
            .map_err(|field_error| AppError::InvalidFields(vec![field_error]))?;
        let is_anchor_in_diagram = self.has_object(diagram_id, &anchor).await?;
        let new_anchor = NewAnchor {
            anchor,
            pin,
            is_in_diagram: is_anchor_in_diagram,
        };
        let (discussions, writer) = (self.discussions.clone(), Writer::new(user));
        let (id_of_diagram, thread_id) = (diagram_id.to_owned(), thread_id.to_owned());
        let write = async move {
            let stored = discussions
                .attach_thread(
                    writer.comment_check(),
                    &id_of_diagram,
                    &thread_id,
                    new_anchor,
                )
                .await?;
            let thread = stored.answer;
            let Some(discussion_count) = stored.discussion_count else {
                return Ok((thread, None));
            };
            let change = DiscussionChange::AnchorChanged {
                thread: ThreadStateBody::from_stored(thread.clone())?,
            };
            let news = writer.news(discussion_count, thread_id, change);
            Ok((thread, Some(news)))
        };
        self.live.write_discussion(diagram_id, write).await
    }

    /// Changes the text of the person's own message (DS-01.6), which needs comment. Nobody changes what
    /// another person wrote, whatever their level (DS-06.3).
    pub async fn change_message(
        &self,
        user: &User,
        diagram_id: &str,
        thread_id: &str,
        message_id: &str,
        text: String,
    ) -> Result<StoredMessage, AppError> {
        self.require_comment_on_message(user, diagram_id, thread_id, message_id)
            .await?;
        check_fields([text_field_error(&text)])?;
        let new_text = NewText {
            mentioned_user_ids: mentioned_ids(&text),
            text,
            changed_at: self.clock.now(),
        };
        let (discussions, writer) = (self.discussions.clone(), Writer::new(user));
        let (id_of_diagram, thread_id) = (diagram_id.to_owned(), thread_id.to_owned());
        let message_id = message_id.to_owned();
        let hearers = self.hearers.clone();
        let write = async move {
            let stored = discussions
                .change_message(
                    writer.comment_check(),
                    &id_of_diagram,
                    &thread_id,
                    &message_id,
                    new_text,
                )
                .await?;
            let message = stored.answer;
            let Some(discussion_count) = stored.discussion_count else {
                return Ok(((message, None), None));
            };
            let mailing = hearers.tell(WrittenMessage {
                author_user_id: writer.user_id.clone(),
                diagram_id: id_of_diagram,
                thread_id: thread_id.clone(),
                message_id,
                message_number: message.number,
                stored_at_count: discussion_count,
                is_new: false,
            });
            let change = DiscussionChange::MessageChanged {
                message: MessageBody::from_stored(message.clone())?,
            };
            let news = writer.news(discussion_count, thread_id, change);
            Ok(((message, Some(mailing)), Some(news)))
        };
        let (message, mailing) = self.live.write_discussion(diagram_id, write).await?;
        mails_enqueued(mailing).await;
        Ok(message)
    }

    /// Deletes a message (DS-06.3, DS-06.5): one's own with comment, anybody's with edit.
    pub async fn delete_message(
        &self,
        user: &User,
        diagram_id: &str,
        thread_id: &str,
        message_id: &str,
    ) -> Result<(), AppError> {
        self.require_comment_on_message(user, diagram_id, thread_id, message_id)
            .await?;
        let (discussions, writer) = (self.discussions.clone(), Writer::new(user));
        let (id_of_diagram, thread_id) = (diagram_id.to_owned(), thread_id.to_owned());
        let message_id = message_id.to_owned();
        let write = async move {
            let stored = discussions
                .delete_message(
                    writer.comment_check(),
                    &id_of_diagram,
                    &thread_id,
                    &message_id,
                )
                .await?;
            let Some(discussion_count) = stored.discussion_count else {
                return Ok(((), None));
            };
            let change = match stored.answer {
                DeletedMessage::GoneWithThread => DiscussionChange::ThreadDeleted,
                DeletedMessage::Gone => DiscussionChange::MessageDeleted {
                    message_id,
                    message: None,
                },
                DeletedMessage::Emptied(message) => DiscussionChange::MessageDeleted {
                    message_id,
                    message: Some(MessageBody::from_stored(message)?),
                },
            };
            let news = writer.news(discussion_count, thread_id, change);
            Ok(((), Some(news)))
        };
        self.live.write_discussion(diagram_id, write).await
    }

    /// Deletes a thread with its messages (DS-06.4): any with edit, and with comment one's own in which
    /// nobody else has written.
    pub async fn delete_thread(
        &self,
        user: &User,
        diagram_id: &str,
        thread_id: &str,
    ) -> Result<(), AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::Comment)
            .await?;
        if !is_uuid_v7(thread_id) {
            return Err(thread_not_found());
        }
        let (discussions, writer) = (self.discussions.clone(), Writer::new(user));
        let (id_of_diagram, thread_id) = (diagram_id.to_owned(), thread_id.to_owned());
        let write = async move {
            let stored = discussions
                .delete_thread(writer.comment_check(), &id_of_diagram, &thread_id)
                .await?;
            let news = stored.discussion_count.map(|discussion_count| {
                writer.news(discussion_count, thread_id, DiscussionChange::ThreadDeleted)
            });
            Ok(((), news))
        };
        self.live.write_discussion(diagram_id, write).await
    }

    /// Whom the person may mention in the diagram, by name (DS-09.2), which needs comment.
    pub async fn list_mentionable_people(
        &self,
        user: &User,
        diagram_id: &str,
    ) -> Result<Vec<Participant>, AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::Comment)
            .await?;
        self.discussions
            .list_mentionable_people(diagram_id, &user.id)
            .await
    }

    /// One page of the diagram's threads (DS-02.6), which needs view. The first look at them makes
    /// everything there count as read (DS-03.6).
    pub async fn list_threads(
        &self,
        user: &User,
        diagram_id: &str,
        query: &ThreadListQuery,
    ) -> Result<ThreadListPage, AppError> {
        self.require_view(user, diagram_id).await?;
        let (filter, place) = query.read(PAGE_THREAD_COUNT)?;
        let position = self
            .discussions
            .find_reading_position(view_check(user), diagram_id)
            .await?;
        let reader = Reader {
            user_id: &user.id,
            read_before: position.read_before_of(filter.kind),
        };
        let mut threads = self
            .discussions
            .list_threads(diagram_id, reader, &filter, place)
            .await?;
        let next_cursor = end_page(&mut threads, PAGE_THREAD_COUNT, |thread| {
            thread.newest_stored_at_count
        });
        Ok(ThreadListPage {
            threads,
            next_cursor,
            discussion_count: position.discussion_count,
        })
    }

    /// A thread with one page of its messages from the newest (DS-02.6), which needs view.
    pub async fn read_thread(
        &self,
        user: &User,
        diagram_id: &str,
        thread_id: &str,
        query: &ThreadQuery,
    ) -> Result<ThreadPage, AppError> {
        self.require_view(user, diagram_id).await?;
        if !is_uuid_v7(thread_id) {
            return Err(thread_not_found());
        }
        let place = query.read(PAGE_MESSAGE_COUNT)?;
        let mut thread = self
            .discussions
            .find_thread(diagram_id, thread_id, place)
            .await?
            .ok_or_else(thread_not_found)?;
        let next_cursor = end_page(&mut thread.messages, PAGE_MESSAGE_COUNT, |message| {
            message.number
        });
        thread.messages.reverse();
        Ok(ThreadPage {
            thread,
            next_cursor,
        })
    }

    /// The numbers of the badges and the panel's tabs with the pins (DS-03.7, DS-13.6), which needs view. It reads no document,
    /// so an anchor whose object is deleted is among them. The first look makes everything there count
    /// as read (DS-03.6).
    pub async fn summarize(
        &self,
        user: &User,
        diagram_id: &str,
    ) -> Result<DiscussionSummary, AppError> {
        self.require_view(user, diagram_id).await?;
        let position = self
            .discussions
            .find_reading_position(view_check(user), diagram_id)
            .await?;
        let reader_of = |kind| Reader {
            user_id: &user.id,
            read_before: position.read_before_of(kind),
        };
        let mut anchors = self
            .discussions
            .count_threads(diagram_id, reader_of(ThreadKind::Discussion))
            .await?;
        let pinned_threads = self
            .discussions
            .list_pinned_threads(diagram_id, reader_of(ThreadKind::CanvasThread))
            .await?;
        let unread_pinned = pinned_threads.iter().filter(|thread| thread.is_unread);
        let unread_pinned_count =
            i64::try_from(unread_pinned.count()).map_err(AppError::internal)?;
        let unread_count = anchors.iter().map(|numbers| numbers.unread_count).sum();
        anchors.retain(|numbers| numbers.open_count > 0);
        Ok(DiscussionSummary {
            open_anchors: anchors,
            unread_count,
            pinned_threads,
            unread_pinned_count,
            discussion_count: position.discussion_count,
        })
    }

    /// Marks a thread as read up to the last message the person has seen (DS-03.5), which needs view. A
    /// mark that moved is told to the person's own connections (RT-03.5), behind the messages it is
    /// about.
    pub async fn mark_thread_read(
        &self,
        user: &User,
        diagram_id: &str,
        thread_id: &str,
        message_id: &str,
    ) -> Result<(), AppError> {
        self.require_view(user, diagram_id).await?;
        if !is_uuid_v7(thread_id) {
            return Err(thread_not_found());
        }
        check_fields([id_field_error("message_id", message_id)])?;
        let (discussions, writer) = (self.discussions.clone(), Writer::new(user));
        let (id_of_diagram, thread_id) = (diagram_id.to_owned(), thread_id.to_owned());
        let message_id = message_id.to_owned();
        let write = async move {
            let moved_to = discussions
                .mark_thread_read(writer.view_check(), &id_of_diagram, &thread_id, &message_id)
                .await?;
            let news = moved_to.map(|number| {
                DiscussionNews::Read(ToldReadMark {
                    user_id: writer.user_id,
                    thread_mark: Some((thread_id, number)),
                })
            });
            Ok(((), news))
        };
        self.live.write_discussion(diagram_id, write).await
    }

    /// Marks all discussions of the diagram, or all its canvas threads (DS-12.6), as read as far as the
    /// person has seen them: what was stored up to the `discussion_count` they read (DS-03.6). It needs
    /// view.
    pub async fn mark_all_read(
        &self,
        user: &User,
        diagram_id: &str,
        given_kind: Option<&str>,
        seen_count: i64,
    ) -> Result<(), AppError> {
        self.require_view(user, diagram_id).await?;
        let kind = read_kind(given_kind);
        let count_error = (seen_count < 0).then_some(FieldError {
            field: Cow::Borrowed("discussion_count"),
            code: "count_invalid",
            message: "Give the count the list or the summary answered.",
        });
        check_fields([count_error, kind.as_ref().err().cloned()])?;
        let kind = kind.unwrap_or_default();
        let (discussions, writer) = (self.discussions.clone(), Writer::new(user));
        let id_of_diagram = diagram_id.to_owned();
        let write = async move {
            let has_moved = discussions
                .mark_all_read(writer.view_check(), &id_of_diagram, kind, seen_count)
                .await?;
            let news = has_moved.then_some(DiscussionNews::Read(ToldReadMark {
                user_id: writer.user_id,
                thread_mark: None,
            }));
            Ok(((), news))
        };
        self.live.write_discussion(diagram_id, write).await
    }

    /// Asks for comment, and answers a thread or a message whose id none can have as a missing one.
    async fn require_comment_on_message(
        &self,
        user: &User,
        diagram_id: &str,
        thread_id: &str,
        message_id: &str,
    ) -> Result<(), AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::Comment)
            .await?;
        if !is_uuid_v7(thread_id) {
            return Err(thread_not_found());
        }
        if !is_uuid_v7(message_id) {
            return Err(message_not_found());
        }
        Ok(())
    }

    async fn require_view(&self, user: &User, diagram_id: &str) -> Result<(), AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::View)
            .await?;
        Ok(())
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
            mentioned_user_ids: mentioned_ids(&input.text),
            text: input.text,
            created_at: self.clock.now(),
        }
    }
}

/// Waits until the mails about a message are in the queue, so that they are when the request is
/// answered; everybody who has the diagram open was told before.
async fn mails_enqueued(mailing: Option<JoinHandle<()>>) {
    if let Some(mailing) = mailing
        && let Err(error) = mailing.await
    {
        tracing::warn!(%error, "the mails about a message were not all put into the queue");
    }
}

/// The 404 a missing thread answers with.
pub(crate) fn thread_not_found() -> AppError {
    AppError::NotFound {
        message: THREAD_NOT_FOUND_MESSAGE.to_owned(),
    }
}

/// The 404 a missing message answers with.
pub(crate) fn message_not_found() -> AppError {
    AppError::NotFound {
        message: MESSAGE_NOT_FOUND_MESSAGE.to_owned(),
    }
}

/// The level that deleting a thread or a message needs, judged in its transaction.
pub(crate) fn level_to_delete(is_own: bool) -> AccessLevel {
    if is_own {
        AccessLevel::Comment
    } else {
        AccessLevel::Edit
    }
}

/// The 403 for changing what another person wrote.
pub(crate) fn not_the_author() -> AppError {
    AppError::Forbidden {
        message: NOT_THE_AUTHOR_MESSAGE,
    }
}

/// The level that a first look needs, which stores a mark, judged in its transaction.
fn view_check(user: &User) -> LevelCheck<'_> {
    LevelCheck::new(&user.id, AccessLevel::View)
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
pub(crate) fn is_uuid_v7(text: &str) -> bool {
    Uuid::try_parse(text)
        .is_ok_and(|uuid| uuid.get_version_num() == 7 && uuid.hyphenated().to_string() == text)
}
