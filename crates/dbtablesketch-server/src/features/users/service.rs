//! What the instance admin does with the accounts (SV-10.1, SV-10.3 to SV-10.5). The role is looked at
//! before anything is read, and again in the transaction of a change.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;

use super::admin_count::account_not_found;
use super::dto::DeleteUserRequest;
use super::instance_role::InstanceRole;
use super::repository::{DeletionByAdmin, DeletionOutlook, InstanceUserRepository};
use super::user_page::{UserListQuery, UserPage};
use crate::error::AppError;
use crate::features::access::access_changes::{AccessChange, AccessChanges};
use crate::features::accounts::repository::User;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::Clock;
use crate::features::instance::service::require_admin;
use crate::state::AppState;

/// Lists and changes the accounts, with the ports it needs.
#[derive(Clone)]
pub struct InstanceUserService {
    instance_users: Arc<dyn InstanceUserRepository>,
    access_changes: Arc<dyn AccessChanges>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for InstanceUserService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            instance_users: state.instance_users.clone(),
            access_changes: state.access_changes.clone(),
            clock: state.clock.clone(),
        }
    }
}

impl InstanceUserService {
    /// One page of the accounts (SV-10.1).
    pub async fn read_page(
        &self,
        admin: &User,
        query: &UserListQuery,
    ) -> Result<UserPage, AppError> {
        require_admin(admin)?;
        query.page_of(self.instance_users.list_users().await?)
    }

    /// Suspends an account, which ends the person's sessions at once, or lets them sign in again
    /// (SV-10.3). Everything else of theirs stays as it is.
    pub async fn set_suspended(
        &self,
        admin: &User,
        user_id: &str,
        is_suspended: bool,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        require_admin(admin)?;
        let audit_source = self.audit_source(admin, client_address);
        self.instance_users
            .set_suspended(&admin.id, user_id, is_suspended, audit_source)
            .await?;
        if is_suspended {
            self.access_changes
                .tell(AccessChange::OfPerson(user_id.to_owned()));
        }
        Ok(())
    }

    /// Makes somebody an instance admin or takes it back (SV-10.4).
    pub async fn set_role(
        &self,
        admin: &User,
        user_id: &str,
        role_text: &str,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        require_admin(admin)?;
        let role = InstanceRole::parse(role_text).ok_or(AppError::InvalidRole {
            message: "Choose admin or member.",
        })?;
        let audit_source = self.audit_source(admin, client_address);
        self.instance_users
            .set_role(&admin.id, user_id, role, audit_source)
            .await
    }

    /// Removes somebody's photo, since other people have to look at it (AC-07.7). Nobody can set one for
    /// another person.
    pub async fn remove_avatar(
        &self,
        admin: &User,
        user_id: &str,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        require_admin(admin)?;
        let audit_source = self.audit_source(admin, client_address);
        self.instance_users
            .remove_avatar(&admin.id, user_id, audit_source)
            .await?;
        self.access_changes
            .tell(AccessChange::OfPerson(user_id.to_owned()));
        Ok(())
    }

    /// What deleting somebody else's account would do (SV-10.5).
    pub async fn read_deletion_outlook(
        &self,
        admin: &User,
        user_id: &str,
    ) -> Result<DeletionOutlook, AppError> {
        require_admin(admin)?;
        if user_id == admin.id {
            return Err(AppError::OwnAccount);
        }
        self.instance_users
            .read_deletion_outlook(user_id)
            .await?
            .ok_or_else(account_not_found)
    }

    /// Deletes somebody else's account, with a new owner for each team that would have none
    /// (SV-10.5).
    pub async fn delete_user(
        &self,
        admin: &User,
        user_id: &str,
        request: &DeleteUserRequest,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        require_admin(admin)?;
        let deletion = DeletionByAdmin {
            admin_user_id: &admin.id,
            confirmation: &request.confirmation,
            new_owners: &request.new_owners,
        };
        let audit_source = self.audit_source(admin, client_address);
        self.instance_users
            .delete_user(user_id, deletion, audit_source)
            .await?;
        self.access_changes.tell(AccessChange::OfEverybody);
        Ok(())
    }

    fn audit_source<'a>(&self, admin: &'a User, client_address: IpAddr) -> AuditSource<'a> {
        AuditSource::by_user(&admin.id, self.clock.now()).from_address(client_address)
    }
}
