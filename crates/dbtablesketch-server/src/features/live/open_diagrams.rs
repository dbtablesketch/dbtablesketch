//! The diagrams that somebody uses now, each in memory once however many ask for it.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use tokio::sync::watch;

use super::code_readings::CodeReadingPlaces;
use super::live_diagram::LiveDiagram;
use super::open_connections::OpenConnections;
use crate::features::access::access_changes::AccessChanges;

/// The open diagrams of this server by their ids. The lock of the list is held only to look up, never
/// while a diagram is read or changed.
#[derive(Default)]
pub struct OpenDiagrams {
    diagrams: Mutex<HashMap<String, Arc<LiveDiagram>>>,
    /// Changes with each round of the upkeep, for the connections.
    rounds: watch::Sender<()>,
    /// The places for reading their DBML texts.
    pub(super) code_readings: Arc<CodeReadingPlaces>,
    /// The live connections, to these diagrams or not joined yet.
    pub(super) connections: Arc<OpenConnections>,
}

impl OpenDiagrams {
    /// The diagram with this id, which reads its document when it is first needed. Only for people
    /// with a level on it, so that no made-up id takes a place here.
    pub(super) fn diagram(&self, diagram_id: &str) -> Arc<LiveDiagram> {
        self.diagrams()
            .entry(diagram_id.to_owned())
            .or_insert_with(|| Arc::new(LiveDiagram::new(diagram_id)))
            .clone()
    }

    /// The diagram with this id when it is open.
    pub(super) fn find(&self, diagram_id: &str) -> Option<Arc<LiveDiagram>> {
        self.diagrams().get(diagram_id).cloned()
    }

    /// Every open diagram.
    pub(super) fn all(&self) -> Vec<Arc<LiveDiagram>> {
        self.diagrams().values().cloned().collect()
    }

    /// Forgets the diagrams that nobody uses and whose document is written. Whoever works with one
    /// holds it, and gets hold of it only under the lock of the list, so none is forgotten in use.
    pub(super) fn close_unused(&self) {
        self.diagrams()
            .retain(|_, diagram| Arc::strong_count(diagram) > 1 || diagram.is_needed());
    }

    /// Changes with each round of the upkeep. The connections look at the clock then and do what is
    /// due, so none has a timer of its own.
    pub(super) fn rounds(&self) -> watch::Receiver<()> {
        self.rounds.subscribe()
    }

    /// Tells the connections that a round of the upkeep begins.
    pub(super) fn begin_round(&self) {
        self.rounds.send_replace(());
    }

    /// Where changes of levels and ended sessions are told: the live connections.
    pub fn access_changes(&self) -> Arc<dyn AccessChanges> {
        self.connections.clone()
    }

    /// How many diagrams are open.
    pub fn count(&self) -> usize {
        self.diagrams().len()
    }

    fn diagrams(&self) -> MutexGuard<'_, HashMap<String, Arc<LiveDiagram>>> {
        self.diagrams.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
