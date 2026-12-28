//! The rules of teams (TM-01.1, TM-01.7, TM-02): anybody makes one and owns it, its members see it
//! and nobody else does, and it is run by role.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;

use super::repository::{NewTeam, Team, TeamMember, TeamRepository};
use super::role::{RoleCheck, TeamRole, team_not_found};
use crate::error::AppError;
use crate::features::access::access_changes::{AccessChange, AccessChanges};
use crate::features::accounts::name_field_error;
use crate::features::accounts::repository::User;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::state::AppState;

/// Makes and runs teams for the signed-in user, with the ports it needs.
#[derive(Clone)]
pub struct TeamService {
    teams: Arc<dyn TeamRepository>,
    access_changes: Arc<dyn AccessChanges>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for TeamService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            teams: state.teams.clone(),
            access_changes: state.access_changes.clone(),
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
            .remove_member(&user.id, team_id, member_user_id, self.audit_source(user))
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
