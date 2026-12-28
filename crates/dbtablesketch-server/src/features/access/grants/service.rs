//! The rules of grants (TM-04.1): who has admin on a diagram gives and takes them.

use std::sync::Arc;

use axum::extract::FromRef;

use super::access_list::AccessList;
use super::repository::{GrantRepository, Grantee};
use crate::error::AppError;
use crate::features::access::access_changes::{AccessChange, AccessChanges};
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::access::service::AccessService;
use crate::features::accounts::repository::User;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::Clock;
use crate::features::diagrams::service::diagram_not_found;
use crate::features::notifications::diagram_shared::DiagramShared;
use crate::features::notifications::service::NotificationService;
use crate::state::AppState;

/// Gives and takes grants for the signed-in user, with the ports it needs.
#[derive(Clone)]
pub struct GrantService {
    grants: Arc<dyn GrantRepository>,
    access: AccessService,
    access_changes: Arc<dyn AccessChanges>,
    clock: Arc<dyn Clock>,
    notification_service: NotificationService,
}

impl FromRef<AppState> for GrantService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            grants: state.grants.clone(),
            access: AccessService::from_ref(state),
            access_changes: state.access_changes.clone(),
            clock: state.clock.clone(),
            notification_service: NotificationService::from_ref(state),
        }
    }
}

impl GrantService {
    /// Who has access to the diagram, for whoever may change it (row A4).
    pub async fn read_access_list(
        &self,
        user: &User,
        diagram_id: &str,
    ) -> Result<AccessList, AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::Admin)
            .await?;
        let stored_access = self
            .grants
            .read_access(diagram_id)
            .await?
            .ok_or_else(diagram_not_found)?;
        Ok(AccessList::at(stored_access, self.clock.now()))
    }

    /// Gives a person or a group this level on the diagram, in place of the one they had. The
    /// highest source decides, so a lower grant takes nothing away that another source gives. A person
    /// who had no grant of their own hears of it (AC-06.3); a changed level tells nobody.
    pub async fn set_grant(
        &self,
        user: &User,
        diagram_id: &str,
        grantee: Grantee<'_>,
        level: AccessLevel,
    ) -> Result<(), AppError> {
        let level_check = LevelCheck::new(&user.id, AccessLevel::Admin);
        let old_level = self
            .grants
            .set_grant(
                level_check,
                diagram_id,
                grantee,
                level,
                self.audit_source(user),
            )
            .await?;
        self.tell_change(diagram_id);
        if let (Grantee::User(grantee_user_id), None) = (grantee, old_level) {
            self.notification_service
                .notify(DiagramShared {
                    grantee_user_id: grantee_user_id.to_owned(),
                    granter_user_id: user.id.clone(),
                    diagram_id: diagram_id.to_owned(),
                })
                .await;
        }
        Ok(())
    }

    /// Takes a person's or a group's grant on the diagram away, also when there is none. A guest
    /// loses the unused invitations to the diagram for their email with it.
    pub async fn remove_grant(
        &self,
        user: &User,
        diagram_id: &str,
        grantee: Grantee<'_>,
    ) -> Result<(), AppError> {
        let level_check = LevelCheck::new(&user.id, AccessLevel::Admin);
        self.grants
            .remove_grant(level_check, diagram_id, grantee, self.audit_source(user))
            .await?;
        self.tell_change(diagram_id);
        Ok(())
    }

    /// Ends the person's own access to a diagram they are a guest on.
    pub async fn leave(&self, user: &User, diagram_id: &str) -> Result<(), AppError> {
        self.grants
            .leave(&user.id, diagram_id, self.audit_source(user))
            .await?;
        self.tell_change(diagram_id);
        Ok(())
    }

    fn tell_change(&self, diagram_id: &str) {
        self.access_changes
            .tell(AccessChange::OfDiagram(diagram_id.to_owned()));
    }

    fn audit_source<'a>(&self, user: &'a User) -> AuditSource<'a> {
        AuditSource::by_user(&user.id, self.clock.now())
    }
}
