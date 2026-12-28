//! The port a person's level on a diagram is read through.

use async_trait::async_trait;

use super::level::AccessLevel;
use crate::error::AppError;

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

    /// Whether there is a diagram with this id. Only for telling somebody who had a level on it until
    /// now why they have none: anybody else gets the same answer for both.
    async fn is_diagram_there(&self, diagram_id: &str) -> Result<bool, AppError>;
}
