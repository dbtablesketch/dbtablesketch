//! The rules of teams (TM-01.1, TM-01.7, TM-02): anybody makes one and owns it, its members see it
//! and nobody else does, and it is run by role.

use std::borrow::Cow;
use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;

use super::repository::{ClaimValue, NewTeam, Team, TeamMember, TeamRepository};
use super::role::{RoleCheck, TeamRole, team_not_found};
use crate::error::{AppError, FieldError};
use crate::features::access::access_changes::{AccessChange, AccessChanges};
use crate::features::accounts::name_field_error;
use crate::features::accounts::repository::User;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::invitations::invitation::invited_role;
use crate::features::single_sign_on::settings::is_claim_text;
use crate::features::single_sign_on::settings_service::SingleSignOnSettingsService;
use crate::state::AppState;

/// Makes and runs teams for the signed-in user, with the ports it needs.
#[derive(Clone)]
pub struct TeamService {
    teams: Arc<dyn TeamRepository>,
    access_changes: Arc<dyn AccessChanges>,
    single_sign_on_settings: SingleSignOnSettingsService,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for TeamService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            teams: state.teams.clone(),
            access_changes: state.access_changes.clone(),
            single_sign_on_settings: SingleSignOnSettingsService::from_ref(state),
            clock: state.clock.clone(),
        }
    }
}

impl TeamService {
    /// Makes a team the user owns, with its group Everyone (TM-01.1).
    pub async fn create(&self, user: &User, name: &str) -> Result<Team, AppError> {
        let name = checked_name(name)?;
        let now = self.clock.now();
        let team = Team {
            id: uuid_v7_at(now),
            name,
            role: TeamRole::Owner,
        };
        self.teams
            .create(NewTeam {
                id: team.id.clone(),
                name: team.name.clone(),
                owner_user_id: user.id.clone(),
                everyone_group_id: uuid_v7_at(now),
            })
            .await?;
        Ok(team)
    }

    /// The teams the user is in, by name.
    pub async fn list(&self, user: &User) -> Result<Vec<Team>, AppError> {
        let mut teams = self.teams.list(&user.id).await?;
        teams.sort_by_cached_key(|team| (team.name.to_lowercase(), team.id.clone()));
        Ok(teams)
    }

    /// One team the user is in.
    pub async fn find(&self, user: &User, team_id: &str) -> Result<Team, AppError> {
        self.teams
            .find(&user.id, team_id)
            .await?
            .ok_or_else(team_not_found)
    }

    /// Gives the team another name, under the rule of [`TeamService::create`]. The name is checked
    /// before the storage is asked.
    pub async fn rename(&self, user: &User, team_id: &str, name: &str) -> Result<Team, AppError> {
        let name = checked_name(name)?;
        let role = self
            .teams
            .rename(
                RoleCheck::new(&user.id, TeamRole::Admin),
                team_id,
                &name,
                self.audit_source(user),
            )
            .await?;
        Ok(Team {
            id: team_id.to_owned(),
            name,
            role,
        })
    }

    /// Deletes the team with all its diagrams, which only an owner may, after typing its name out
    /// (TM-01.8). The instance's log keeps the address the request came from.
    pub async fn delete(
        &self,
        user: &User,
        team_id: &str,
        confirmation: &str,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        self.teams
            .delete(
                RoleCheck::new(&user.id, TeamRole::Owner),
                team_id,
                confirmation,
                self.audit_source(user).from_address(client_address),
            )
            .await?;
        self.access_changes.tell(AccessChange::OfEverybody);
        Ok(())
    }

    /// The team's members, by name.
    pub async fn list_members(
        &self,
        user: &User,
        team_id: &str,
    ) -> Result<Vec<TeamMember>, AppError> {
        self.find(user, team_id).await?;
        let mut members = self.teams.list_members(team_id).await?;
        members.sort_by_cached_key(|member| (member.name.to_lowercase(), member.user_id.clone()));
        Ok(members)
    }

    /// Gives a member another role (TM-02.3, TM-02.4); a text that is no role answers
    /// `invalid_role` before the storage is asked.
    pub async fn change_role(
        &self,
        user: &User,
        team_id: &str,
        member_user_id: &str,
        role_text: &str,
    ) -> Result<TeamMember, AppError> {
        let new_role = TeamRole::parse(role_text).ok_or(AppError::InvalidRole {
            message: "A role in a team is owner, admin or member.",
        })?;
        let member = self
            .teams
            .change_role(
                &user.id,
                team_id,
                member_user_id,
                new_role,
                self.single_sign_on_settings.fills_teams().await?,
                self.audit_source(user),
            )
            .await?;
        self.tell_change(member_user_id);
        Ok(member)
    }

    /// Removes a member and every right the membership gave (TM-01.7).
    pub async fn remove_member(
        &self,
        user: &User,
        team_id: &str,
        member_user_id: &str,
    ) -> Result<(), AppError> {
        self.teams
            .remove_member(
                &user.id,
                team_id,
                member_user_id,
                self.single_sign_on_settings.fills_teams().await?,
                self.audit_source(user),
            )
            .await?;
        self.tell_change(member_user_id);
        Ok(())
    }

    /// Ends the user's own membership, as [`TeamService::remove_member`] does another's.
    pub async fn leave(&self, user: &User, team_id: &str) -> Result<(), AppError> {
        self.teams
            .leave(&user.id, team_id, self.audit_source(user))
            .await?;
        self.tell_change(&user.id);
        Ok(())
    }

    fn tell_change(&self, user_id: &str) {
        self.access_changes
            .tell(AccessChange::OfPerson(user_id.to_owned()));
    }

    /// The values of the provider's claim whose people the team takes, by value (TM-10.1), for its owners
    /// and admins. 404 for everybody while the instance admin has named no claim.
    pub async fn list_claim_values(
        &self,
        user: &User,
        team_id: &str,
    ) -> Result<Vec<ClaimValue>, AppError> {
        self.ensure_fills_team(user, team_id).await?;
        let mut claim_values = self.teams.list_claim_values(team_id).await?;
        claim_values.sort_by(|one, other| one.value.cmp(&other.value));
        Ok(claim_values)
    }

    /// Has the team take people with this value as members or admins, or gives a value it has the other
    /// role. A role no value can have answers `invalid_role`.
    pub async fn add_claim_value(
        &self,
        user: &User,
        team_id: &str,
        value: &str,
        role_text: &str,
    ) -> Result<ClaimValue, AppError> {
        self.ensure_fills_team(user, team_id).await?;
        let claim_value = ClaimValue {
            value: checked_claim_value(value)?,
            role: invited_role(role_text)?,
        };
        self.teams
            .store_claim_value(
                RoleCheck::new(&user.id, TeamRole::Admin),
                team_id,
                &claim_value,
                self.audit_source(user),
            )
            .await?;
        Ok(claim_value)
    }

    /// Has the team take nobody for this value any more (TM-10.6), 404 when it took none.
    pub async fn remove_claim_value(
        &self,
        user: &User,
        team_id: &str,
        value: &str,
    ) -> Result<(), AppError> {
        self.ensure_fills_team(user, team_id).await?;
        // One that breaks the rule is stored nowhere, and a database may refuse its characters.
        let is_removed = match checked_claim_value(value) {
            Ok(value) => {
                self.teams
                    .delete_claim_value(
                        RoleCheck::new(&user.id, TeamRole::Admin),
                        team_id,
                        &value,
                        self.audit_source(user),
                    )
                    .await?
            }
            Err(_) => false,
        };
        if !is_removed {
            return Err(AppError::NotFound {
                message: "The team takes nobody for this value.".to_owned(),
            });
        }
        Ok(())
    }

    /// Whether the user runs the team, refused as [`RoleCheck::judge`] does, and the instance admin has
    /// named the claim that fills it, 404 otherwise.
    async fn ensure_fills_team(&self, user: &User, team_id: &str) -> Result<(), AppError> {
        let team = self.teams.find(&user.id, team_id).await?;
        RoleCheck::new(&user.id, TeamRole::Admin).judge(team.map(|team| team.role))?;
        if !self.single_sign_on_settings.fills_teams().await? {
            return Err(AppError::NotFound {
                message: "Teams on this server take nobody from a sign-in provider.".to_owned(),
            });
        }
        Ok(())
    }

    /// Who the log says did it, and when.
    fn audit_source<'a>(&self, user: &'a User) -> AuditSource<'a> {
        AuditSource::by_user(&user.id, self.clock.now())
    }
}

/// The name of a team, a user group or a folder, trimmed when it has 1 to 100 characters, as a person's name; otherwise `invalid_fields`.
pub(crate) fn checked_name(name: &str) -> Result<String, AppError> {
    match name_field_error(name) {
        Some(field_error) => Err(AppError::InvalidFields(vec![field_error])),
        None => Ok(name.trim().to_owned()),
    }
}

/// A value of the provider's claim without the white space around it, which is compared letter for
/// letter; `invalid_fields` when it is empty or too long.
fn checked_claim_value(value: &str) -> Result<String, AppError> {
    let value = value.trim();
    if value.is_empty() || !is_claim_text(value) {
        return Err(AppError::InvalidFields(vec![FieldError {
            field: Cow::Borrowed("value"),
            code: "claim_value_invalid",
            message: "Enter 1 to 500 characters without line breaks.",
        }]));
    }
    Ok(value.to_owned())
}
