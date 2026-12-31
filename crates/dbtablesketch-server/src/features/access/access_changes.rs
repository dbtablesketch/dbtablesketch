//! Telling the open connections that what somebody may do can be another thing now (RT-04.3,
//! RT-04.4), or what the others are told of them, as their photo (AC-07.6). A service calls it after its
//! transaction, wherever a level or a photo changes or a session ends.
//!
//! Nothing is decided here: whoever is told asks again for the session and the level, as they do every
//! 30 seconds. So a place that does not call is late and never wrong, and one call too many costs
//! only the question. `tests/live_access.rs` goes through the routes that have to call.

/// Whose sessions and levels are to be asked for again.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum AccessChange {
    /// Those of the person with this user id: another role, team, user group or photo, or all their
    /// sessions ended.
    OfPerson(String),
    /// The session with this token hash, which ended.
    OfSession(String),
    /// Everybody's at the diagram with this id: a grant, its place, or it was deleted.
    OfDiagram(String),
    /// Who can look at the diagram with this id without a level: it became public or private, or got
    /// another link. Its editors show that.
    OfVisibility(String),
    /// Everybody's, for the rare change that reaches more people than are worth counting: a deleted
    /// team, user group or account.
    OfEverybody,
}

/// Where access changes are told.
pub trait AccessChanges: Send + Sync {
    /// Makes those whom the change can be about ask again. Returns at once.
    fn tell(&self, change: AccessChange);
}
