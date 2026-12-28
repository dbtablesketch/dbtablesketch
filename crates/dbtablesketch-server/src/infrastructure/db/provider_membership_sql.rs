//! The statements of the memberships that follow the sign-in provider (TM-10), the same on both
//! databases but for how a list of values is given.

use super::team_sql::stored_role;
use crate::error::AppError;
use crate::features::audit::event::{AuditDetails, AuditEvent};
use crate::features::audit::kind::AuditKind;
use crate::features::single_sign_on::team_memberships::{
    HeldMembership, MembershipChange, MembershipStep, membership_changes,
};
use crate::features::teams::repository::ClaimValue;
use crate::features::teams::role::TeamRole;

/// The team, the role and whether it is from the provider, for each membership of the person `$1`.
pub(super) const SELECT_HELD_MEMBERSHIPS: &str =
    "SELECT team_id, role, is_from_provider FROM team_members WHERE user_id = $1";

/// Makes the person `$2` a member of the team `$1` with the role `$3`, from the provider.
pub(super) const INSERT_PROVIDER_MEMBER: &str = "INSERT INTO team_members \
     (team_id, user_id, role, is_from_provider) VALUES ($1, $2, $3, TRUE)";

/// Gives the member `$2` from the provider the role `$3` in the team `$1`.
pub(super) const UPDATE_PROVIDER_ROLE: &str = "UPDATE team_members SET role = $3 \
     WHERE team_id = $1 AND user_id = $2 AND is_from_provider";

/// The names of the teams the person `$1` is in because of the provider.
pub(super) const SELECT_NAMES_OF_PROVIDER_TEAMS: &str = "SELECT teams.name FROM teams \
     JOIN team_members ON team_members.team_id = teams.id \
     WHERE team_members.user_id = $1 AND team_members.is_from_provider";

/// Each value the team `$1` takes people of, with their role.
pub(super) const SELECT_CLAIM_VALUES: &str =
    "SELECT value, role FROM team_claim_values WHERE team_id = $1";

/// The role of people with the value `$2` in the team `$1`.
pub(super) const SELECT_ROLE_OF_CLAIM_VALUE: &str =
    "SELECT role FROM team_claim_values WHERE team_id = $1 AND value = $2";

/// Has the team `$1` take people with the value `$2` with the role `$3`.
pub(super) const STORE_CLAIM_VALUE: &str = "INSERT INTO team_claim_values (team_id, value, role) \
     VALUES ($1, $2, $3) ON CONFLICT (team_id, value) DO UPDATE SET role = excluded.role";

/// Has the team `$1` take nobody for the value `$2` any more.
pub(super) const DELETE_CLAIM_VALUE: &str =
    "DELETE FROM team_claim_values WHERE team_id = $1 AND value = $2";

/// A membership's team, role and whether it is from the provider.
pub(super) type HeldMembershipRow = (String, String, bool);

/// What a sign-in changes, from the rows of [`SELECT_HELD_MEMBERSHIPS`] and the team and role of each
/// listed value the person has.
pub(super) fn changes_from_rows(
    held_rows: Vec<HeldMembershipRow>,
    listed_rows: Vec<(String, String)>,
) -> Result<Vec<MembershipChange>, AppError> {
    let held_memberships = held_rows
        .into_iter()
        .map(|(team_id, role, is_from_provider)| {
            Ok(HeldMembership {
                team_id,
                role: stored_role(&role)?,
                is_from_provider,
            })
        })
        .collect::<Result<Vec<_>, AppError>>()?;
    let listed_roles = listed_rows
        .into_iter()
        .map(|(team_id, role)| Ok((team_id, stored_role(&role)?)))
        .collect::<Result<Vec<_>, AppError>>()?;
    Ok(membership_changes(held_memberships, listed_roles))
}

/// The event of a change, in the log of its team.
pub(super) fn event_of_change<'a>(
    change: &'a MembershipChange,
    user_id: &'a str,
) -> AuditEvent<'a> {
    let (kind, old_role, new_role) = match change.step {
        MembershipStep::Join(role) => (AuditKind::MemberJoined, None, Some(role)),
        MembershipStep::ChangeRole { old_role, new_role } => {
            (AuditKind::MemberRoleChanged, Some(old_role), Some(new_role))
        }
        MembershipStep::End { old_role } => (AuditKind::MemberLeft, Some(old_role), None),
    };
    let details = AuditDetails::role_by_provider(old_role, new_role);
    AuditEvent::of_team(kind, &change.team_id, user_id, details)
}

/// A value from its row.
pub(super) fn claim_value((value, role): (String, String)) -> Result<ClaimValue, AppError> {
    Ok(ClaimValue {
        value,
        role: stored_role(&role)?,
    })
}

/// The event of a value of the team that gives `new_role` now, `None` once it is removed.
pub(super) fn event_of_claim_value<'a>(
    team_id: &'a str,
    value: &str,
    old_role: Option<TeamRole>,
    new_role: Option<TeamRole>,
) -> AuditEvent<'a> {
    let kind = if new_role.is_some() {
        AuditKind::ClaimValueAdded
    } else {
        AuditKind::ClaimValueRemoved
    };
    let details = AuditDetails::role_of_claim_value(value, old_role, new_role);
    AuditEvent::of_team(kind, team_id, team_id, details)
}
