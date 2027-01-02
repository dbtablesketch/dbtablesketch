//! Who is told of the discussions of an open diagram, and in which order (RT-03).
//!
//! It is beside the order of the batches: no batch waits for a write of a discussion, and no such write
//! for a batch. Each write and its telling hold a lock of their own, so the counts arrive in order, and
//! whoever finds a gap has missed something and reads again.

use std::pin::Pin;
use std::sync::{Mutex, MutexGuard, PoisonError};

use time::OffsetDateTime;
use tokio::sync::mpsc::UnboundedSender;

use super::live_diagram::{LOOK_INTERVAL, LiveEvent, LiveStorage};
use super::messages::{ServerMessage, ToldText};
use crate::error::AppError;
use crate::features::discussions::told_event::DiscussionNews;

/// A write in the discussions, which answers what is new when it stored something. It is boxed, so what
/// runs it is compiled once and not for each kind of write (SV-02.9).
pub(super) type DiscussionWrite =
    Pin<Box<dyn Future<Output = Result<Option<DiscussionNews>, AppError>> + Send>>;

/// The listeners of one open diagram.
#[derive(Default)]
pub(super) struct DiscussionListeners {
    /// Held from before a write until everybody was told of it.
    order: tokio::sync::Mutex<()>,
    /// Never held while anybody waits for anything.
    list: Mutex<ListenerList>,
}

#[derive(Default)]
struct ListenerList {
    listeners: Vec<DiscussionListener>,
    /// The count up to which everybody was told or has read; `None` before the first one has read it.
    told_count: Option<i64>,
    /// When the count was last compared with the database's.
    looked_at: Option<OffsetDateTime>,
}

/// One connection.
struct DiscussionListener {
    user_id: String,
    sender: UnboundedSender<LiveEvent>,
}

impl ListenerList {
    fn has_listeners(&mut self) -> bool {
        self.listeners
            .retain(|listener| !listener.sender.is_closed());
        !self.listeners.is_empty()
    }

    /// Tells those whom it is for.
    fn tell(&mut self, text: &ToldText, is_for: impl Fn(&DiscussionListener) -> bool) {
        self.listeners.retain(|listener| {
            !is_for(listener)
                || listener
                    .sender
                    .send(LiveEvent::BesideBatches(text.clone()))
                    .is_ok()
        });
    }

    fn raise_told_count(&mut self, discussion_count: i64) {
        self.told_count = self.told_count.max(Some(discussion_count));
    }
}

impl DiscussionListeners {
    /// Tells this connection of everything from now on. It has to read the count after this and give it
    /// to [`DiscussionListeners::note_read_count`], so nothing falls between the two.
    pub(super) fn add(&self, user_id: &str, sender: UnboundedSender<LiveEvent>) {
        let mut list = self.list();
        if !list.has_listeners() {
            // Nobody is left who was told of that one.
            list.told_count = None;
        }
        list.listeners.push(DiscussionListener {
            user_id: user_id.to_owned(),
            sender,
        });
    }

    /// Takes in the count that a new connection has read. When the others know a lower one, it stays, so
    /// that the next look tells them.
    pub(super) fn note_read_count(&self, discussion_count: i64, now: OffsetDateTime) {
        let mut list = self.list();
        if list.told_count.is_none() {
            list.told_count = Some(discussion_count);
            list.looked_at = Some(now);
        }
    }

    /// Tells nobody any more: everybody has to join again.
    pub(super) fn clear(&self) {
        *self.list() = ListenerList::default();
    }

    /// Runs a write behind the ones before it, and tells what it answers before the next one runs. Must
    /// run to its end even when its sender is gone, so that a stored write is always told.
    pub(super) async fn write(&self, write: DiscussionWrite) -> Result<(), AppError> {
        let _order = self.order.lock().await;
        if let Some(news) = write.await? {
            self.tell(&news);
        }
        Ok(())
    }

    /// Tells what is stored. One that cannot be written as a message is found by the next look.
    pub(super) fn tell(&self, news: &DiscussionNews) {
        let message = match news {
            DiscussionNews::Event(event) => ServerMessage::Discussion(event),
            DiscussionNews::Read(mark) => ServerMessage::DiscussionRead {
                thread_id: mark
                    .thread_mark
                    .as_ref()
                    .map(|(thread_id, _)| thread_id.as_str()),
                last_read_number: mark.thread_mark.as_ref().map(|(_, number)| *number),
            },
        };
        let text = match message.text() {
            Ok(text) => ToldText::new(text),
            Err(error) => {
                tracing::error!(%error, "a message about a discussion cannot be written");
                return;
            }
        };
        let mut list = self.list();
        match news {
            DiscussionNews::Event(event) => {
                list.raise_told_count(event.discussion_count);
                list.tell(&text, |_| true);
            }
            DiscussionNews::Read(mark) => {
                list.tell(&text, |listener| listener.user_id == mark.user_id);
            }
        }
    }

    /// Tells every connection of something that is no discussion, and so has no count.
    pub(super) fn tell_everybody(&self, text: &ToldText) {
        self.list().tell(text, |_| true);
    }

    /// Finds what another server on the same database stored, when that is due, and tells the new count
    /// alone: this server does not know what happened. While a write runs it is due again later.
    pub(super) async fn look(
        &self,
        diagram_id: &str,
        storage: &LiveStorage,
    ) -> Result<(), AppError> {
        let Ok(_order) = self.order.try_lock() else {
            return Ok(());
        };
        if !self.begin_look(storage.clock.now()) {
            return Ok(());
        }
        let discussion_count = storage
            .discussions
            .find_discussion_count(diagram_id)
            .await?;
        let text = ServerMessage::DiscussionCount { discussion_count }.text()?;
        let mut list = self.list();
        if list.told_count.is_some_and(|told| told < discussion_count) {
            list.raise_told_count(discussion_count);
            list.tell(&ToldText::new(text), |_| true);
        }
        Ok(())
    }

    /// Whether a look is due, which counts as done from then on, so that one that fails is not tried
    /// again with every beat.
    fn begin_look(&self, now: OffsetDateTime) -> bool {
        let mut list = self.list();
        let is_due = list.has_listeners()
            && list
                .looked_at
                .is_none_or(|looked_at| now - looked_at >= LOOK_INTERVAL);
        if is_due {
            list.looked_at = Some(now);
        }
        is_due
    }

    fn list(&self) -> MutexGuard<'_, ListenerList> {
        self.list.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
