//! The confirmed batches in SQLite.

use async_trait::async_trait;
use time::OffsetDateTime;

use super::SqliteDatabase;
use super::discussions::keep_last_places;
use super::documents::tag_document_before_batch;
use super::proposals::{close_as_applied, require_open_proposal};
use crate::error::AppError;
use crate::features::access::level::LevelCheck;
use crate::features::live::repository::{
    AppendOutcome, BatchRepository, BatchesAfter, NewBatch, StoredBatch,
};
use crate::infrastructure::db::batch_sql::{
    self, BatchAfterRow, BatchRow, batch_time, old_batch_time, stored_batch,
};
use crate::infrastructure::db::{diagram_access, stored_time};

#[async_trait]
impl BatchRepository for SqliteDatabase {
    async fn append_batch(
        &self,
        level_check: LevelCheck<'_>,
        new_batch: NewBatch,
    ) -> Result<AppendOutcome, AppError> {
        let batch = serde_json::to_string(&new_batch.content).map_err(AppError::internal)?;
        let written_fields =
            serde_json::to_string(&new_batch.written).map_err(AppError::internal)?;
        let diagram_id = &new_batch.diagram_id;
        let list_fields = &new_batch.list_fields;
        // From here until the end writes on this diagram wait, so what is read below stays true.
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        // Before the batch's id, so that whoever sends an apply again hears that it is applied.
        if let Some(applied) = &new_batch.applied_proposal {
            require_open_proposal(
                &mut transaction,
                diagram_id,
                &applied.proposal_id,
                new_batch.created_at,
            )
            .await?;
        }
        let known_batch = sqlx::query_as::<_, BatchRow>(batch_sql::SELECT_KNOWN_BATCH)
            .bind(diagram_id)
            .bind(&new_batch.batch_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if let Some(known_batch) = known_batch {
            let known_batch = stored_batch(known_batch)?;
            return Ok(AppendOutcome::AlreadyStored(Box::new(known_batch)));
        }
        let moved_on = sqlx::query_as::<_, (String, Option<String>)>(batch_sql::MOVE_REVISION_ON)
            .bind(new_batch.revision)
            .bind(&list_fields.name)
            .bind(&list_fields.description)
            .bind(&list_fields.dialect)
            .bind(list_fields.table_count)
            .bind(list_fields.is_locked)
            .bind(stored_time(new_batch.created_at)?)
            .bind(diagram_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let Some((visibility, share_id)) = moved_on else {
            let stored_revision =
                sqlx::query_scalar::<_, i64>("SELECT revision FROM diagrams WHERE id = $1")
                    .bind(diagram_id)
                    .fetch_one(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
            return Ok(AppendOutcome::RevisionConflict { stored_revision });
        };
        sqlx::query(batch_sql::INSERT_BATCH)
            .bind(diagram_id)
            .bind(new_batch.revision)
            .bind(&new_batch.batch_id)
            .bind(level_check.user_id)
            .bind(batch)
            .bind(written_fields)
            .bind(batch_time(new_batch.created_at)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        keep_last_places(&mut transaction, diagram_id, &new_batch.removed_objects).await?;
        if let Some(applied) = &new_batch.applied_proposal {
            let user_id = level_check.user_id;
            // The proposal names the version, so that is there first.
            tag_document_before_batch(
                &mut transaction,
                user_id,
                &applied.version,
                new_batch.revision - 1,
                &applied.document_before,
            )
            .await?;
            close_as_applied(&mut transaction, user_id, &new_batch, applied).await?;
        }
        let user_name = sqlx::query_scalar::<_, String>(batch_sql::SELECT_SENDER_NAME)
            .bind(level_check.user_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(AppendOutcome::Stored {
            access: diagram_access(&visibility, share_id)?,
            user_name,
        })
    }

    async fn write_document(
        &self,
        diagram_id: &str,
        document_revision: i64,
        document: &str,
        now: OffsetDateTime,
    ) -> Result<bool, AppError> {
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
        let written = sqlx::query(batch_sql::WRITE_DOCUMENT)
            .bind(document)
            .bind(document_revision)
            .bind(diagram_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        sqlx::query(batch_sql::DELETE_OLD_BATCHES)
            .bind(diagram_id)
            .bind(old_batch_time(now)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(written.rows_affected() > 0)
    }

    async fn delete_old_batches(&self, now: OffsetDateTime, most: i64) -> Result<u64, AppError> {
        let deleted = sqlx::query(batch_sql::DELETE_SOME_OLD_BATCHES)
            .bind(old_batch_time(now)?)
            .bind(most)
            .execute(&self.writer)
            .await
            .map_err(AppError::internal)?;
        Ok(deleted.rows_affected())
    }

    async fn delete_batches_over(
        &self,
        diagram_id: &str,
        most_newer_bytes: i64,
    ) -> Result<u64, AppError> {
        let deleted = sqlx::query(batch_sql::DELETE_BATCHES_OVER)
            .bind(diagram_id)
            .bind(most_newer_bytes)
            .execute(&self.writer)
            .await
            .map_err(AppError::internal)?;
        Ok(deleted.rows_affected())
    }

    async fn find_batch(
        &self,
        diagram_id: &str,
        batch_id: &str,
    ) -> Result<Option<StoredBatch>, AppError> {
        sqlx::query_as::<_, BatchRow>(batch_sql::SELECT_KNOWN_BATCH)
            .bind(diagram_id)
            .bind(batch_id)
            .fetch_optional(&self.readers)
            .await
            .map_err(AppError::internal)?
            .map(stored_batch)
            .transpose()
    }

    async fn batches_after(
        &self,
        diagram_id: &str,
        revision: i64,
    ) -> Result<BatchesAfter, AppError> {
        let rows = sqlx::query_as::<_, BatchAfterRow>(batch_sql::SELECT_BATCHES_AFTER)
            .bind(diagram_id)
            .bind(revision)
            .fetch_all(&self.readers)
            .await
            .map_err(AppError::internal)?;
        batch_sql::batches_after(revision, rows)
    }
}
