//! The port a person's level on a diagram is read through.

use async_trait::async_trait;

use super::level::AccessLevel;
use crate::error::AppError;

/// What others may see of somebody who has a level on a diagram. Never their email (RT-02.6).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PersonOnDiagram {
    /// Their name.
    pub name: String,
    /// Whether they are neither the diagram's owner nor in its team, as the list of who has access
    /// says it (`grants/access_list.rs`).
    pub is_guest: bool,
    /// The id of their photo, `None` without one (AC-07.6).
    pub avatar_id: Option<String>,
}

/// Where levels come from: owning a personal diagram, a role in the diagram's team, and grants to
/// the person or to a user group they are in (decision D24, Levels).
#[async_trait]
pub trait AccessRepository: Send + Sync {
    /// The highest level any source gives the person on this diagram; `None` when none does, and
    /// for a diagram that does not exist.
    async fn find_level(
        &self,
        user_id: &str,
        diagram_id: &str,
    ) -> Result<Option<AccessLevel>, AppError>;

    /// The person as everybody who has the diagram open sees them; `None` without such an account.
    async fn find_person(
        &self,
        user_id: &str,
        diagram_id: &str,
    ) -> Result<Option<PersonOnDiagram>, AppError>;

    /// Whether there is a diagram with this id. Only for telling somebody who had a level on it until
    /// now why they have none: anybody else gets the same answer for both.
    async fn is_diagram_there(&self, diagram_id: &str) -> Result<bool, AppError>;
}
