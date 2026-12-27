//! One live connection: a person's editor and one diagram (RT-04). It reads the editor's messages one
//! after the other, passes on what happens to the diagram and ends when the person may no longer see
//! it.
//!
//! What goes out waits in a queue that is written beside the reading, so an editor that reads slowly
//! is still heard, holds up nobody else, and is closed when too much waits for it or it no longer
//! answers. What is due and when is decided on the clock with each round of the upkeep, so tests move
//! the clock and never wait.

use std::pin::pin;
use std::sync::Arc;
use std::time::Duration;

use axum::body::Bytes;
use axum::extract::FromRef;
use axum::extract::ws::{CloseFrame, Message, Utf8Bytes, WebSocket};
use futures_util::stream::{SplitSink, SplitStream};
use futures_util::{SinkExt, StreamExt};
use time::OffsetDateTime;
use tokio::sync::mpsc::UnboundedReceiver;
use tokio::sync::oneshot;

use super::live_diagram::{BatchAnswer, JoinAnswer, LiveEvent};
use super::messages::{BatchMessage, EditorMessage, JoinMessage, ServerMessage, UnreadableMessage};
use super::open_connections::ConnectionPlace;
use super::outgoing_queue::{
    OutgoingMessage, OutgoingQueue, QueueFailure, WaitingMessages, outgoing_queue,
};
use super::sent_batch::SentBatch;
use super::service::LiveService;
use crate::error::AppError;
use crate::features::access::level::AccessLevel;
use crate::features::access::service::AccessService;
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::auth::current_user::CurrentUser;
use crate::features::auth::session_service::SessionService;
use crate::state::AppState;

/// How often the server asks whether the editor is still there.
pub const PING_INTERVAL: Duration = Duration::from_secs(20);

/// After how many pings without an answer the connection is dropped.
pub const UNANSWERED_PINGS: u32 = 2;

/// How often a connection asks whether its person is still signed in and may still see the diagram
/// (decision D4 of the live-server plan).
pub const ACCESS_CHECK_INTERVAL: Duration = Duration::from_secs(30);

/// How long the editor has to answer when the server closes the connection. One that is too slow
/// gets the code only behind the megabytes that the network holds for it already.
const CLOSE_PERIOD: Duration = Duration::from_secs(30);

/// From this length on a message is read away from the threads that answer requests.
const LONG_MESSAGE_BYTES: usize = 64 * 1024;

/// The longest `presence` message, far above what a cursor and a selection take.
pub const MOST_PRESENCE_BYTES: usize = 16 * 1024;

/// Why the server closes a connection.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum CloseReason {
    /// The server stops, and the editor comes back.
    ServerStops,
    /// A message that is none of the protocol's.
    UnreadableMessage,
    /// A message that is longer than one of its kind may be.
    MessageTooLarge,
    /// The server failed, and the editor comes back and sends again what was not confirmed.
    ServerFailure,
    /// The person is signed out.
    SignedOut,
    /// The diagram is gone or the person has no level on it, which nobody is told apart.
    DiagramMissing,
    /// Too much waits for the editor, which gets it when it comes back.
    TooSlow,
}

impl CloseReason {
    /// The code on the wire.
    fn code(self) -> u16 {
        match self {
            Self::ServerStops => 1001,
            Self::UnreadableMessage => 1008,
            Self::MessageTooLarge => 1009,
            Self::ServerFailure => 1011,
            Self::SignedOut => 4401,
            Self::DiagramMissing => 4404,
            Self::TooSlow => 4408,
        }
    }
}

/// How a connection ends.
#[derive(Debug)]
enum ConnectionEnd {
    /// The editor went, or no longer answers.
    Gone,
    /// The server closes it.
    Closed(CloseReason),
}

impl From<UnreadableMessage> for ConnectionEnd {
    fn from(_: UnreadableMessage) -> Self {
        tracing::info!("a live connection sent a message that cannot be read");
        Self::Closed(CloseReason::UnreadableMessage)
    }
}

impl From<AppError> for ConnectionEnd {
    fn from(error: AppError) -> Self {
        if matches!(error, AppError::NotFound { .. }) {
            return Self::Closed(CloseReason::DiagramMissing);
        }
        tracing::error!(%error, "a live connection failed");
        Self::Closed(CloseReason::ServerFailure)
    }
}

impl From<QueueFailure> for ConnectionEnd {
    fn from(failure: QueueFailure) -> Self {
        match failure {
            QueueFailure::WriterGone => Self::Gone,
            QueueFailure::TooSlow => {
                tracing::info!("a live connection receives too slowly");
                Self::Closed(CloseReason::TooSlow)
            }
        }
    }
}

/// The end of a connection whose next message cannot be received.
fn end_of_failed_receive(error: axum::Error) -> ConnectionEnd {
    let error = error.into_inner();
    match error.downcast_ref::<tungstenite::Error>() {
        Some(tungstenite::Error::Capacity(_)) => {
            ConnectionEnd::Closed(CloseReason::MessageTooLarge)
        }
        _ => ConnectionEnd::Gone,
    }
}

/// A person's connection to a diagram.
pub(super) struct LiveConnection {
    live: LiveService,
    access: AccessService,
    sessions: SessionService,
    clock: Arc<dyn Clock>,
    current_user: CurrentUser,
    diagram_id: String,
    connection_id: String,
    /// The version of this server, which the app in the browser has to have too.
    app_version: String,
    /// The level the editor was told last, or had when it connected.
    level: AccessLevel,
    /// Held until the connection has ended.
    place: ConnectionPlace,
}

impl LiveConnection {
    pub(super) fn new(
        state: &AppState,
        current_user: CurrentUser,
        diagram_id: String,
        level: AccessLevel,
        place: ConnectionPlace,
    ) -> Self {
        Self {
            live: LiveService::from_ref(state),
            access: AccessService::from_ref(state),
            sessions: SessionService::from_ref(state),
            clock: state.clock.clone(),
            current_user,
            diagram_id,
            connection_id: uuid_v7_at(state.clock.now()),
            app_version: state.running_build.version_text(),
            level,
            place,
        }
    }

    /// Serves the connection until it ends.
    pub(super) async fn run(self, socket: WebSocket) {
        let (sink, mut stream) = socket.split();
        let (outgoing, waiting) = outgoing_queue();
        let (closing, close_code) = oneshot::channel();
        let mut writing = pin!(write_messages(sink, waiting, close_code));
        let mut conversation = Conversation::new(self, outgoing);
        let end = tokio::select! {
            () = &mut writing => return,
            end = conversation.follow(&mut stream) => end,
        };
        let ConnectionEnd::Closed(reason) = end else {
            return;
        };
        // Both fail only when the writer is gone, and then there is nobody to tell.
        if reason == CloseReason::ServerStops {
            // After what waits, the answer to the editor's last batch among it.
            let _ = conversation.queue(OutgoingMessage::Close(reason.code()));
        } else {
            let _ = closing.send(reason.code());
        }
        // What the editor still sends is read, or the network could drop the close code.
        let reading = async { while let Some(Ok(_)) = stream.next().await {} };
        let _ = tokio::time::timeout(CLOSE_PERIOD, async { tokio::join!(writing, reading) }).await;
    }
}

/// Writes what waits, in order. A code from `close_code` goes before all that still waits: the editor
/// gets that again when it comes back.
async fn write_messages(
    mut sink: SplitSink<WebSocket, Message>,
    mut waiting: WaitingMessages,
    mut close_code: oneshot::Receiver<u16>,
) {
    loop {
        let message = tokio::select! {
            biased;
            code = &mut close_code => {
                if let Ok(code) = code {
                    let _ = sink.send(close_message(code)).await;
                }
                return;
            }
            message = waiting.next() => message,
        };
        let message = match message {
            Some(OutgoingMessage::Text(text)) => Message::Text(text),
            Some(OutgoingMessage::Missing(batch)) => {
                match ServerMessage::Batch(batch.as_ref().into()).text() {
                    Ok(text) => Message::Text(text),
                    Err(_) => return,
                }
            }
            Some(OutgoingMessage::Ping) => Message::Ping(Bytes::new()),
            Some(OutgoingMessage::Close(code)) => {
                let _ = sink.send(close_message(code)).await;
                return;
            }
            None => return,
        };
        if sink.send(message).await.is_err() {
            return;
        }
    }
}

fn close_message(code: u16) -> Message {
    Message::Close(Some(CloseFrame {
        code,
        reason: Utf8Bytes::default(),
    }))
}

/// The next event of a joined diagram; never comes while the editor has not joined.
async fn next_event(events: &mut Option<UnboundedReceiver<LiveEvent>>) -> Option<LiveEvent> {
    match events {
        Some(events) => events.recv().await,
        None => std::future::pending().await,
    }
}

/// What the server says to one editor and hears from it.
struct Conversation {
    connection: LiveConnection,
    outgoing: OutgoingQueue,
    /// What happens to the diagram, while the editor has joined.
    events: Option<UnboundedReceiver<LiveEvent>>,
    last_ping_at: OffsetDateTime,
    /// The pings since the editor answered last.
    unanswered_pings: u32,
    access_checked_at: OffsetDateTime,
}

impl Conversation {
    fn new(connection: LiveConnection, outgoing: OutgoingQueue) -> Self {
        let now = connection.clock.now();
        Self {
            connection,
            outgoing,
            events: None,
            last_ping_at: now,
            unanswered_pings: 0,
            access_checked_at: now,
        }
    }

    /// Hears the editor and passes on what happens until the connection ends. What it does for one
    /// message it does to the end, also when the server stops meanwhile.
    async fn follow(&mut self, stream: &mut SplitStream<WebSocket>) -> ConnectionEnd {
        let mut rounds = self.connection.live.rounds();
        loop {
            let done = tokio::select! {
                biased;
                () = self.connection.place.server_stops() => {
                    Err(ConnectionEnd::Closed(CloseReason::ServerStops))
                }
                round = rounds.changed() => match round {
                    Ok(()) => self.do_what_is_due().await,
                    Err(_) => Err(ConnectionEnd::Gone),
                },
                event = next_event(&mut self.events) => self.pass_on(event),
                message = stream.next() => match message {
                    Some(Ok(message)) => self.hear(message).await,
                    Some(Err(error)) => Err(end_of_failed_receive(error)),
                    None => Err(ConnectionEnd::Gone),
                },
            };
            if let Err(end) = done {
                return end;
            }
        }
    }

    async fn hear(&mut self, message: Message) -> Result<(), ConnectionEnd> {
        match message {
            Message::Text(text) => {
                let length = text.len();
                match read_message(text).await? {
                    EditorMessage::Join(join) => self.join(join).await,
                    EditorMessage::Batch(batch) => self.take_batch(batch).await,
                    EditorMessage::Presence(_) if length > MOST_PRESENCE_BYTES => {
                        Err(ConnectionEnd::Closed(CloseReason::MessageTooLarge))
                    }
                    EditorMessage::Presence(_) => Ok(()),
                }
            }
            Message::Binary(_) => Err(UnreadableMessage.into()),
            Message::Pong(_) => {
                self.unanswered_pings = 0;
                Ok(())
            }
            // The socket answers both by itself, and ends after a close.
            Message::Ping(_) | Message::Close(_) => Ok(()),
        }
    }

    /// Joins, or joins again: what the editor misses, then everything after it.
    async fn join(&mut self, message: JoinMessage) -> Result<(), ConnectionEnd> {
        self.events = None;
        let app_version = &self.connection.app_version;
        if message.app_version != *app_version {
            // Every copy of a diagram has to write the same first text for the same code.
            return self.send(&ServerMessage::ReloadNeeded {
                app_version: Some(app_version),
            });
        }
        if self.outgoing.has_missing_batches() {
            // Nobody joins again before they have read what they got for the last time.
            return Err(QueueFailure::TooSlow.into());
        }
        let connection = &self.connection;
        let user_id = &connection.current_user.user.id;
        let answer = connection
            .live
            .join(user_id, &connection.diagram_id, message.revision)
            .await?;
        let seat = match answer {
            JoinAnswer::Joined(seat) => seat,
            JoinAnswer::ReloadNeeded => return self.send(&ServerMessage::RELOAD_NEEDED),
        };
        self.connection.level = seat.access;
        self.send(&ServerMessage::Joined {
            revision: seat.revision,
            access: seat.access,
            connection_id: &self.connection.connection_id,
            people: [],
        })?;
        for batch in seat.missing_batches {
            self.queue(OutgoingMessage::Missing(batch))?;
        }
        self.events = Some(seat.events);
        Ok(())
    }

    async fn take_batch(&mut self, message: BatchMessage) -> Result<(), ConnectionEnd> {
        if self.events.is_none() {
            // It was on its way when the editor was told to load the diagram again. Taken now, its
            // sender would never hear of it.
            return self.send(&ServerMessage::RELOAD_NEEDED);
        }
        let connection = &self.connection;
        let user_id = &connection.current_user.user.id;
        let diagram_id = &connection.diagram_id;
        let sent = SentBatch {
            batch_id: message.batch_id,
            connection_id: Some(connection.connection_id.clone()),
            base_revision: message.base_revision,
            change: message.change,
        };
        let answer = connection.live.accept(user_id, diagram_id, sent).await?;
        // What came before the answer goes first: the change that is the reason for a refusal, and
        // the batches before one that was stored already.
        self.pass_on_waiting_events()?;
        if self.events.is_none() {
            // Told to load the diagram again meanwhile, after which nothing follows.
            return Ok(());
        }
        match answer {
            // Among the events, as for everybody.
            BatchAnswer::Confirmed(_) => Ok(()),
            BatchAnswer::AlreadyConfirmed(batch) => {
                self.send(&ServerMessage::Batch(batch.as_ref().into()))
            }
            BatchAnswer::Refused(refused) => self.send(&ServerMessage::Refused(&refused)),
            BatchAnswer::ReloadNeeded => self.pass_on(Some(LiveEvent::ReloadNeeded)),
        }
    }

    fn pass_on_waiting_events(&mut self) -> Result<(), ConnectionEnd> {
        while let Some(event) = self
            .events
            .as_mut()
            .and_then(|events| events.try_recv().ok())
        {
            self.pass_on(Some(event))?;
        }
        Ok(())
    }

    /// Passes an event on. After a needed reload, or when no more can come, the editor has to join
    /// again.
    fn pass_on(&mut self, event: Option<LiveEvent>) -> Result<(), ConnectionEnd> {
        match event {
            Some(LiveEvent::Batch(told)) => self.queue(OutgoingMessage::Text(told.text()?)),
            Some(LiveEvent::ReloadNeeded) | None => {
                self.events = None;
                self.send(&ServerMessage::RELOAD_NEEDED)
            }
        }
    }

    async fn do_what_is_due(&mut self) -> Result<(), ConnectionEnd> {
        let now = self.connection.clock.now();
        if now - self.last_ping_at >= PING_INTERVAL {
            if self.unanswered_pings >= UNANSWERED_PINGS {
                return Err(ConnectionEnd::Gone);
            }
            self.last_ping_at = now;
            self.unanswered_pings += 1;
            self.queue(OutgoingMessage::Ping)?;
        }
        if now - self.access_checked_at >= ACCESS_CHECK_INTERVAL {
            self.access_checked_at = now;
            self.check_access().await?;
        }
        Ok(())
    }

    /// Asks again for the session and the level. When the database does not answer, the connection
    /// stays until the next time: no change can be made or told meanwhile either.
    async fn check_access(&mut self) -> Result<(), ConnectionEnd> {
        let connection = &self.connection;
        let current_user = &connection.current_user;
        let is_signed_in = connection
            .sessions
            .is_working(&current_user.session_token_hash)
            .await;
        if let Ok(false) = is_signed_in {
            return Err(ConnectionEnd::Closed(CloseReason::SignedOut));
        }
        let level = connection
            .access
            .require_level(
                &current_user.user,
                &connection.diagram_id,
                AccessLevel::View,
            )
            .await;
        let level = match (is_signed_in, level) {
            (_, Err(error @ AppError::NotFound { .. })) => return Err(error.into()),
            (Ok(_), Ok(level)) => level,
            (Err(error), _) | (_, Err(error)) => {
                tracing::warn!(%error, "a live connection could not ask for its access");
                return Ok(());
            }
        };
        if level != self.connection.level {
            self.connection.level = level;
            self.send(&ServerMessage::Access { access: level })?;
        }
        Ok(())
    }

    fn send(&self, message: &ServerMessage<'_>) -> Result<(), ConnectionEnd> {
        self.queue(OutgoingMessage::Text(message.text()?))
    }

    /// Fails when too much waits already, or the writer ended and the connection with it.
    fn queue(&self, message: OutgoingMessage) -> Result<(), ConnectionEnd> {
        Ok(self.outgoing.push(message)?)
    }
}

/// Reads a message, a long one on the threads for blocking work.
async fn read_message(text: Utf8Bytes) -> Result<EditorMessage, ConnectionEnd> {
    if text.len() < LONG_MESSAGE_BYTES {
        return Ok(EditorMessage::read(&text)?);
    }
    let message = tokio::task::spawn_blocking(move || EditorMessage::read(&text))
        .await
        .map_err(AppError::internal)?;
    Ok(message?)
}
