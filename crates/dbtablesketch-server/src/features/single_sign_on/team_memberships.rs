//! Which memberships follow the provider at a sign-in (TM-10.2 to TM-10.4). The rules are pure, and the
//! transaction that starts the session judges and stores them.

use std::collections::BTreeMap;

use crate::features::teams::role::TeamRole;

/// Somebody the provider vouches for, as the transaction that starts their session looks at them.
#[derive(Clone, Copy)]
pub struct ProviderVisit<'a> {
    /// The provider's issuer.
    pub issuer: &'a str,
    /// The provider's name for the person.
    pub subject: &'a str,
    /// The values of the claim that names their teams, `None` when no membership may change.
    pub team_values: Option<&'a [String]>,
}

/// A membership the person has.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HeldMembership {
    /// The team's id.
    pub team_id: String,
    /// Their role in it.
    pub role: TeamRole,
    /// Whether the provider gave it. Any other is by hand, and the provider never touches it.
    pub is_from_provider: bool,
}

/// What a sign-in does to a membership.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MembershipStep {
    /// The person comes into the team with this role.
    Join(TeamRole),
    /// They get another role.
    ChangeRole {
        /// The role until now.
        old_role: TeamRole,
        /// The role from now on.
        new_role: TeamRole,
    },
    /// The membership ends with everything it gave (TM-01.7).
    End {
        /// The role until now.
        old_role: TeamRole,
    },
}

/// What a sign-in does in one team.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MembershipChange {
    /// The team's id.
    pub team_id: String,
    /// What happens there.
    pub step: MembershipStep,
}

/// What it takes until the person is in each team that lists one of their values, with the highest role
/// of those (`listed_roles`, a team once for each value), and in no other because of the provider. In the
/// order of the teams' ids, in which they are locked.
pub fn membership_changes(
    held_memberships: Vec<HeldMembership>,
    listed_roles: Vec<(String, TeamRole)>,
) -> Vec<MembershipChange> {
    let mut role_by_team: BTreeMap<String, TeamRole> = BTreeMap::new();
    for (team_id, role) in listed_roles {
        role_by_team
            .entry(team_id)
            .and_modify(|highest_role| *highest_role = role.max(*highest_role))
            .or_insert(role);
    }
    let mut step_by_team: BTreeMap<String, MembershipStep> = BTreeMap::new();
    for held in held_memberships {
        let listed_role = role_by_team.remove(&held.team_id);
        let old_role = held.role;
        let step = match listed_role {
            _ if !held.is_from_provider => continue,
            Some(new_role) if new_role == old_role => continue,
            Some(new_role) => MembershipStep::ChangeRole { old_role, new_role },
            None => MembershipStep::End { old_role },
        };
        step_by_team.insert(held.team_id, step);
    }
    let joins = role_by_team
        .into_iter()
        .map(|(team_id, role)| (team_id, MembershipStep::Join(role)));
    step_by_team.extend(joins);
    step_by_team
        .into_iter()
        .map(|(team_id, step)| MembershipChange { team_id, step })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::TeamRole::{Admin, Member, Owner};
    use super::*;

    fn held(team_id: &str, role: TeamRole, is_from_provider: bool) -> HeldMembership {
        HeldMembership {
            team_id: team_id.to_owned(),
            role,
            is_from_provider,
        }
    }

    fn changes(
        held_memberships: &[HeldMembership],
        listed_roles: &[(&str, TeamRole)],
    ) -> Vec<(String, MembershipStep)> {
        let listed_roles = listed_roles
            .iter()
            .map(|(team_id, role)| ((*team_id).to_owned(), *role))
            .collect();
        membership_changes(held_memberships.to_vec(), listed_roles)
            .into_iter()
            .map(|change| (change.team_id, change.step))
            .collect()
    }

    // AC: TM-10.2
    #[test]
    fn tm_10_2_the_highest_role_of_the_values_counts_in_any_order() {
        for listed_roles in [
            [("shop", Member), ("shop", Admin)],
            [("shop", Admin), ("shop", Member)],
        ] {
            assert_eq!(
                changes(&[], &listed_roles),
                [("shop".to_owned(), MembershipStep::Join(Admin))]
            );
            let is_changed = MembershipStep::ChangeRole {
                old_role: Member,
                new_role: Admin,
            };
            assert_eq!(
                changes(&[held("shop", Member, true)], &listed_roles),
                [("shop".to_owned(), is_changed)]
            );
            assert_eq!(changes(&[held("shop", Admin, true)], &listed_roles), []);
        }
    }

    // AC: TM-10.3
    #[test]
    fn tm_10_3_only_a_membership_from_the_provider_ends_or_changes() {
        for role in [Member, Admin, Owner] {
            for listed_roles in [&[][..], &[("shop", Member)], &[("shop", Admin)]] {
                assert_eq!(changes(&[held("shop", role, false)], listed_roles), []);
            }
        }
        assert_eq!(
            changes(&[held("shop", Admin, true)], &[]),
            [("shop".to_owned(), MembershipStep::End { old_role: Admin })]
        );
    }

    // AC: TM-10.2, TM-10.3
    #[test]
    fn tm_10_3_the_changes_come_in_the_order_of_the_teams() {
        let held_memberships = [held("b", Admin, true), held("d", Member, true)];
        assert_eq!(
            changes(
                &held_memberships,
                &[("c", Member), ("a", Admin), ("d", Member)]
            ),
            [
                ("a".to_owned(), MembershipStep::Join(Admin)),
                ("b".to_owned(), MembershipStep::End { old_role: Admin }),
                ("c".to_owned(), MembershipStep::Join(Member)),
            ]
        );
    }
}
