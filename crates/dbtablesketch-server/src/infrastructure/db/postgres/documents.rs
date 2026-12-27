//! The stored documents in PostgreSQL, read with every batch in them.

use super::PostgresDatabase;
use crate::error::AppError;
use crate::features::access::level::LevelCheck;
use crate::features::diagrams::repository::StoredDiagram;
use crate::features::versions::repository::{NewVersion, TagOutcome};
use crate::infrastructure::db::document_sql::{
    self, DiagramRow, DocumentBatchRow, diagram_with_batches, missing_batches, stored_diagram,
};
use crate::infrastructure::db::stored_time;

impl PostgresDatabase {
    /// The diagram that `statement` finds by `id_text`, one of `document_sql`'s that read a
    /// [`DiagramRow`], with every batch in its document. Without batches after the stored document it
    /// goes out as it is, unread. No lock is held meanwhile.
    pub(super) async fn read_diagram(
        &self,
        statement: &'static str,
        id_text: &str,
    ) -> Result<Option<StoredDiagram>, AppError> {
        for _ in 0..document_sql::READ_TRIES {
            let row = sqlx::query_as::<_, DiagramRow>(statement)
                .bind(id_text)
                .fetch_optional(&self.pool)
                .await
                .map_err(AppError::internal)?;
            let Some(row) = row else {
                return Ok(None);
            };
            let (diagram_id, revision, document_revision, ..) = &row;
            if document_revision == revision {
                return stored_diagram(row).map(Some);
            }
            let batch_rows =
                sqlx::query_as::<_, DocumentBatchRow>(document_sql::SELECT_BATCHES_OF_DOCUMENT)
                    .bind(diagram_id)
                    .bind(document_revision)
                    .bind(revision)
                    .fetch_all(&self.pool)
                    .await
                    .map_err(AppError::internal)?;
            if let Some(diagram) = diagram_with_batches(row, batch_rows).await? {
                return Ok(Some(diagram));
            }
        }
        Err(missing_batches())
    }

    /// Tags a version with `document`, or with the stored document when it is `None`; `None` when
    /// that one lacks batches, and then nothing is stored.
    pub(super) async fn tag_document(
        &self,
        level_check: LevelCheck<'_>,
        new_version: &NewVersion,
        document: Option<&str>,
    ) -> Result<Option<TagOutcome>, AppError> {
        let mut transaction = self
            .begin_checked_write(level_check, &new_version.diagram_id)
            .await?;
        // One statement: the document is the one of the revision it checks (decision D4 of the
        // version-storage plan).
        let tagged = sqlx::query(document_sql::TAG_DOCUMENT)
            .bind(&new_version.id)
            .bind(level_check.user_id)
            .bind(&new_version.name)
            .bind(&new_version.note)
            .bind(stored_time(new_version.created_at)?)
            .bind(&new_version.diagram_id)
            .bind(new_version.revision)
            .bind(document)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if tagged.rows_affected() > 0 {
            transaction.commit().await.map_err(AppError::internal)?;
            return Ok(Some(TagOutcome::Tagged));
        }
        let stored_revision =
            sqlx::query_scalar::<_, i64>("SELECT revision FROM diagrams WHERE id = $1")
                .bind(&new_version.diagram_id)
                .fetch_one(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        Ok((stored_revision != new_version.revision)
            .then_some(TagOutcome::RevisionConflict { stored_revision }))
    }
}
