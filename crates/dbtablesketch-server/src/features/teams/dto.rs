//! The team endpoints' wire shapes.

use serde::{Deserialize, Serialize};

use super::repository::{ClaimValue, Team, TeamMember};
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
    /// Whether they are in it because of the sign-in provider, which then decides about their role
    /// (TM-10.4).
    pub is_from_provider: bool,
    /// The id of their photo for `GET /api/avatars/{avatar_id}`, `null` without one (AC-07.6).
    pub avatar_id: Option<String>,
}

impl From<TeamMember> for TeamMemberBody {
    fn from(member: TeamMember) -> Self {
        Self {
            user_id: member.user_id,
            name: member.name,
            email: member.email,
            role: member.role,
            is_from_provider: member.is_from_provider,
            avatar_id: member.avatar_id,
        }
    }
}

/// The body of `POST /api/teams/{team_id}/claim-values` (TM-10.1). A missing field counts as empty.
#[derive(Debug, Deserialize)]
pub struct AddClaimValueRequest {
    /// The value as the provider writes it.
    #[serde(default)]
    pub value: String,
    /// `member` or `admin`.
    #[serde(default)]
    pub role: String,
}

/// The body of `DELETE /api/teams/{team_id}/claim-values` (TM-10.6). A value can hold any character, a
/// slash above all, so it is in no path.
#[derive(Debug, Deserialize)]
pub struct RemoveClaimValueRequest {
    /// The value.
    #[serde(default)]
    pub value: String,
}

/// A value of the provider's claim whose people a team takes.
#[derive(Debug, Serialize)]
pub struct ClaimValueBody {
    /// The value.
    pub value: String,
    /// The role they get, `member` or `admin`.
    pub role: TeamRole,
}

impl From<ClaimValue> for ClaimValueBody {
    fn from(claim_value: ClaimValue) -> Self {
        Self {
            value: claim_value.value,
            role: claim_value.role,
        }
    }
}
