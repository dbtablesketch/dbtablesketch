//! The two roles on an instance (SV-10.4).

use serde::Serialize;

use crate::features::accounts::repository::{ADMIN_ROLE, MEMBER_ROLE};

/// What a person is on the instance. It says nothing about their teams.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum InstanceRole {
    /// Runs the instance (row C2 of the rights matrix).
    Admin,
    /// Everybody else.
    Member,
}

impl InstanceRole {
    /// The role as the database and the API write it.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Admin => ADMIN_ROLE,
            Self::Member => MEMBER_ROLE,
        }
    }

    /// The role with this name, `None` for any other text.
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Admin, Self::Member]
            .into_iter()
            .find(|role| role.as_str() == text)
    }
}
