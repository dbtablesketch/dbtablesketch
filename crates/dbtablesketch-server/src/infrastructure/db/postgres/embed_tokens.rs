//! The tokens of private embeds in PostgreSQL.

use async_trait::async_trait;
use time::OffsetDateTime;

use super::PostgresDatabase;
use crate::error::AppError;
use crate::features::access::level::LevelCheck;
use crate::features::embeds::repository::{
    EmbedTokenRepository, EmbeddedDiagramOutcome, NewEmbedToken,
};
use crate::features::sharing::repository::SharedDiagram;
use crate::infrastructure::db::document_sql::{
    self, DiagramRow, DocumentBatchRow, diagram_with_batches, missing_batches, stored_diagram,
};
use crate::infrastructure::db::embed_token_sql::{self, TokenRow};
use crate::infrastructure::db::{highest_level, read_time, stored_time};

#[async_trait]
impl EmbedTokenRepository for PostgresDatabase {
    async fn store_token(
        &self,
        level_check: LevelCheck<'_>,
        new_token: NewEmbedToken,
        kept_count: i64,
    ) -> Result<(), AppError> {
        let mut transaction = self
            .begin_checked_write(level_check, &new_token.diagram_id)
            .await?;
        // The diagram before the session, as deleting an account locks them.
        let session = sqlx::query_scalar::<_, String>(embed_token_sql::SELECT_SESSION_LOCKING)
            .bind(&new_token.session_token_hash)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if session.is_none() {
            return Err(AppError::Unauthenticated);
        }
        sqlx::query(embed_token_sql::DELETE_EXPIRED_UNLOCKED)
            .bind(stored_time(new_token.created_at)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        // Before the new one is stored, so that one always stays.
        sqlx::query(embed_token_sql::DELETE_OLDEST)
            .bind(&new_token.session_token_hash)
            .bind(&new_token.diagram_id)
            .bind(kept_count - 1)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        sqlx::query(embed_token_sql::INSERT_TOKEN)
            .bind(&new_token.token_hash)
            .bind(&new_token.diagram_id)
            .bind(&new_token.session_token_hash)
            .bind(stored_time(new_token.expires_at)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn read_embedded_diagram(
        &self,
        token_hash: &str,
        diagram_id: &str,
        now: OffsetDateTime,
    ) -> Result<EmbeddedDiagramOutcome, AppError> {
        // One snapshot for every query.
        let mut transaction = self
            .pool
            .begin_with("BEGIN ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            .await
            .map_err(AppError::internal)?;
        let token_row = sqlx::query_as::<_, TokenRow>(embed_token_sql::SELECT_TOKEN)
            .bind(token_hash)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let Some((token_diagram_id, expires_at, session_expires_at, user_id)) = token_row else {
            return Ok(EmbeddedDiagramOutcome::TokenNotWorking);
        };
        // An expired session keeps its row until somebody uses it (SV-04.8).
        if now >= read_time(&expires_at)? || now >= read_time(&session_expires_at)? {
            return Ok(EmbeddedDiagramOutcome::TokenNotWorking);
        }
        if token_diagram_id != diagram_id {
            return Ok(EmbeddedDiagramOutcome::NoAccess);
        }
        let levels = sqlx::query_scalar::<_, String>(diagram_levels_sql!(""))
            .bind(&token_diagram_id)
            .bind(&user_id)
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if highest_level(levels)?.is_none() {
            return Ok(EmbeddedDiagramOutcome::NoAccess);
        }
        let diagram_row = sqlx::query_as::<_, DiagramRow>(document_sql::SELECT_DIAGRAM)
            .bind(&token_diagram_id)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let (_, revision, document_revision, ..) = &diagram_row;
        let is_document_current = document_revision == revision;
        let batch_rows = if is_document_current {
            Vec::new()
        } else {
            sqlx::query_as::<_, DocumentBatchRow>(document_sql::SELECT_BATCHES_OF_DOCUMENT)
                .bind(&token_diagram_id)
                .bind(document_revision)
                .bind(revision)
                .fetch_all(&mut *transaction)
                .await
                .map_err(AppError::internal)?
        };
        // The connection goes back before the batches run.
        transaction.commit().await.map_err(AppError::internal)?;
        let diagram = if is_document_current {
            stored_diagram(diagram_row)?
        } else {
            diagram_with_batches(diagram_row, batch_rows)
                .await?
                .ok_or_else(missing_batches)?
        };
        Ok(EmbeddedDiagramOutcome::Opened(SharedDiagram {
            revision: diagram.revision,
            document: diagram.document,
            updated_at: diagram.updated_at,
        }))
    }
}
