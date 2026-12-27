//! The rules of private embeds (SH-05.4 to SH-05.6): whoever can open a diagram gets a token that
//! reads it for 8 hours, and it ends with the session it came from or the person's access.

use std::sync::Arc;

use axum::extract::FromRef;
use time::{Duration, OffsetDateTime};

use super::embed_token::EmbedToken;
use super::repository::{EmbedTokenRepository, EmbeddedDiagramOutcome, NewEmbedToken};
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::auth::clock::Clock;
use crate::features::auth::current_user::CurrentUser;
use crate::features::diagrams::service::diagram_not_found;
use crate::features::sharing::repository::SharedDiagram;
use crate::state::AppState;

/// How long a token works (SH-05.6).
pub const EMBED_TOKEN_LIFETIME: Duration = Duration::hours(8);

/// How many tokens one session has for one diagram, so a page that asks again and again does not
/// fill the table.
pub const EMBED_TOKENS_PER_SESSION: i64 = 20;

/// A token just made.
pub struct IssuedEmbedToken {
    /// The token, which only this answer ever has.
    pub token: EmbedToken,
    /// When it stops working.
    pub expires_at: OffsetDateTime,
}

/// Makes tokens for signed-in people and reads diagrams with them.
#[derive(Clone)]
pub struct EmbedService {
    embed_tokens: Arc<dyn EmbedTokenRepository>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for EmbedService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            embed_tokens: state.embed_tokens.clone(),
            clock: state.clock.clone(),
        }
    }
}

impl EmbedService {
    /// Makes a token that reads this diagram, for anybody who can open it (row A1).
    pub async fn issue_token(
        &self,
        current_user: &CurrentUser,
        diagram_id: &str,
    ) -> Result<IssuedEmbedToken, AppError> {
        let token = EmbedToken::generate()?;
        let created_at = self.clock.now();
        let expires_at = created_at + EMBED_TOKEN_LIFETIME;
        let new_token = NewEmbedToken {
            token_hash: token.hash(),
            diagram_id: diagram_id.to_owned(),
            session_token_hash: current_user.session_token_hash.clone(),
            created_at,
            expires_at,
        };
        self.embed_tokens
            .store_token(
                LevelCheck::new(&current_user.user.id, AccessLevel::View),
                new_token,
                EMBED_TOKENS_PER_SESSION,
            )
            .await?;
        Ok(IssuedEmbedToken { token, expires_at })
    }

    /// The diagram the token reads. Without a working token it answers 401 `unauthenticated`,
    /// whatever the diagram; with one, any diagram but the token's, and that one once the person has
    /// no level on it, answers as an unknown id. A `diagram_id` of `None` is no text at all.
    pub async fn read_embedded_diagram(
        &self,
        token: Option<EmbedToken>,
        diagram_id: Option<&str>,
    ) -> Result<SharedDiagram, AppError> {
        let token = token.ok_or(AppError::Unauthenticated)?;
        let outcome = self
            .embed_tokens
            .read_embedded_diagram(
                &token.hash(),
                // No diagram has an empty id.
                diagram_id.unwrap_or_default(),
                self.clock.now(),
            )
            .await?;
        match outcome {
            EmbeddedDiagramOutcome::Opened(diagram) => Ok(diagram),
            EmbeddedDiagramOutcome::TokenNotWorking => Err(AppError::Unauthenticated),
            EmbeddedDiagramOutcome::NoAccess => Err(diagram_not_found()),
        }
    }
}
