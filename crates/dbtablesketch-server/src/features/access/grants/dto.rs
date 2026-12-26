//! The grant endpoints' wire shapes.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::features::access::level::AccessLevel;

/// The body of a `PUT` of a grant (TM-04.1).
#[derive(Debug, Deserialize)]
pub struct GrantRequest {
    /// `view`, `comment`, `edit` or `admin`; any JSON value is read, so a wrong one has its own
    /// error code.
    #[serde(default)]
    pub level: Value,
}

/// A person's direct grant on a diagram.
#[derive(Debug, Serialize)]
pub struct UserGrantBody {
    /// The person's id.
    pub user_id: String,
    /// The level the grant gives, which another source can exceed.
    pub level: AccessLevel,
}

/// A user group's grant on a diagram.
#[derive(Debug, Serialize)]
pub struct GroupGrantBody {
    /// The group's id.
    pub group_id: String,
    /// The level the grant gives each member of the group.
    pub level: AccessLevel,
}
