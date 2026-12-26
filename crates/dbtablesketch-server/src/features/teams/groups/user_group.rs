//! A user group and the rules about it (TM-05.1, TM-05.2). They are pure, and each write judges
//! them in its own transaction, with the team locked.

use crate::error::AppError;
use crate::features::access::level::AccessLevel;

/// The message a missing user group answers with; a group of another team answers the same.
pub const GROUP_NOT_FOUND_MESSAGE: &str = "No group of this team has this id.";

/// A user group of a team, without its members.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UserGroup {
    /// The group's id.
    pub id: String,
    /// The group's name.
    pub name: String,
    /// What the group gets on each new diagram of the team, `None` for nothing.
    pub default_level: Option<AccessLevel>,
    /// Whether it is the built-in group that always holds the whole team.
    pub is_everyone: bool,
}

/// What a request changes about a group; `None` leaves it as it is.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct GroupChange {
    /// The new name, checked and trimmed.
    pub name: Option<String>,
    /// The new default level, itself `None` for nothing.
    pub default_level: Option<Option<AccessLevel>>,
}

impl GroupChange {
    /// The group as it is after the change, from all the groups of its team. The refusals, in
    /// order: 404 for no group of the team, 409 `built_in_group` for another name of Everyone, 409
    /// `group_name_taken`.
    pub fn apply(self, groups: &[UserGroup], group_id: &str) -> Result<UserGroup, AppError> {
        let group = find_group(groups, group_id)?;
        let name = match self.name {
            Some(name) => {
                require_own_group(group)?;
                require_free_name(groups, Some(group_id), &name)?;
                name
            }
            None => group.name.clone(),
        };
        Ok(UserGroup {
            id: group.id.clone(),
            name,
            default_level: self.default_level.unwrap_or(group.default_level),
            is_everyone: group.is_everyone,
        })
    }
}

/// The group with this id among those of the team, else 404 `not_found`.
pub fn find_group<'a>(groups: &'a [UserGroup], group_id: &str) -> Result<&'a UserGroup, AppError> {
    groups
        .iter()
        .find(|group| group.id == group_id)
        .ok_or_else(|| AppError::NotFound {
            message: GROUP_NOT_FOUND_MESSAGE.to_owned(),
        })
}

/// The group with this id when the team made it: Everyone answers 409 `built_in_group`, since its
/// name and its members are not the team's to change and it cannot be deleted (TM-05.1).
pub fn find_own_group<'a>(
    groups: &'a [UserGroup],
    group_id: &str,
) -> Result<&'a UserGroup, AppError> {
    let group = find_group(groups, group_id)?;
    require_own_group(group)?;
    Ok(group)
}

/// Refuses a name another group of the team has, without regard to case (TM-05.2). Compared here,
/// since SQLite folds only the letters of ASCII.
pub fn require_free_name(
    groups: &[UserGroup],
    renamed_group_id: Option<&str>,
    name: &str,
) -> Result<(), AppError> {
    let lowercase_name = name.to_lowercase();
    let is_taken = groups.iter().any(|group| {
        Some(group.id.as_str()) != renamed_group_id && group.name.to_lowercase() == lowercase_name
    });
    if is_taken {
        return Err(AppError::GroupNameTaken);
    }
    Ok(())
}

fn require_own_group(group: &UserGroup) -> Result<(), AppError> {
    if group.is_everyone {
        return Err(AppError::BuiltInGroup);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn team_groups() -> [UserGroup; 2] {
        [
            UserGroup {
                id: "everyone".to_owned(),
                name: "Everyone".to_owned(),
                default_level: Some(AccessLevel::Edit),
                is_everyone: true,
            },
            UserGroup {
                id: "readers".to_owned(),
                name: "Ärzte".to_owned(),
                default_level: None,
                is_everyone: false,
            },
        ]
    }

    fn renaming(name: &str) -> GroupChange {
        GroupChange {
            name: Some(name.to_owned()),
            default_level: None,
        }
    }

    // AC: TM-05.1
    #[test]
    fn tm_05_1_everyone_changes_its_default_level_only() {
        let without_default = GroupChange {
            name: None,
            default_level: Some(None),
        };
        let everyone = without_default
            .apply(&team_groups(), "everyone")
            .expect("the default level changes");
        assert_eq!(everyone.name, "Everyone");
        assert_eq!(everyone.default_level, None);
        assert!(matches!(
            renaming("All").apply(&team_groups(), "everyone"),
            Err(AppError::BuiltInGroup)
        ));
        assert!(matches!(
            find_own_group(&team_groups(), "everyone"),
            Err(AppError::BuiltInGroup)
        ));
    }

    // AC: TM-05.2
    #[test]
    fn tm_05_2_a_name_is_taken_without_regard_to_case_except_by_the_group_itself() {
        for taken_name in ["everyone", "ärzte", "ÄRZTE"] {
            assert!(
                matches!(
                    require_free_name(&team_groups(), None, taken_name),
                    Err(AppError::GroupNameTaken)
                ),
                "{taken_name}"
            );
        }
        let renamed = renaming("ÄRZTE")
            .apply(&team_groups(), "readers")
            .expect("a group may write its own name differently");
        assert_eq!(renamed.name, "ÄRZTE");
        assert_eq!(renamed.default_level, None);
        assert!(matches!(
            renaming("EVERYONE").apply(&team_groups(), "readers"),
            Err(AppError::GroupNameTaken)
        ));
    }
}
