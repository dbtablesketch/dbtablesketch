//! People's choices about notifications in SQLite.

use async_trait::async_trait;

use super::SqliteDatabase;
use crate::error::AppError;
use crate::features::notifications::repository::{NotificationRecipient, NotificationRepository};
use crate::infrastructure::db::notification_sql;

#[async_trait]
impl NotificationRepository for SqliteDatabase {
    async fn read_choices(&self, user_id: &str) -> Result<Vec<(String, bool)>, AppError> {
        sqlx::query_as::<_, (String, bool)>(notification_sql::SELECT_CHOICES)
            .bind(user_id)
            .fetch_all(&self.readers)
            .await
            .map_err(AppError::internal)
    }

    async fn store_choices(
        &self,
        user_id: &str,
        choices: &[(&'static str, bool)],
    ) -> Result<bool, AppError> {
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
        for (kind_name, is_on) in choices {
            let stored = sqlx::query(notification_sql::STORE_CHOICE)
                .bind(user_id)
                .bind(*kind_name)
                .bind(*is_on)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
            if stored.rows_affected() == 0 {
                return Ok(false);
            }
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
    }

    async fn find_recipient(
        &self,
        user_id: &str,
        kind_name: &str,
    ) -> Result<Option<NotificationRecipient>, AppError> {
        let row = sqlx::query_as::<_, (String, Option<bool>)>(notification_sql::SELECT_RECIPIENT)
            .bind(user_id)
            .bind(kind_name)
            .fetch_optional(&self.readers)
            .await
            .map_err(AppError::internal)?;
        Ok(row.map(|(email, choice)| NotificationRecipient { email, choice }))
    }

    async fn find_user_name(&self, user_id: &str) -> Result<Option<String>, AppError> {
        sqlx::query_scalar::<_, String>(notification_sql::SELECT_USER_NAME)
            .bind(user_id)
            .fetch_optional(&self.readers)
            .await
            .map_err(AppError::internal)
    }

    async fn find_diagram_name(&self, diagram_id: &str) -> Result<Option<String>, AppError> {
        sqlx::query_scalar::<_, String>(notification_sql::SELECT_DIAGRAM_NAME)
            .bind(diagram_id)
            .fetch_optional(&self.readers)
            .await
            .map_err(AppError::internal)
    }
}
