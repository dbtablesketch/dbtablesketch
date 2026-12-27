//! The live connections of this server: how many each person has, and telling all of them that the
//! server stops.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use tokio::sync::watch;

/// The most connections of one person to one diagram: tabs, windows and devices together.
pub const MOST_CONNECTIONS_TO_A_DIAGRAM: usize = 50;

/// The most connections of one person in all.
pub const MOST_CONNECTIONS_OF_A_PERSON: usize = 200;

/// How many connections each person has to each diagram, by user id and diagram id.
type ConnectionCounts = HashMap<String, HashMap<String, usize>>;

/// The connections that are open now.
#[derive(Default)]
pub struct OpenConnections {
    counts: Mutex<ConnectionCounts>,
    /// Whether the server stops. Every connection holds a receiver until it has ended.
    stopping: watch::Sender<bool>,
}

/// A connection's place among them, given back when it is dropped.
pub(super) struct ConnectionPlace {
    connections: Arc<OpenConnections>,
    user_id: String,
    diagram_id: String,
    stopping: watch::Receiver<bool>,
}

impl OpenConnections {
    /// A place for one more connection; `None` when the person has as many as one may have.
    pub(super) fn take_place(
        self: &Arc<Self>,
        user_id: &str,
        diagram_id: &str,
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
        Some(ConnectionPlace {
            connections: self.clone(),
            user_id: user_id.to_owned(),
            diagram_id: diagram_id.to_owned(),
            stopping: self.stopping.subscribe(),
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

    fn counts(&self) -> MutexGuard<'_, ConnectionCounts> {
        self.counts.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl ConnectionPlace {
    /// Completes when the server stops.
    pub(super) async fn server_stops(&mut self) {
        // Fails only without a sender, which `connections` holds.
        let _ = self.stopping.wait_for(|stopping| *stopping).await;
    }
}

impl Drop for ConnectionPlace {
    fn drop(&mut self) {
        self.connections.give_back(&self.user_id, &self.diagram_id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_person_has_so_many_places_at_a_diagram_and_in_all() {
        let connections = Arc::new(OpenConnections::default());
        let mut places = Vec::new();
        for diagram in ["first", "second", "third", "fourth"] {
            for _ in 0..MOST_CONNECTIONS_TO_A_DIAGRAM {
                places.push(connections.take_place("ada", diagram).expect("a place"));
            }
            assert!(connections.take_place("ada", diagram).is_none());
        }
        assert_eq!(places.len(), MOST_CONNECTIONS_OF_A_PERSON);
        assert!(connections.take_place("ada", "fifth").is_none());
        let of_somebody_else = connections.take_place("grace", "first");
        assert!(of_somebody_else.is_some());

        places.pop();
        assert!(connections.take_place("ada", "fifth").is_some());
        drop(places);
        drop(of_somebody_else);
        assert!(connections.counts().is_empty());
    }

    #[tokio::test]
    async fn all_have_ended_once_the_last_place_is_given_back() {
        let connections = Arc::new(OpenConnections::default());
        let mut place = connections.take_place("ada", "library").expect("a place");
        let waiting = tokio::spawn({
            let connections = connections.clone();
            async move {
                connections.stopped().await;
                connections.all_ended().await;
            }
        });
        connections.stop();
        place.server_stops().await;
        assert!(!waiting.is_finished());
        drop(place);
        waiting.await.expect("all have ended");
        // One that comes later is told at once.
        let mut late = connections.take_place("ada", "library").expect("a place");
        late.server_stops().await;
    }
}
