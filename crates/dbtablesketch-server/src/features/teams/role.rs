//! The roles in a team and the rules about them (TM-02): who may do what, and that a team always
//! has an owner. They are pure, and each write judges them in its own transaction.

use crate::error::AppError;

/// The message a missing team answers with; a team the person is not in answers the same.
pub const TEAM_NOT_FOUND_MESSAGE: &str = "No team has this id.";

/// The message a missing member answers with, for somebody who may know the team's members.
pub const MEMBER_NOT_FOUND_MESSAGE: &str = "Nobody with this id is in the team.";

/// The message a role that is too low answers with.
pub const ROLE_TOO_LOW_MESSAGE: &str = "Your role in this team does not allow this.";

/// A person's role in a team. Each may do what the ones before it may, so the order of the variants
/// is the order of the roles. A person outside the team has `None`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum TeamRole {
    /// See the team, create diagrams in it and leave it.
    Member,
    /// Also run the team, with the level admin on all its diagrams.
    Admin,
    /// Also decide who is an owner, and delete the team.
    Owner,
}

impl TeamRole {
    /// The role as the API and the database write it.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Member => "member",
            Self::Admin => "admin",
            Self::Owner => "owner",
        }
    }

    /// The role this text names, `None` for any other text.
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Member, Self::Admin, Self::Owner]
            .into_iter()
            .find(|role| role.as_str() == text)
    }
}

/// Who asks for something on a team and the role it needs.
#[derive(Clone, Copy, Debug)]
pub struct RoleCheck<'a> {
    /// The person asking.
    pub user_id: &'a str,
    /// The lowest role that may do it.
    pub needed_role: TeamRole,
}

impl<'a> RoleCheck<'a> {
    /// A check that the person has at least `needed_role`.
    pub fn new(user_id: &'a str, needed_role: TeamRole) -> Self {
        Self {
            user_id,
            needed_role,
        }
    }

    /// Answers the person's role when it is high enough. Outside the team it answers as a missing
    /// one, 404 `not_found`; a role that is too low answers 403 `forbidden`.
    pub fn judge(&self, role: Option<TeamRole>) -> Result<TeamRole, AppError> {
        let role = role.ok_or_else(team_not_found)?;
        if role < self.needed_role {
            return Err(role_too_low());
        }
        Ok(role)
    }
}

/// Whether the text typed out to delete a team is its name (TM-01.8), white space around it aside;
/// otherwise 422 `confirmation_mismatch`.
pub fn check_deletion_confirmation(team_name: &str, confirmation: &str) -> Result<(), AppError> {
    if confirmation.trim() != team_name {
        return Err(AppError::ConfirmationMismatch {
            message: "Type the team's name to confirm.",
        });
    }
    Ok(())
}

/// What a request does to one member of a team.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MemberChange {
    /// Gives the member this role.
    SetRole(TeamRole),
    /// Removes the member.
    Remove,
    /// The member leaves by themselves.
    Leave,
}

/// Who changes which member of a team, and how.
#[derive(Clone, Copy, Debug)]
pub struct MemberChangeCheck<'a> {
    /// The person asking.
    pub user_id: &'a str,
    /// The member the change is about.
    pub member_user_id: &'a str,
    /// What happens to the member.
    pub change: MemberChange,
}

impl MemberChangeCheck<'_> {
    /// Whether the change may be made (rows B3, B5 and B6), and the role the member has. `roles`
    /// holds the role of the person asking, of the member and of every owner, as far as they are in
    /// the team. The refusals, in order: 404 outside the team, 403 for a role that is too low, 404
    /// for nobody to change, 403 for what only an owner may do to an owner, and 409 `last_owner`.
    pub fn judge(&self, roles: &[(String, TeamRole)]) -> Result<TeamRole, AppError> {
        let role_of = |user_id: &str| {
            roles
                .iter()
                .find(|(role_user_id, _)| role_user_id == user_id)
                .map(|(_, role)| *role)
        };
        let needed_role = match self.change {
            MemberChange::Leave => TeamRole::Member,
            MemberChange::SetRole(TeamRole::Owner) => TeamRole::Owner,
            MemberChange::SetRole(_) | MemberChange::Remove => TeamRole::Admin,
        };
        let role = RoleCheck::new(self.user_id, needed_role).judge(role_of(self.user_id))?;
        let member_role = role_of(self.member_user_id).ok_or_else(member_not_found)?;
        if member_role != TeamRole::Owner {
            return Ok(member_role);
        }
        if role != TeamRole::Owner {
            return Err(role_too_low());
        }
        let stays_owner = self.change == MemberChange::SetRole(TeamRole::Owner);
        let owner_count = roles
            .iter()
            .filter(|(_, role)| *role == TeamRole::Owner)
            .count();
        if !stays_owner && owner_count == 1 {
            return Err(AppError::LastOwner);
        }
        Ok(member_role)
    }
}

/// The 404 a missing team answers with.
pub fn team_not_found() -> AppError {
    AppError::NotFound {
        message: TEAM_NOT_FOUND_MESSAGE.to_owned(),
    }
}

fn member_not_found() -> AppError {
    AppError::NotFound {
        message: MEMBER_NOT_FOUND_MESSAGE.to_owned(),
    }
}

fn role_too_low() -> AppError {
    AppError::Forbidden {
        message: ROLE_TOO_LOW_MESSAGE,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const EVERY_ROLE: [TeamRole; 3] = [TeamRole::Member, TeamRole::Admin, TeamRole::Owner];

    fn judge(
        user_id: &str,
        member_user_id: &str,
        change: MemberChange,
        roles: &[(&str, TeamRole)],
    ) -> Result<(), &'static str> {
        let roles: Vec<(String, TeamRole)> = roles
            .iter()
            .map(|(role_user_id, role)| ((*role_user_id).to_owned(), *role))
            .collect();
        MemberChangeCheck {
            user_id,
            member_user_id,
            change,
        }
        .judge(&roles)
        .map(|_| ())
        .map_err(|error| error.code())
    }

    #[test]
    fn a_role_is_written_and_read_by_one_name() {
        for role in EVERY_ROLE {
            assert_eq!(TeamRole::parse(role.as_str()), Some(role));
            assert_eq!(
                serde_json::to_value(role).expect("a role is written"),
                role.as_str()
            );
        }
        assert_eq!(TeamRole::parse("Owner"), None);
    }

    // AC: TM-01.8
    #[test]
    fn tm_01_8_only_the_teams_own_name_confirms_its_deletion() {
        for confirmation in ["Shop", " Shop "] {
            assert!(check_deletion_confirmation("Shop", confirmation).is_ok());
        }
        for confirmation in ["", "shop", "Shop 2"] {
            let refusal = check_deletion_confirmation("Shop", confirmation)
                .expect_err("another text confirms nothing");
            assert_eq!(refusal.code(), "confirmation_mismatch");
        }
    }

    // AC: TM-02.3
    #[test]
    fn tm_02_3_only_an_owner_makes_an_owner_or_changes_one() {
        use TeamRole::{Admin, Member, Owner};
        for (role, expected) in [
            (Member, Err("forbidden")),
            (Admin, Err("forbidden")),
            (Owner, Ok(())),
        ] {
            let roles = [
                ("ada", role),
                ("grace", Owner),
                ("linus", Owner),
                ("mary", Member),
            ];
            for (request_index, (member_user_id, change)) in [
                ("mary", MemberChange::SetRole(Owner)),
                ("ada", MemberChange::SetRole(Owner)),
                ("grace", MemberChange::SetRole(Owner)),
                ("grace", MemberChange::SetRole(Admin)),
                ("grace", MemberChange::Remove),
            ]
            .into_iter()
            .enumerate()
            {
                assert_eq!(
                    judge("ada", member_user_id, change, &roles),
                    expected,
                    "{role:?}: request {request_index}, {change:?}"
                );
            }
        }
    }

    // AC: TM-02.4
    #[test]
    fn tm_02_4_the_last_owner_stays_one() {
        use TeamRole::{Admin, Member, Owner};
        let one_owner = [("ada", Owner), ("grace", Admin)];
        let two_owners = [("ada", Owner), ("grace", Owner)];
        for change in [
            MemberChange::Leave,
            MemberChange::Remove,
            MemberChange::SetRole(Admin),
            MemberChange::SetRole(Member),
        ] {
            assert_eq!(judge("ada", "ada", change, &one_owner), Err("last_owner"));
            assert_eq!(judge("ada", "ada", change, &two_owners), Ok(()));
        }
        let stays_owner = MemberChange::SetRole(Owner);
        assert_eq!(judge("ada", "ada", stays_owner, &one_owner), Ok(()));
    }

    // AC: TM-02.1
    #[test]
    fn tm_02_1_nobody_outside_the_team_learns_who_is_in_it() {
        let roles = [("ada", TeamRole::Owner)];
        for member_user_id in ["ada", "nobody"] {
            assert_eq!(
                judge("grace", member_user_id, MemberChange::Remove, &roles),
                Err("not_found")
            );
        }
        assert_eq!(
            judge("ada", "nobody", MemberChange::Remove, &roles),
            Err("not_found")
        );
    }
}
