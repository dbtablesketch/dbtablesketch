//! The rules of grants (TM-04.1): who has admin on a diagram gives and takes them.

use std::sync::Arc;

use axum::extract::FromRef;

use super::repository::{GrantRepository, Grantee};
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::accounts::repository::User;
use crate::state::AppState;

/// Gives and takes grants for the signed-in user, with the port it needs.
#[derive(Clone)]
pub struct GrantService {
    grants: Arc<dyn GrantRepository>,
}

impl FromRef<AppState> for GrantService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            grants: state.grants.clone(),
        }
    }
}

impl GrantService {
    /// Gives a person or a group this level on the diagram, in place of the one they had. The
    /// highest source decides, so a lower grant takes nothing away that another source gives.
    pub async fn set_grant(
        &self,
        user: &User,
        diagram_id: &str,
        grantee: Grantee<'_>,
        level: AccessLevel,
    ) -> Result<(), AppError> {
        let level_check = LevelCheck::new(&user.id, AccessLevel::Admin);
        self.grants
            .set_grant(level_check, diagram_id, grantee, level)
            .await
    }

    /// Takes a person's or a group's grant on the diagram away, also when there is none.
    pub async fn remove_grant(
        &self,
        user: &User,
        diagram_id: &str,
        grantee: Grantee<'_>,
    ) -> Result<(), AppError> {
        let level_check = LevelCheck::new(&user.id, AccessLevel::Admin);
        self.grants
            .remove_grant(level_check, diagram_id, grantee)
            .await
    }
}
