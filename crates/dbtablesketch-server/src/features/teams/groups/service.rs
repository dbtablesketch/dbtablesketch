//! The rules of user groups (TM-05): every member of the team sees them, and its owners and admins
//! run them.

use std::sync::Arc;

use axum::extract::FromRef;
use serde_json::Value;

use super::repository::{ListedUserGroup, UserGroupRepository};
use super::user_group::{GroupChange, UserGroup};
use crate::error::AppError;
use crate::features::access::access_changes::{AccessChange, AccessChanges};
use crate::features::access::level::AccessLevel;
use crate::features::accounts::repository::User;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::teams::role::{RoleCheck, TeamRole};
use crate::features::teams::service::{TeamService, checked_name};
use crate::state::AppState;

/// Runs a team's user groups for the signed-in user, with the ports it needs.
#[derive(Clone)]
pub struct UserGroupService {
    groups: Arc<dyn UserGroupRepository>,
    teams: TeamService,
    access_changes: Arc<dyn AccessChanges>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for UserGroupService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            groups: state.user_groups.clone(),
            teams: TeamService::from_ref(state),
            access_changes: state.access_changes.clone(),
            clock: state.clock.clone(),
        }
    }
}

impl UserGroupService {
    /// The team's groups with their members: Everyone first, then the others by name. Only who runs
    /// the groups learns on how many diagrams each has a grant, since a plain member may not be able
    /// to open them all.
    pub async fn list(&self, user: &User, team_id: &str) -> Result<Vec<ListedUserGroup>, AppError> {
        let team = self.teams.find(user, team_id).await?;
        let mut groups = self.groups.list_groups(team_id).await?;
        groups.sort_by_cached_key(|listed| {
            (
                !listed.group.is_everyone,
                listed.group.name.to_lowercase(),
                listed.group.id.clone(),
            )
        });
        for listed in &mut groups {
            listed.member_user_ids.sort();
            if team.role < TeamRole::Admin {
                listed.diagram_count = None;
            }
        }
        Ok(groups)
    }

    /// Makes a group without members (TM-05.2). The name and the level are checked before the
    /// storage is asked, here and in [`UserGroupService::change`].
    pub async fn create(
        &self,
        user: &User,
        team_id: &str,
        name: &str,
        default_level: &Value,
    ) -> Result<UserGroup, AppError> {
        let new_group = UserGroup {
            id: uuid_v7_at(self.clock.now()),
            name: checked_name(name)?,
            default_level: checked_default_level(default_level)?,
            is_everyone: false,
        };
        self.groups
            .create_group(manager(user), team_id, &new_group, self.audit_source(user))
            .await?;
        Ok(new_group)
    }

    /// Gives a group another name or default level, or both; `None` leaves one as it is.
    pub async fn change(
        &self,
        user: &User,
        team_id: &str,
        group_id: &str,
        name: Option<&str>,
        default_level: Option<&Value>,
    ) -> Result<UserGroup, AppError> {
        let change = GroupChange {
            name: name.map(checked_name).transpose()?,
            default_level: default_level.map(checked_default_level).transpose()?,
        };
        self.groups
            .change_group(
                manager(user),
                team_id,
                group_id,
                change,
                self.audit_source(user),
            )
            .await
    }

    /// Deletes a group with its grants (TM-05.5).
    pub async fn delete(&self, user: &User, team_id: &str, group_id: &str) -> Result<(), AppError> {
        self.groups
            .delete_group(manager(user), team_id, group_id, self.audit_source(user))
            .await?;
        self.access_changes.tell(AccessChange::OfEverybody);
        Ok(())
    }

    /// Puts a member of the team into a group (TM-05.3).
    pub async fn add_member(
        &self,
        user: &User,
        team_id: &str,
        group_id: &str,
        member_user_id: &str,
    ) -> Result<(), AppError> {
        self.groups
            .add_group_member(
                manager(user),
                team_id,
                group_id,
                member_user_id,
                self.audit_source(user),
            )
            .await?;
        self.tell_change(member_user_id);
        Ok(())
    }

    /// Takes a person out of a group.
    pub async fn remove_member(
        &self,
        user: &User,
        team_id: &str,
        group_id: &str,
        member_user_id: &str,
    ) -> Result<(), AppError> {
        self.groups
            .remove_group_member(
                manager(user),
                team_id,
                group_id,
                member_user_id,
                self.audit_source(user),
            )
            .await?;
        self.tell_change(member_user_id);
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

/// The check of row B5: owners and admins run the groups.
fn manager(user: &User) -> RoleCheck<'_> {
    RoleCheck::new(&user.id, TeamRole::Admin)
}

/// A default level as the API takes it: one of the four, or `null` for none.
fn checked_default_level(default_level: &Value) -> Result<Option<AccessLevel>, AppError> {
    match default_level {
        Value::Null => Ok(None),
        Value::String(level) => AccessLevel::parse(level)
            .map(Some)
            .ok_or(AppError::InvalidLevel),
        _ => Err(AppError::InvalidLevel),
    }
}
