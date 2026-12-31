//! Who has a diagram open and what they do there (RT-02): told to the others and stored nowhere.
//!
//! It has a small lock of its own, which nobody holds while they wait for anything, so a position
//! never waits for a batch and no batch for a position. For each connection it is only noted whose
//! entry is new to it. What they do is looked up when it is told, so a later position takes the place
//! of an earlier one, and nothing piles up for an editor that reads slowly.

use std::collections::HashSet;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use axum::extract::ws::Utf8Bytes;
use tokio::sync::Notify;

use super::messages::{PersonPosition, PresentPerson, ServerMessage};
use crate::features::access::level::AccessLevel;
use crate::features::access::repository::PersonOnDiagram;

/// The people of one open diagram.
#[derive(Debug, Default)]
pub(super) struct PresentPeople {
    list: Mutex<PeopleList>,
}

#[derive(Debug, Default)]
struct PeopleList {
    next_number: u64,
    /// In the order of joining.
    entries: Vec<PersonEntry>,
}

/// One connection: who is there, and what its editor has not been told of the others.
#[derive(Debug)]
struct PersonEntry {
    /// Its own for each time a connection joins.
    number: u64,
    person: Arc<PresentPerson>,
    /// The others its editor knows of.
    told: HashSet<u64>,
    /// The others who came or changed since.
    changed: HashSet<u64>,
    /// The connections it knew of that are gone since.
    left: Vec<String>,
    /// Rings when there is something to tell again.
    bell: Arc<Notify>,
}

impl PersonEntry {
    fn has_news(&self) -> bool {
        !self.changed.is_empty() || !self.left.is_empty()
    }

    fn note_change(&mut self, number: u64) {
        if self.changed.insert(number) {
            self.bell.notify_one();
        }
    }

    fn note_leaving(&mut self, number: u64, connection_id: &str) {
        self.changed.remove(&number);
        if self.told.remove(&number) {
            self.left.push(connection_id.to_owned());
            self.bell.notify_one();
        }
    }
}

impl PeopleList {
    fn find(&mut self, number: u64) -> Option<&mut PersonEntry> {
        self.entries.iter_mut().find(|entry| entry.number == number)
    }

    fn others(&mut self, number: u64) -> impl Iterator<Item = &mut PersonEntry> {
        self.entries
            .iter_mut()
            .filter(move |entry| entry.number != number)
    }
}

impl PresentPeople {
    /// Takes a place for the person, and answers it with everybody who is there now, the person last.
    /// Both in one step: whoever comes, changes or goes after it is news for the place.
    pub(super) fn join(
        self: &Arc<Self>,
        person: PresentPerson,
    ) -> (PresencePlace, Vec<Arc<PresentPerson>>) {
        let mut list = self.list();
        let number = list.next_number;
        list.next_number += 1;
        for other in &mut list.entries {
            other.note_change(number);
        }
        let told = list.entries.iter().map(|entry| entry.number).collect();
        let bell = Arc::new(Notify::new());
        list.entries.push(PersonEntry {
            number,
            person: Arc::new(person),
            told,
            changed: HashSet::new(),
            left: Vec::new(),
            bell: bell.clone(),
        });
        let everybody = list
            .entries
            .iter()
            .map(|entry| entry.person.clone())
            .collect();
        let news = PresenceNews {
            people: self.clone(),
            number,
            bell,
        };
        (PresencePlace { news }, everybody)
    }

    /// Changes the person's entry, which is news for the others unless it stays as it was.
    fn change(&self, number: u64, change: impl FnOnce(&mut PresentPerson)) {
        let mut list = self.list();
        let Some(entry) = list.find(number) else {
            return;
        };
        let before = entry.person.clone();
        change(Arc::make_mut(&mut entry.person));
        if entry.person == before {
            return;
        }
        for other in list.others(number) {
            other.note_change(number);
        }
    }

    fn leave(&self, number: u64) {
        let mut list = self.list();
        let Some(place) = list.entries.iter().position(|entry| entry.number == number) else {
            return;
        };
        let gone = list.entries.remove(place);
        for other in &mut list.entries {
            other.note_leaving(number, &gone.person.connection_id);
        }
    }

    fn list(&self) -> MutexGuard<'_, PeopleList> {
        self.list.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// A connection's place among those who are there. Dropping it is leaving.
#[derive(Debug)]
pub(super) struct PresencePlace {
    news: PresenceNews,
}

impl PresencePlace {
    /// What the others do, for whoever writes to the editor.
    pub(super) fn news(&self) -> PresenceNews {
        self.news.clone()
    }

    pub(super) fn set_position(&self, position: PersonPosition) {
        self.change(|person| person.position = position);
    }

    pub(super) fn set_access(&self, access: AccessLevel) {
        self.change(|person| person.access = access);
    }

    pub(super) fn set_person(&self, new_person: PersonOnDiagram) {
        self.change(|person| {
            person.name = new_person.name;
            person.is_guest = new_person.is_guest;
            person.avatar_id = new_person.avatar_id;
        });
    }

    fn change(&self, change: impl FnOnce(&mut PresentPerson)) {
        self.news.people.change(self.news.number, change);
    }
}

impl Drop for PresencePlace {
    fn drop(&mut self) {
        self.news.people.leave(self.news.number);
    }
}

/// What one editor has not been told of the others. Once its place is given back there is none.
#[derive(Clone, Debug)]
pub(super) struct PresenceNews {
    people: Arc<PresentPeople>,
    number: u64,
    bell: Arc<Notify>,
}

impl PresenceNews {
    /// Completes when there is something to tell. Nothing is lost when the wait is given up.
    pub(super) async fn wait(&self) {
        while !self.has_news() {
            self.bell.notified().await;
        }
    }

    fn has_news(&self) -> bool {
        self.people
            .list()
            .find(self.number)
            .is_some_and(|entry| entry.has_news())
    }

    /// The `presence` message with all that is new, as it is now; `None` when nothing is.
    pub(super) fn take_text(&self) -> Option<Utf8Bytes> {
        let (people, left) = self.take()?;
        let message = ServerMessage::Presence {
            people: people.iter().map(AsRef::as_ref).collect(),
            left: &left,
        };
        message.text().ok()
    }

    /// Those who came or changed, in the order of joining, and the connections that are gone.
    fn take(&self) -> Option<(Vec<Arc<PresentPerson>>, Vec<String>)> {
        let mut list = self.people.list();
        let own_entry = list.find(self.number)?;
        if !own_entry.has_news() {
            return None;
        }
        let changed = std::mem::take(&mut own_entry.changed);
        let left = std::mem::take(&mut own_entry.left);
        own_entry.told.extend(&changed);
        let people = list
            .entries
            .iter()
            .filter(|entry| changed.contains(&entry.number))
            .map(|entry| entry.person.clone())
            .collect();
        Some((people, left))
    }
}

#[cfg(test)]
mod tests {
    use futures_util::FutureExt;

    use super::super::messages::CanvasPoint;
    use super::*;

    fn person(name: &str) -> PresentPerson {
        PresentPerson {
            connection_id: format!("connection of {name}"),
            user_id: name.to_owned(),
            name: name.to_owned(),
            access: AccessLevel::Edit,
            is_guest: false,
            avatar_id: None,
            position: PersonPosition::default(),
        }
    }

    fn at(x: f64) -> PersonPosition {
        PersonPosition {
            cursor: Some(CanvasPoint { x, y: 0.0 }),
            ..PersonPosition::default()
        }
    }

    fn names(people: &[Arc<PresentPerson>]) -> Vec<&str> {
        people.iter().map(|person| person.name.as_str()).collect()
    }

    /// The names of those who are new to the place, and the connections that are gone.
    fn told(place: &PresencePlace) -> Option<(Vec<String>, Vec<String>)> {
        let (people, left) = place.news().take()?;
        let names = people.iter().map(|person| person.name.clone()).collect();
        Some((names, left))
    }

    fn news(names: &[&str], left: &[&str]) -> Option<(Vec<String>, Vec<String>)> {
        let owned = |texts: &[&str]| texts.iter().map(|text| (*text).to_owned()).collect();
        Some((owned(names), owned(left)))
    }

    #[test]
    fn nobody_is_left_out_and_nobody_told_twice() {
        let people = Arc::new(PresentPeople::default());
        let (ada, here) = people.join(person("Ada"));
        assert_eq!(names(&here), ["Ada"]);
        let (grace, here) = people.join(person("Grace"));
        assert_eq!(names(&here), ["Ada", "Grace"]);
        assert_eq!(told(&grace), None);
        // Who comes and moves in one beat is one entry, and nobody is told of themselves.
        grace.set_position(at(1.0));
        assert_eq!(told(&ada), news(&["Grace"], &[]));
        assert_eq!(told(&ada), None);
        assert_eq!(told(&grace), None);

        // Who came and went in one beat was never there.
        let (mary, _) = people.join(person("Mary"));
        drop(mary);
        assert_eq!(told(&ada), None);

        // Who moved and went is only gone, and who comes back meanwhile is gone and there.
        grace.set_position(at(2.0));
        drop(grace);
        let (_grace_again, _) = people.join(person("Grace"));
        assert_eq!(told(&ada), news(&["Grace"], &["connection of Grace"]));
    }

    // AC: RT-02.7
    #[test]
    fn rt_02_7_only_the_newest_position_waits_and_the_same_again_is_no_news() {
        let people = Arc::new(PresentPeople::default());
        let (ada, _) = people.join(person("Ada"));
        let (grace, _) = people.join(person("Grace"));
        for x in 0..1_000 {
            grace.set_position(at(f64::from(x)));
        }
        let (moved, _) = ada.news().take().expect("there is news");
        assert_eq!(moved.len(), 1);
        assert_eq!(moved[0].position, at(999.0));
        grace.set_position(at(999.0));
        assert_eq!(told(&ada), None);
    }

    #[test]
    fn the_wait_ends_with_news_and_a_place_given_back_has_none() {
        let people = Arc::new(PresentPeople::default());
        let (ada, _) = people.join(person("Ada"));
        let (grace, _) = people.join(person("Grace"));
        let news_for_ada = ada.news();
        assert!(news_for_ada.take().is_some());
        assert!(news_for_ada.wait().now_or_never().is_none());
        grace.set_access(AccessLevel::View);
        assert!(news_for_ada.wait().now_or_never().is_some());
        drop(ada);
        assert!(news_for_ada.wait().now_or_never().is_none());
        assert!(news_for_ada.take().is_none());
        drop(grace);
        assert!(people.list().entries.is_empty());
    }
}
