//! The team endpoints' wire shapes.

use serde::{Deserialize, Serialize};

use super::repository::{Team, TeamMember};
use super::role::TeamRole;

/// The body of `POST /api/teams` and `PATCH /api/teams/{team_id}` (TM-01.1). A missing name counts
/// as empty.
#[derive(Debug, Deserialize)]
pub struct TeamNameRequest {
    /// The team's name.
    #[serde(default)]
    pub name: String,
}

/// The body of `DELETE /api/teams/{team_id}` (TM-01.8). A missing confirmation counts as empty.
#[derive(Debug, Deserialize)]
pub struct DeleteTeamRequest {
    /// The team's name typed out.
    #[serde(default)]
    pub confirmation: String,
}

/// The body of `PATCH /api/teams/{team_id}/members/{user_id}` (TM-02.3). A missing role counts as
/// one that does not exist.
#[derive(Debug, Deserialize)]
pub struct ChangeRoleRequest {
    /// `owner`, `admin` or `member`.
    #[serde(default)]
    pub role: String,
}

/// A team, as every team endpoint answers it.
#[derive(Debug, Serialize)]
pub struct TeamBody {
    /// The team's id.
    pub id: String,
    /// The team's name.
    pub name: String,
    /// The role of the person asking.
    pub role: TeamRole,
}

impl From<Team> for TeamBody {
    fn from(team: Team) -> Self {
        Self {
            id: team.id,
            name: team.name,
            role: team.role,
        }
    }
}

/// A member of a team, as its members see each other (row B1).
#[derive(Debug, Serialize)]
pub struct TeamMemberBody {
    /// The person's id.
    pub user_id: String,
    /// The person's name.
    pub name: String,
    /// The person's email address.
    pub email: String,
    /// The person's role in the team.
    pub role: TeamRole,
}

impl From<TeamMember> for TeamMemberBody {
    fn from(member: TeamMember) -> Self {
        Self {
            user_id: member.user_id,
            name: member.name,
            email: member.email,
            role: member.role,
        }
    }
}
