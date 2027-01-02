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

/// What a deletion means for one team.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TeamFate {
    /// It goes too, since nobody else is in it.
    Goes,
    /// It stays, and one of its other members has to become an owner first.
    NeedsOwner,
    /// It only loses the person.
    Stays,
}

impl TeamOfPerson {
    /// What the deletion of the person means for the team.
    pub fn fate(&self) -> TeamFate {
        if self.member_count == 1 {
            TeamFate::Goes
        } else if self.role == TeamRole::Owner && self.owner_count == 1 {
            TeamFate::NeedsOwner
        } else {
            TeamFate::Stays
        }
    }
}

/// Whom the instance admin names as the new owner of a team (SV-10.5), as the deletion finds them.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NamedOwner {
    /// The team's id.
    pub team_id: String,
    /// The id of the person who is to own it.
    pub user_id: String,
    /// The role they have in it now, `None` when they are not in it.
    pub role: Option<TeamRole>,
}

/// A member who becomes an owner.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewOwner {
    /// The team's id.
    pub team_id: String,
    /// The member's id.
    pub user_id: String,
    /// The role they had.
    pub old_role: TeamRole,
}

/// What the deletion does with each team of the person.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct TeamsAfterAccount {
    /// The ids of the teams that go too, since nobody else is in them.
    pub deleted_team_ids: Vec<String>,
    /// Who becomes an owner before the person goes.
    pub new_owners: Vec<NewOwner>,
    /// The teams that only lose the person, those with a new owner among them.
    pub left_teams: Vec<TeamOfPerson>,
}

/// Decides about each team. Refused first is a named owner who cannot be one: 422 `not_in_team` when
/// they are not another member of a team that needs an owner, when the team goes since everybody else
/// has left it, and when the person is not in it. While a team with other members would have no owner,
/// the account stays: 409 `last_owner` with the names of these teams. An owner named for a team that
/// has another one by now changes nothing there.
pub fn judge_account_deletion(
    teams: Vec<TeamOfPerson>,
    named_owners: &[NamedOwner],
) -> Result<TeamsAfterAccount, AppError> {
    if named_owners
        .iter()
        .any(|named_owner| !teams.iter().any(|team| team.id == named_owner.team_id))
    {
        return Err(AppError::NotInTeam);
    }
    let mut outcome = TeamsAfterAccount::default();
    let mut ownerless_team_names = Vec::new();
    for team in teams {
        let named_owner = named_owners
            .iter()
            .find(|named_owner| named_owner.team_id == team.id);
        match (team.fate(), named_owner) {
            (TeamFate::Goes, None) => outcome.deleted_team_ids.push(team.id),
            (TeamFate::Goes, Some(_)) => return Err(AppError::NotInTeam),
            (TeamFate::NeedsOwner, None) => ownerless_team_names.push(team.name),
            (TeamFate::NeedsOwner, Some(named_owner)) => {
                // The one owner is the person who goes.
                let old_role = named_owner
                    .role
                    .filter(|role| *role != TeamRole::Owner)
                    .ok_or(AppError::NotInTeam)?;
                outcome.new_owners.push(NewOwner {
                    team_id: team.id.clone(),
                    user_id: named_owner.user_id.clone(),
                    old_role,
                });
                outcome.left_teams.push(team);
            }
            (TeamFate::Stays, _) => outcome.left_teams.push(team),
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
        let outcome = judge_account_deletion(
            vec![
                team("alone", TeamRole::Owner, 1, 1),
                team("two-owners", TeamRole::Owner, 2, 2),
                team("admin", TeamRole::Admin, 3, 1),
                team("member", TeamRole::Member, 2, 1),
            ],
            &[],
        )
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
        let refusal = judge_account_deletion(
            vec![
                team("b", TeamRole::Owner, 2, 1),
                team("alone", TeamRole::Owner, 1, 1),
                team("a", TeamRole::Owner, 5, 1),
                team("member", TeamRole::Member, 2, 1),
            ],
            &[],
        )
        .expect_err("two teams would have no owner");
        assert_eq!(refusal.code(), "last_owner");
        assert!(matches!(
            refusal,
            AppError::LastOwnerOfTeams { team_names } if team_names == ["Team a", "Team b"]
        ));
    }

    fn named(team_id: &str, role: Option<TeamRole>) -> NamedOwner {
        NamedOwner {
            team_id: team_id.to_owned(),
            user_id: "grace".to_owned(),
            role,
        }
    }

    // AC: SV-10.5
    #[test]
    fn sv_10_5_a_named_member_becomes_the_owner_of_a_team_that_needs_one() {
        let teams = vec![
            team("shop", TeamRole::Owner, 3, 1),
            team("two-owners", TeamRole::Owner, 3, 2),
        ];
        let named_owners = [
            named("shop", Some(TeamRole::Admin)),
            named("two-owners", Some(TeamRole::Member)),
        ];
        let outcome =
            judge_account_deletion(teams.clone(), &named_owners).expect("each team keeps an owner");
        let expected_owner = NewOwner {
            team_id: "shop".to_owned(),
            user_id: "grace".to_owned(),
            old_role: TeamRole::Admin,
        };
        assert_eq!(outcome.new_owners, [expected_owner], "and nobody else");
        assert_eq!(outcome.left_teams, teams);
    }

    // AC: SV-10.5
    #[test]
    fn sv_10_5_somebody_who_is_no_other_member_of_the_team_cannot_own_it() {
        let member = Some(TeamRole::Member);
        for (teams, named_owner, case) in [
            (
                vec![team("shop", TeamRole::Owner, 3, 1)],
                named("shop", None),
                "not in it",
            ),
            (
                vec![team("shop", TeamRole::Owner, 3, 1)],
                named("shop", Some(TeamRole::Owner)),
                "the person who goes",
            ),
            (
                vec![team("shop", TeamRole::Owner, 1, 1)],
                named("shop", None),
                "everybody else has left",
            ),
            (
                Vec::new(),
                named("shop", member),
                "a team the person is not in",
            ),
        ] {
            // Another team without an owner is only told once every named one can be it.
            let teams = [teams, vec![team("archive", TeamRole::Owner, 2, 1)]].concat();
            let refusal = judge_account_deletion(teams, &[named_owner]).expect_err(case);
            assert_eq!(refusal.code(), "not_in_team", "{case}");
        }
    }
}
