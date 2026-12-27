//! What becomes of a person's teams when their account is deleted (TM-01.9). The rule is pure, and
//! the deletion judges it in its own transaction.

use super::role::TeamRole;
use crate::error::AppError;

/// A team the person is in, as the deletion of their account finds it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TeamOfPerson {
    /// The team's id.
    pub id: String,
    /// The team's name.
    pub name: String,
    /// The person's role in it.
    pub role: TeamRole,
    /// How many members it has, the person among them.
    pub member_count: i64,
    /// How many of them are owners.
    pub owner_count: i64,
}

/// What the deletion does with each team of the person.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct TeamsAfterAccount {
    /// The ids of the teams that go too, since nobody else is in them.
    pub deleted_team_ids: Vec<String>,
    /// The teams that only lose the person.
    pub left_teams: Vec<TeamOfPerson>,
}

/// Decides about each team. While the person is the only owner of a team with other members, the
/// account stays: 409 `last_owner` with the names of these teams.
pub fn judge_account_deletion(teams: Vec<TeamOfPerson>) -> Result<TeamsAfterAccount, AppError> {
    let mut outcome = TeamsAfterAccount::default();
    let mut ownerless_team_names = Vec::new();
    for team in teams {
        if team.member_count == 1 {
            outcome.deleted_team_ids.push(team.id);
        } else if team.role == TeamRole::Owner && team.owner_count == 1 {
            ownerless_team_names.push(team.name);
        } else {
            outcome.left_teams.push(team);
        }
    }
    if !ownerless_team_names.is_empty() {
        ownerless_team_names.sort_by_cached_key(|name| (name.to_lowercase(), name.clone()));
        return Err(AppError::LastOwnerOfTeams {
            team_names: ownerless_team_names,
        });
    }
    Ok(outcome)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn team(id: &str, role: TeamRole, member_count: i64, owner_count: i64) -> TeamOfPerson {
        TeamOfPerson {
            id: id.to_owned(),
            name: format!("Team {id}"),
            role,
            member_count,
            owner_count,
        }
    }

    // AC: TM-01.9
    #[test]
    fn tm_01_9_a_team_goes_only_when_nobody_else_is_in_it() {
        let outcome = judge_account_deletion(vec![
            team("alone", TeamRole::Owner, 1, 1),
            team("two-owners", TeamRole::Owner, 2, 2),
            team("admin", TeamRole::Admin, 3, 1),
            team("member", TeamRole::Member, 2, 1),
        ])
        .expect("every team keeps an owner or goes");
        assert_eq!(outcome.deleted_team_ids, ["alone"]);
        let left_team_ids: Vec<&str> = outcome
            .left_teams
            .iter()
            .map(|team| team.id.as_str())
            .collect();
        assert_eq!(left_team_ids, ["two-owners", "admin", "member"]);
    }

    // AC: TM-01.9
    #[test]
    fn tm_01_9_every_team_that_would_lose_its_only_owner_is_named() {
        let refusal = judge_account_deletion(vec![
            team("b", TeamRole::Owner, 2, 1),
            team("alone", TeamRole::Owner, 1, 1),
            team("a", TeamRole::Owner, 5, 1),
            team("member", TeamRole::Member, 2, 1),
        ])
        .expect_err("two teams would have no owner");
        assert_eq!(refusal.code(), "last_owner");
        assert!(matches!(
            refusal,
            AppError::LastOwnerOfTeams { team_names } if team_names == ["Team a", "Team b"]
        ));
    }
}
