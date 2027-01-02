//! The live connections of this server: how many each person has, and telling them that the server
//! stops or that their access can have changed.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use tokio::sync::watch;

use crate::features::access::access_changes::{AccessChange, AccessChanges};

/// The most connections of one person to one diagram: tabs, windows and devices together.
pub const MOST_CONNECTIONS_TO_A_DIAGRAM: usize = 50;

/// The most connections of one person in all.
pub const MOST_CONNECTIONS_OF_A_PERSON: usize = 200;

/// How many connections each person has to each diagram, by user id and diagram id.
type ConnectionCounts = HashMap<String, HashMap<String, usize>>;

/// What a connection was told of access so far.
#[derive(Clone, Copy, Default)]
struct AccessNews {
    /// Another value for every change that can be about the connection.
    change_count: u64,
    /// How many of them were about who can look at the diagram.
    visibility_change_count: u64,
}

/// Whom an open connection is of, and how it is told.
struct ConnectedPerson {
    user_id: String,
    diagram_id: String,
    session_token_hash: String,
    access_news: watch::Sender<AccessNews>,
}

impl ConnectedPerson {
    /// Whether the change can be about this connection.
    fn is_meant_by(&self, change: &AccessChange) -> bool {
        match change {
            AccessChange::OfPerson(user_id) => self.user_id == *user_id,
            AccessChange::OfSession(token_hash) => self.session_token_hash == *token_hash,
            AccessChange::OfDiagram(diagram_id) | AccessChange::OfVisibility(diagram_id) => {
                self.diagram_id == *diagram_id
            }
            AccessChange::OfEverybody => true,
        }
    }
}

/// What a connection hears from the rest of the server.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum ConnectionNotice {
    /// The server stops.
    ServerStops,
    /// The person's session or level can be another one.
    AccessChanged {
        /// Who can look at the diagram without a level changed too.
        is_visibility_new: bool,
    },
}

/// The connections that are open now.
#[derive(Default)]
pub struct OpenConnections {
    counts: Mutex<ConnectionCounts>,
    /// Each open connection by its number.
    people: Mutex<HashMap<u64, ConnectedPerson>>,
    /// The number of the next connection.
    next_number: AtomicU64,
    /// Whether the server stops. Every connection holds a receiver until it has ended.
    stopping: watch::Sender<bool>,
}

/// A connection's place among them, given back when it is dropped.
pub(super) struct ConnectionPlace {
    connections: Arc<OpenConnections>,
    number: u64,
    user_id: String,
    diagram_id: String,
    stopping: watch::Receiver<bool>,
    access_news: watch::Receiver<AccessNews>,
    /// How many changes of who can look at the diagram the connection has heard of.
    known_visibility_changes: u64,
}

impl OpenConnections {
    /// A place for one more connection; `None` when the person has as many as one may have.
    pub(super) fn take_place(
        self: &Arc<Self>,
        user_id: &str,
        diagram_id: &str,
        session_token_hash: &str,
    ) -> Option<ConnectionPlace> {
        let mut counts = self.counts();
        let of_person = counts.entry(user_id.to_owned()).or_default();
        let to_diagram = of_person.get(diagram_id).copied().unwrap_or(0);
        if to_diagram >= MOST_CONNECTIONS_TO_A_DIAGRAM
            || of_person.values().sum::<usize>() >= MOST_CONNECTIONS_OF_A_PERSON
        {
            return None;
        }
        of_person.insert(diagram_id.to_owned(), to_diagram + 1);
        let (news_sender, access_news) = watch::channel(AccessNews::default());
        let number = self.next_number.fetch_add(1, Ordering::Relaxed);
        let person = ConnectedPerson {
            user_id: user_id.to_owned(),
            diagram_id: diagram_id.to_owned(),
            session_token_hash: session_token_hash.to_owned(),
            access_news: news_sender,
        };
        self.people().insert(number, person);
        Some(ConnectionPlace {
            connections: self.clone(),
            number,
            user_id: user_id.to_owned(),
            diagram_id: diagram_id.to_owned(),
            stopping: self.stopping.subscribe(),
            access_news,
            known_visibility_changes: 0,
        })
    }

    /// Tells every connection to end, and each that still opens.
    pub(super) fn stop(&self) {
        self.stopping.send_replace(true);
    }

    /// Completes when the server stops.
    pub(super) async fn stopped(&self) {
        // Fails only without a sender, which is here.
        let _ = self
            .stopping
            .subscribe()
            .wait_for(|stopping| *stopping)
            .await;
    }

    /// Completes when no connection is open.
    pub(super) async fn all_ended(&self) {
        self.stopping.closed().await;
    }

    fn give_back(&self, user_id: &str, diagram_id: &str) {
        let mut counts = self.counts();
        let Some(of_person) = counts.get_mut(user_id) else {
            return;
        };
        if let Some(count) = of_person.get_mut(diagram_id) {
            *count -= 1;
            if *count == 0 {
                of_person.remove(diagram_id);
            }
        }
        if of_person.is_empty() {
            counts.remove(user_id);
        }
    }

    fn people(&self) -> MutexGuard<'_, HashMap<u64, ConnectedPerson>> {
        self.people.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn counts(&self) -> MutexGuard<'_, ConnectionCounts> {
        self.counts.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl AccessChanges for OpenConnections {
    fn tell(&self, change: AccessChange) {
        let is_visibility = matches!(change, AccessChange::OfVisibility(_));
        for person in self.people().values() {
            if person.is_meant_by(&change) {
                person.access_news.send_modify(|news| {
                    news.change_count += 1;
                    news.visibility_change_count += u64::from(is_visibility);
                });
            }
        }
    }
}

impl ConnectionPlace {
    /// Completes when the connection is told something. Several changes of access that came since the
    /// last time are one notice. Nothing is lost when the wait is given up.
    pub(super) async fn next_notice(&mut self) -> ConnectionNotice {
        // Both fail only without a sender, and `connections` holds them.
        tokio::select! {
            biased;
            _ = self.stopping.wait_for(|stopping| *stopping) => ConnectionNotice::ServerStops,
            _ = self.access_news.changed() => {
                let news = *self.access_news.borrow();
                let known = std::mem::replace(
                    &mut self.known_visibility_changes,
                    news.visibility_change_count,
                );
                ConnectionNotice::AccessChanged {
                    is_visibility_new: news.visibility_change_count != known,
                }
            }
        }
    }
}

impl ConnectionPlace {
    /// Whether a change of access came that [`ConnectionPlace::next_notice`] has not answered yet.
    pub(super) fn has_waiting_access_change(&self) -> bool {
        self.access_news.has_changed().unwrap_or(false)
    }
}

impl Drop for ConnectionPlace {
    fn drop(&mut self) {
        self.connections.people().remove(&self.number);
        self.connections.give_back(&self.user_id, &self.diagram_id);
    }
}

#[cfg(test)]
mod tests {
    use futures_util::FutureExt;

    use super::*;

    #[test]
    fn a_person_has_so_many_places_at_a_diagram_and_in_all() {
        let connections = Arc::new(OpenConnections::default());
        let mut places = Vec::new();
        for diagram in ["first", "second", "third", "fourth"] {
            for _ in 0..MOST_CONNECTIONS_TO_A_DIAGRAM {
                places.push(
                    connections
                        .take_place("ada", diagram, "session")
                        .expect("a place"),
                );
            }
            assert!(connections.take_place("ada", diagram, "session").is_none());
        }
        assert_eq!(places.len(), MOST_CONNECTIONS_OF_A_PERSON);
        assert!(connections.take_place("ada", "fifth", "session").is_none());
        let of_somebody_else = connections.take_place("grace", "first", "session");
        assert!(of_somebody_else.is_some());

        places.pop();
        assert!(connections.take_place("ada", "fifth", "session").is_some());
        drop(places);
        drop(of_somebody_else);
        assert!(connections.counts().is_empty());
    }

    #[tokio::test]
    async fn all_have_ended_once_the_last_place_is_given_back() {
        let connections = Arc::new(OpenConnections::default());
        let mut place = connections
            .take_place("ada", "library", "session")
            .expect("a place");
        let waiting = tokio::spawn({
            let connections = connections.clone();
            async move {
                connections.stopped().await;
                connections.all_ended().await;
            }
        });
        connections.stop();
        assert_eq!(place.next_notice().await, ConnectionNotice::ServerStops);
        assert!(!waiting.is_finished());
        drop(place);
        waiting.await.expect("all have ended");
        // One that comes later is told at once.
        let mut late = connections
            .take_place("ada", "library", "session")
            .expect("a place");
        assert_eq!(late.next_notice().await, ConnectionNotice::ServerStops);
    }

    /// What the place was told since the last time; `None` when it was nothing.
    fn told(place: &mut ConnectionPlace) -> Option<ConnectionNotice> {
        place.next_notice().now_or_never()
    }

    // AC: RT-04.3
    #[test]
    fn rt_04_3_a_change_is_told_to_those_whom_it_can_be_about() {
        let connections = Arc::new(OpenConnections::default());
        let take_place = |user_id: &str, diagram_id: &str, session: &str| {
            connections
                .take_place(user_id, diagram_id, session)
                .expect("a place")
        };
        let mut places = [
            take_place("ada", "library", "ada at work"),
            take_place("ada", "shop", "ada at home"),
            take_place("grace", "library", "grace at work"),
        ];
        let access = Some(ConnectionNotice::AccessChanged {
            is_visibility_new: false,
        });
        let visibility = Some(ConnectionNotice::AccessChanged {
            is_visibility_new: true,
        });
        let library = || "library".to_owned();
        for (change, expected) in [
            (
                AccessChange::OfPerson("ada".to_owned()),
                [access, access, None],
            ),
            (
                AccessChange::OfSession("ada at home".to_owned()),
                [None, access, None],
            ),
            (AccessChange::OfDiagram(library()), [access, None, access]),
            (
                AccessChange::OfVisibility(library()),
                [visibility, None, visibility],
            ),
            (AccessChange::OfPerson("mary".to_owned()), [None; 3]),
            (AccessChange::OfEverybody, [access; 3]),
        ] {
            connections.tell(change.clone());
            let heard = places.each_mut().map(told);
            assert_eq!(heard, expected, "{change:?}");
        }

        // What came together is one notice, and nothing of it is left out.
        connections.tell(AccessChange::OfVisibility(library()));
        connections.tell(AccessChange::OfPerson("ada".to_owned()));
        assert_eq!(told(&mut places[0]), visibility);
        assert_eq!(told(&mut places[0]), None);

        drop(places);
        assert!(connections.people().is_empty());
    }
}
