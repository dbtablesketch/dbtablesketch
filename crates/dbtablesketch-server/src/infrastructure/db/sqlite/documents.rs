//! The stored documents in SQLite, read with every batch in them.

use std::collections::HashSet;

use sqlx::SqliteConnection;

use super::SqliteDatabase;
use super::discussions::read_discussed_objects;
use crate::error::AppError;
use crate::features::access::level::LevelCheck;
use crate::features::diagrams::repository::StoredDiagram;
use crate::features::diagrams::service::diagram_not_found;
use crate::features::discussions::anchor::{Anchor, NamedObject};
use crate::features::versions::repository::{NewVersion, TagOutcome};
use crate::infrastructure::db::document_sql::{
    self, DiagramRow, DocumentBatchRow, diagram_with_batches, missing_batches, objects_removed_from,
};
use crate::infrastructure::db::stored_time;

impl SqliteDatabase {
    /// The diagram that `statement` finds by `id_text`, one of `document_sql`'s that read a
    /// [`DiagramRow`], with every batch in its document. Without batches after the stored document it
    /// goes out as it is, unread. No lock is held meanwhile.
    pub(super) async fn read_diagram(
        &self,
        statement: &'static str,
        id_text: &str,
    ) -> Result<Option<StoredDiagram>, AppError> {
        for _ in 0..document_sql::READ_TRIES {
            let mut reader = self.readers.acquire().await.map_err(AppError::internal)?;
            let rows = read_document_rows(&mut reader, statement, id_text).await?;
            // Running the batches needs no connection, and others do.
            drop(reader);
            let Some((row, batch_rows)) = rows else {
                return Ok(None);
            };
            if let Some(diagram) = diagram_with_batches(row, batch_rows).await? {
                return Ok(Some(diagram));
            }
        }
        Err(missing_batches())
    }

    /// Tags the diagram as it is when it is read, whatever changes meanwhile (RT-07.5).
    pub(super) async fn tag_newest_document(
        &self,
        level_check: LevelCheck<'_>,
        new_version: &NewVersion,
    ) -> Result<TagOutcome, AppError> {
        let diagram_id = &new_version.diagram_id;
        // Nobody without the level makes the server run the batches.
        self.begin_checked_write(level_check, diagram_id)
            .await?
            .rollback()
            .await
            .map_err(AppError::internal)?;
        let diagram = self
            .read_diagram(document_sql::SELECT_DIAGRAM, diagram_id)
            .await?
            .ok_or_else(diagram_not_found)?;
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        sqlx::query(document_sql::TAG_READ_DOCUMENT)
            .bind(&new_version.id)
            .bind(level_check.user_id)
            .bind(&new_version.name)
            .bind(&new_version.note)
            .bind(stored_time(new_version.created_at)?)
            .bind(diagram_id)
            .bind(diagram.revision)
            .bind(&diagram.document)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(TagOutcome::Tagged {
            revision: diagram.revision,
        })
    }

    /// Tags `revision` as a version with `document`, or with the stored document when it is `None`; `None` when
    /// that one lacks batches, and then nothing is stored.
    pub(super) async fn tag_document(
        &self,
        level_check: LevelCheck<'_>,
        new_version: &NewVersion,
        revision: i64,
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
            .bind(revision)
            .bind(document)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if tagged.rows_affected() > 0 {
            transaction.commit().await.map_err(AppError::internal)?;
            return Ok(Some(TagOutcome::Tagged { revision }));
        }
        let stored_revision =
            sqlx::query_scalar::<_, i64>("SELECT revision FROM diagrams WHERE id = $1")
                .bind(&new_version.diagram_id)
                .fetch_one(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        Ok((stored_revision != revision)
            .then_some(TagOutcome::RevisionConflict { stored_revision }))
    }
}

/// The row of the diagram that `statement` finds by `id_text`, with the batches after its document.
async fn read_document_rows(
    connection: &mut SqliteConnection,
    statement: &'static str,
    id_text: &str,
) -> Result<Option<(DiagramRow, Vec<DocumentBatchRow>)>, AppError> {
    let row = sqlx::query_as::<_, DiagramRow>(statement)
        .bind(id_text)
        .fetch_optional(&mut *connection)
        .await
        .map_err(AppError::internal)?;
    let Some(row) = row else {
        return Ok(None);
    };
    let (diagram_id, revision, document_revision, ..) = &row;
    if document_revision == revision {
        return Ok(Some((row, Vec::new())));
    }
    let batch_rows =
        sqlx::query_as::<_, DocumentBatchRow>(document_sql::SELECT_BATCHES_OF_DOCUMENT)
            .bind(diagram_id)
            .bind(document_revision)
            .bind(revision)
            .fetch_all(&mut *connection)
            .await
            .map_err(AppError::internal)?;
    Ok(Some((row, batch_rows)))
}

/// What a document with only `objects_after` takes out of the diagram, with the names from before.
/// Called in the transaction that saves it, before anything is written. The stored document is read
/// only when an object with threads is not in the new one: that takes many milliseconds on a large
/// diagram, while other writes wait.
pub(super) async fn read_removed_objects(
    connection: &mut SqliteConnection,
    diagram_id: &str,
    objects_after: &HashSet<Anchor>,
) -> Result<Vec<NamedObject>, AppError> {
    let discussed_objects = read_discussed_objects(connection, diagram_id).await?;
    if discussed_objects.is_subset(objects_after) {
        return Ok(Vec::new());
    }
    for _ in 0..document_sql::READ_TRIES {
        let rows = read_document_rows(connection, document_sql::SELECT_DIAGRAM, diagram_id).await?;
        let (row, batch_rows) = rows.ok_or_else(diagram_not_found)?;
        if let Some(diagram) = diagram_with_batches(row, batch_rows).await? {
            return objects_removed_from(diagram.document, objects_after.clone()).await;
        }
    }
    Err(missing_batches())
}

/// Tags the diagram as it was at `revision`, before the batch that this transaction stores (VH-07.1).
/// `document` is that revision with every batch in it.
pub(super) async fn tag_document_before_batch(
    connection: &mut SqliteConnection,
    author_user_id: &str,
    new_version: &NewVersion,
    revision: i64,
    document: &str,
) -> Result<(), AppError> {
    sqlx::query(document_sql::TAG_DOCUMENT_BEFORE_BATCH)
        .bind(&new_version.id)
        .bind(author_user_id)
        .bind(&new_version.name)
        .bind(&new_version.note)
        .bind(stored_time(new_version.created_at)?)
        .bind(&new_version.diagram_id)
        .bind(revision)
        .bind(document)
        .execute(connection)
        .await
        .map_err(AppError::internal)?;
    Ok(())
}
