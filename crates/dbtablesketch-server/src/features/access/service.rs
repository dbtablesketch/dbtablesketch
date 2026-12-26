//! The question every diagram route asks first: may this person do this (TM-03.1)?

use std::sync::Arc;

use axum::extract::FromRef;

use super::level::{AccessLevel, LevelCheck};
use super::repository::AccessRepository;
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::state::AppState;

/// Works out levels, with the port it needs.
#[derive(Clone)]
pub struct AccessService {
    access: Arc<dyn AccessRepository>,
}

impl FromRef<AppState> for AccessService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            access: state.access.clone(),
        }
    }
}

impl AccessService {
    /// The person's level on the diagram when it is at least `needed_level`; otherwise the refusal
    /// of [`LevelCheck::judge`]. A write asks again in its own transaction.
    pub async fn require_level(
        &self,
        user: &User,
        diagram_id: &str,
        needed_level: AccessLevel,
    ) -> Result<AccessLevel, AppError> {
        let level = self.access.find_level(&user.id, diagram_id).await?;
        LevelCheck::new(&user.id, needed_level).judge(level)
    }
}
