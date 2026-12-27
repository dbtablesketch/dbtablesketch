//! The discussions in SQLite.

use async_trait::async_trait;
use sqlx::SqliteConnection;

use super::SqliteDatabase;
use crate::error::AppError;
use crate::features::access::level::LevelCheck;
use crate::features::discussions::repository::{
    DiscussionRepository, NewMessage, NewThread, StoredMessage, StoredThread,
};
use crate::features::discussions::service::thread_not_found;
use crate::infrastructure::db::discussion_sql::{
    self, KnownMessageRow, KnownThreadRow, MessageRow, ThreadRow, insert_error,
    is_message_sent_again, is_thread_sent_again, stored_message, stored_thread,
};
use crate::infrastructure::db::stored_time;

#[async_trait]
impl DiscussionRepository for SqliteDatabase {
    async fn start_thread(
        &self,
        level_check: LevelCheck<'_>,
        new_thread: NewThread,
    ) -> Result<StoredThread, AppError> {
        let user_id = level_check.user_id;
        let diagram_id = &new_thread.diagram_id;
        let first_message = &new_thread.first_message;
        // From here until the end writes on this diagram wait, so what is read below stays true.
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        let known_thread = find_known_thread(&mut transaction, &new_thread.id).await?;
        let known_message = find_known_message(&mut transaction, &first_message.id).await?;
        let is_sent_again = is_thread_sent_again(
            known_thread,
            known_message,
            diagram_id,
            &new_thread.id,
            user_id,
        )?;
        if !is_sent_again {
            if !new_thread.is_anchor_in_diagram {
                return Err(AppError::AnchorNotFound);
            }
            let stored_at_count = raise_count(&mut transaction, diagram_id).await?;
            sqlx::query(discussion_sql::INSERT_THREAD)
                .bind(&new_thread.id)
                .bind(diagram_id)
                .bind(new_thread.anchor.kind())
                .bind(new_thread.anchor.object_id())
                .bind(user_id)
                .bind(stored_time(first_message.created_at)?)
                .bind(stored_at_count)
                .execute(&mut *transaction)
                .await
                .map_err(insert_error)?;
            insert_message(
                &mut transaction,
                &new_thread.id,
                1,
                user_id,
                first_message,
                stored_at_count,
            )
            .await?;
        }
        let message = read_message(&mut transaction, &first_message.id).await?;
        let thread_row = sqlx::query_as::<_, ThreadRow>(discussion_sql::SELECT_THREAD)
            .bind(&new_thread.id)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let thread = stored_thread(thread_row, vec![message])?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(thread)
    }

    async fn add_message(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        new_message: NewMessage,
    ) -> Result<StoredMessage, AppError> {
        let user_id = level_check.user_id;
        // From here until the end writes on this diagram wait, so what is read below stays true.
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        let is_in_diagram = find_known_thread(&mut transaction, thread_id)
            .await?
            .is_some_and(|(known_diagram_id, _)| known_diagram_id == diagram_id);
        if !is_in_diagram {
            return Err(thread_not_found());
        }
        let known_message = find_known_message(&mut transaction, &new_message.id).await?;
        if !is_message_sent_again(known_message, thread_id, user_id)? {
            let stored_at_count = raise_count(&mut transaction, diagram_id).await?;
            let number = sqlx::query_scalar::<_, i64>(discussion_sql::TAKE_NEXT_NUMBER)
                .bind(thread_id)
                .bind(stored_at_count)
                .fetch_one(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
            insert_message(
                &mut transaction,
                thread_id,
                number,
                user_id,
                &new_message,
                stored_at_count,
            )
            .await?;
        }
        let message = read_message(&mut transaction, &new_message.id).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(message)
    }
}

async fn find_known_thread(
    connection: &mut SqliteConnection,
    thread_id: &str,
) -> Result<Option<KnownThreadRow>, AppError> {
    sqlx::query_as::<_, KnownThreadRow>(discussion_sql::SELECT_KNOWN_THREAD)
        .bind(thread_id)
        .fetch_optional(connection)
        .await
        .map_err(AppError::internal)
}

async fn find_known_message(
    connection: &mut SqliteConnection,
    message_id: &str,
) -> Result<Option<KnownMessageRow>, AppError> {
    sqlx::query_as::<_, KnownMessageRow>(discussion_sql::SELECT_KNOWN_MESSAGE)
        .bind(message_id)
        .fetch_optional(connection)
        .await
        .map_err(AppError::internal)
}

/// Counts one more write in the diagram's discussions and answers the new count.
async fn raise_count(connection: &mut SqliteConnection, diagram_id: &str) -> Result<i64, AppError> {
    sqlx::query_scalar::<_, i64>(discussion_sql::RAISE_COUNT)
        .bind(diagram_id)
        .fetch_one(connection)
        .await
        .map_err(AppError::internal)
}

async fn insert_message(
    connection: &mut SqliteConnection,
    thread_id: &str,
    number: i64,
    author_user_id: &str,
    new_message: &NewMessage,
    stored_at_count: i64,
) -> Result<(), AppError> {
    sqlx::query(discussion_sql::INSERT_MESSAGE)
        .bind(&new_message.id)
        .bind(thread_id)
        .bind(number)
        .bind(author_user_id)
        .bind(&new_message.text)
        .bind(stored_time(new_message.created_at)?)
        .bind(stored_at_count)
        .execute(connection)
        .await
        .map_err(insert_error)?;
    Ok(())
}

async fn read_message(
    connection: &mut SqliteConnection,
    message_id: &str,
) -> Result<StoredMessage, AppError> {
    let row = sqlx::query_as::<_, MessageRow>(discussion_sql::SELECT_MESSAGE)
        .bind(message_id)
        .fetch_one(connection)
        .await
        .map_err(AppError::internal)?;
    stored_message(row)
}
