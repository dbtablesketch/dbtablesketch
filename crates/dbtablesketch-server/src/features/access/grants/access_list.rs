//! The list of who has access to a diagram (TM-04.3), worked out from what is stored: the level each
//! person really has and the source that gives it. The sources are those of the level queries
//! (`infrastructure/db/mod.rs`), so a new one is added there and here.

use serde::Serialize;
use time::OffsetDateTime;

use crate::features::access::level::AccessLevel;
use crate::features::invitations::invitation::{Invitation, pending_invitations};
use crate::features::teams::role::TeamRole;

/// What the storage holds about one diagram's access.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredAccess {
    /// The team the diagram is in, `None` for a personal one.
    pub team_id: Option<String>,
    /// The owner of a personal diagram, the team's owners and admins, and everybody with a direct
    /// grant, each once.
    pub people: Vec<StoredPerson>,
    /// The user groups with a grant.
    pub groups: Vec<StoredGroupGrant>,
    /// The invitations to the diagram, also those that do not work any more.
    pub invitations: Vec<Invitation>,
}

/// A person who has something to do with a diagram.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredPerson {
    /// The person's id.
    pub user_id: String,
    /// The person's name.
    pub name: String,
    /// The person's email address.
    pub email: String,
    /// Whether the diagram is one of the person's own diagrams.
    pub is_owner: bool,
    /// The person's role in the diagram's team, `None` outside it.
    pub team_role: Option<TeamRole>,
    /// The level of the person's direct grant.
    pub granted_level: Option<AccessLevel>,
    /// The id of their photo, `None` without one (AC-07.6).
    pub avatar_id: Option<String>,
}

/// A user group's grant on a diagram.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredGroupGrant {
    /// The group.
    pub group: GroupAccess,
    /// Those with a direct grant who are in the group too. Empty for Everyone, which holds the
    /// whole team.
    pub member_user_ids: Vec<String>,
}

/// Who has access to a diagram.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AccessList {
    /// The team the diagram is in, `None` for a personal one.
    pub team_id: Option<String>,
    /// Those whose level no grant changes: the owner of a personal diagram, or the team's owners
    /// and then its admins, each by name.
    pub managers: Vec<PersonAccess>,
    /// Everybody else with a direct grant, by name.
    pub people: Vec<PersonAccess>,
    /// The user groups with a grant: Everyone first, then the others by name.
    pub groups: Vec<GroupAccess>,
    /// The invitations that work and nobody has used yet, by email.
    pub invitations: Vec<Invitation>,
}

/// One person's access.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PersonAccess {
    /// The person's id.
    pub user_id: String,
    /// The person's name.
    pub name: String,
    /// The person's email address.
    pub email: String,
    /// Whether the person has a grant without being in the diagram's team.
    pub is_guest: bool,
    /// The level of the person's direct grant, which another source can exceed.
    pub granted_level: Option<AccessLevel>,
    /// The level the person really has: the highest any source gives.
    pub level: AccessLevel,
    /// The source that gives it.
    pub source: LevelSource,
    /// The id of their photo, `None` without one (AC-07.6).
    pub avatar_id: Option<String>,
}

/// One user group's access.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct GroupAccess {
    /// The group's id.
    pub group_id: String,
    /// The group's name.
    pub name: String,
    /// Whether it is the built-in group that always holds the whole team.
    pub is_everyone: bool,
    /// The level the grant gives each member of the group.
    pub level: AccessLevel,
}

/// Where a person's level comes from, as the API writes it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum LevelSource {
    /// The diagram is one of the person's own.
    Owner,
    /// The person is an owner or admin of the diagram's team.
    TeamRole {
        /// Which of the two.
        role: TeamRole,
    },
    /// The person's direct grant.
    Grant,
    /// A grant to a user group the person is in.
    Group {
        /// The group's id.
        group_id: String,
        /// The group's name.
        name: String,
    },
}

impl AccessList {
    /// The list as it is at `now`, which decides the invitations that have not expired.
    pub fn at(stored_access: StoredAccess, now: OffsetDateTime) -> Self {
        let mut group_grants = stored_access.groups;
        group_grants.sort_by_cached_key(|grant| {
            (
                !grant.group.is_everyone,
                grant.group.name.to_lowercase(),
                grant.group.group_id.clone(),
            )
        });
        let mut stored_people = stored_access.people;
        stored_people
            .sort_by_cached_key(|person| (person.name.to_lowercase(), person.user_id.clone()));

        let mut managers = Vec::new();
        let mut people = Vec::new();
        for person in stored_people {
            if let Some(source) = manager_source(&person) {
                managers.push(person_access(person, AccessLevel::Admin, source));
            } else if let Some(granted_level) = person.granted_level {
                let (level, source) = highest_source(&person, granted_level, &group_grants);
                people.push(person_access(person, level, source));
            }
        }
        // A stable sort, so each kind stays in the order of the names.
        managers.sort_by_key(|manager| {
            manager.source
                == LevelSource::TeamRole {
                    role: TeamRole::Admin,
                }
        });
        Self {
            team_id: stored_access.team_id,
            managers,
            people,
            groups: group_grants.into_iter().map(|grant| grant.group).collect(),
            invitations: pending_invitations(stored_access.invitations, now),
        }
    }
}

/// The source that gives the person admin whatever the grants say, if there is one.
fn manager_source(person: &StoredPerson) -> Option<LevelSource> {
    if person.is_owner {
        return Some(LevelSource::Owner);
    }
    match person.team_role {
        Some(role @ (TeamRole::Owner | TeamRole::Admin)) => Some(LevelSource::TeamRole { role }),
        Some(TeamRole::Member) | None => None,
    }
}

/// The highest level that the person's own grant and their groups give. On a tie their own grant is
/// named, then the first group of the list.
fn highest_source(
    person: &StoredPerson,
    granted_level: AccessLevel,
    group_grants: &[StoredGroupGrant],
) -> (AccessLevel, LevelSource) {
    let mut highest = (granted_level, LevelSource::Grant);
    for grant in group_grants {
        let is_in_group = if grant.group.is_everyone {
            person.team_role.is_some()
        } else {
            grant.member_user_ids.contains(&person.user_id)
        };
        if is_in_group && grant.group.level > highest.0 {
            highest = (
                grant.group.level,
                LevelSource::Group {
                    group_id: grant.group.group_id.clone(),
                    name: grant.group.name.clone(),
                },
            );
        }
    }
    highest
}

fn person_access(person: StoredPerson, level: AccessLevel, source: LevelSource) -> PersonAccess {
    PersonAccess {
        is_guest: !person.is_owner && person.team_role.is_none(),
        user_id: person.user_id,
        name: person.name,
        email: person.email,
        granted_level: person.granted_level,
        level,
        source,
        avatar_id: person.avatar_id,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stored_person(
        name: &str,
        team_role: Option<TeamRole>,
        granted_level: Option<AccessLevel>,
    ) -> StoredPerson {
        StoredPerson {
            user_id: name.to_lowercase(),
            name: name.to_owned(),
            email: format!("{}@example.com", name.to_lowercase()),
            is_owner: false,
            team_role,
            granted_level,
            avatar_id: None,
        }
    }

    fn stored_group(name: &str, level: AccessLevel, member_user_ids: &[&str]) -> StoredGroupGrant {
        StoredGroupGrant {
            group: GroupAccess {
                group_id: name.to_lowercase(),
                name: name.to_owned(),
                is_everyone: name == "Everyone",
                level,
            },
            member_user_ids: member_user_ids.iter().map(|id| (*id).to_owned()).collect(),
        }
    }

    fn group_source(name: &str) -> LevelSource {
        LevelSource::Group {
            group_id: name.to_lowercase(),
            name: name.to_owned(),
        }
    }

    fn list_of(people: Vec<StoredPerson>, groups: Vec<StoredGroupGrant>) -> AccessList {
        let stored_access = StoredAccess {
            team_id: Some("team".to_owned()),
            people,
            groups,
            invitations: Vec::new(),
        };
        AccessList::at(stored_access, OffsetDateTime::UNIX_EPOCH)
    }

    fn names(people: &[PersonAccess]) -> Vec<&str> {
        people.iter().map(|person| person.name.as_str()).collect()
    }

    // AC: TM-04.3
    #[test]
    fn tm_04_3_the_highest_source_is_named_and_a_persons_own_grant_on_a_tie() {
        let member = Some(TeamRole::Member);
        let access_list = list_of(
            vec![
                stored_person("Ana", member, Some(AccessLevel::View)),
                stored_person("Ben", member, Some(AccessLevel::Comment)),
                stored_person("Cleo", member, Some(AccessLevel::Admin)),
                stored_person("Dan", None, Some(AccessLevel::View)),
                stored_person("Eva", member, Some(AccessLevel::View)),
            ],
            vec![
                stored_group("Writers", AccessLevel::Edit, &["ana", "eva"]),
                stored_group("Editors", AccessLevel::Edit, &["eva"]),
                stored_group("Everyone", AccessLevel::Comment, &[]),
            ],
        );
        let sources: Vec<_> = access_list
            .people
            .iter()
            .map(|person| (person.name.as_str(), person.level, person.source.clone()))
            .collect();
        assert_eq!(
            sources,
            [
                ("Ana", AccessLevel::Edit, group_source("Writers")),
                ("Ben", AccessLevel::Comment, LevelSource::Grant),
                ("Cleo", AccessLevel::Admin, LevelSource::Grant),
                // A guest is not in Everyone.
                ("Dan", AccessLevel::View, LevelSource::Grant),
                ("Eva", AccessLevel::Edit, group_source("Editors")),
            ]
        );
        let guests: Vec<_> = access_list
            .people
            .iter()
            .filter(|person| person.is_guest)
            .map(|person| person.name.as_str())
            .collect();
        assert_eq!(guests, ["Dan"]);
    }

    // AC: TM-04.3
    #[test]
    fn tm_04_3_owners_and_admins_of_the_team_are_managers_whatever_their_grant_says() {
        let access_list = list_of(
            vec![
                stored_person("Zoe", Some(TeamRole::Owner), Some(AccessLevel::View)),
                stored_person("Ana", Some(TeamRole::Admin), None),
                stored_person("ben", Some(TeamRole::Owner), None),
            ],
            vec![
                stored_group("writers", AccessLevel::View, &[]),
                stored_group("Editors", AccessLevel::View, &[]),
                stored_group("Everyone", AccessLevel::View, &[]),
            ],
        );
        assert_eq!(names(&access_list.managers), ["ben", "Zoe", "Ana"]);
        assert!(
            access_list
                .managers
                .iter()
                .all(|manager| manager.level == AccessLevel::Admin && !manager.is_guest)
        );
        assert_eq!(
            access_list.managers[1].granted_level,
            Some(AccessLevel::View)
        );
        assert!(access_list.people.is_empty());
        let group_names: Vec<_> = access_list
            .groups
            .iter()
            .map(|group| group.name.as_str())
            .collect();
        assert_eq!(group_names, ["Everyone", "Editors", "writers"]);
    }
}
