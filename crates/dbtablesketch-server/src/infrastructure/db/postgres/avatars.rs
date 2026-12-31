//! The photos in PostgreSQL.

use async_trait::async_trait;

use super::PostgresDatabase;
use crate::error::AppError;
use crate::features::avatars::avatar_id::AvatarId;
use crate::features::avatars::repository::AvatarRepository;
use crate::infrastructure::db::avatar_sql;

#[async_trait]
impl AvatarRepository for PostgresDatabase {
    async fn save_avatar(
        &self,
        user_id: &str,
        avatar_id: &AvatarId,
        image: Vec<u8>,
    ) -> Result<(), AppError> {
        sqlx::query(avatar_sql::SAVE_AVATAR)
            .bind(user_id)
            .bind(avatar_id.as_str())
            .bind(image)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn delete_avatar(&self, user_id: &str) -> Result<(), AppError> {
        sqlx::query(avatar_sql::DELETE_AVATAR)
            .bind(user_id)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn find_avatar(&self, avatar_id: &AvatarId) -> Result<Option<Vec<u8>>, AppError> {
        sqlx::query_scalar::<_, Vec<u8>>(avatar_sql::SELECT_AVATAR)
            .bind(avatar_id.as_str())
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)
    }
}
