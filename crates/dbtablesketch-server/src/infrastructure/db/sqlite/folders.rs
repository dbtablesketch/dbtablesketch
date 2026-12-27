//! Folders in SQLite.

use async_trait::async_trait;
use sqlx::{Sqlite, Transaction};

use super::SqliteDatabase;
use crate::error::AppError;
use crate::features::access::level::LevelCheck;
use crate::features::folders::folder::{
    Folder, FolderPlace, find_folder, require_free_folder_name,
};
use crate::features::folders::repository::{FolderRepository, ListedFolder};
use crate::features::teams::role::{RoleCheck, TeamRole};
use crate::infrastructure::db::folder_sql::{
    self, FolderRow, ListedFolderRow, folder_list_statement, folder_place_columns, folders,
    listed_folders, place_folders_statement,
};

impl SqliteDatabase {
    /// Starts a write on the folders of a place, refused as [`RoleCheck::judge`] does outside the
    /// team, and reads them all. The one writer connection belongs to this transaction until it ends.
    async fn begin_folder_write(
        &self,
        user_id: &str,
        place: FolderPlace<'_>,
    ) -> Result<(Transaction<'static, Sqlite>, Vec<Folder>), AppError> {
        let mut transaction = match place {
            FolderPlace::Personal => self.writer.begin().await.map_err(AppError::internal)?,
            FolderPlace::Team(team_id) => {
                let role_check = RoleCheck::new(user_id, TeamRole::Member);
                self.begin_checked_team_write(role_check, team_id).await?.0
            }
        };
        let (statement, place_id) = place_folders_statement(user_id, place);
        let rows = sqlx::query_as::<_, FolderRow>(statement)
            .bind(place_id)
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        Ok((transaction, folders(rows)))
    }
}

#[async_trait]
impl FolderRepository for SqliteDatabase {
    async fn list_folders(
        &self,
        user_id: &str,
        place: FolderPlace<'_>,
    ) -> Result<Vec<ListedFolder>, AppError> {
        let (statement, team_id) = folder_list_statement(place);
        let mut query = sqlx::query_as::<_, ListedFolderRow>(statement).bind(user_id);
        if let Some(team_id) = team_id {
            query = query.bind(team_id);
        }
        let rows = query
            .fetch_all(&self.readers)
            .await
            .map_err(AppError::internal)?;
        Ok(listed_folders(rows))
    }

    async fn create_folder(
        &self,
        user_id: &str,
        place: FolderPlace<'_>,
        new_folder: &Folder,
    ) -> Result<(), AppError> {
        let (mut transaction, folders) = self.begin_folder_write(user_id, place).await?;
        require_free_folder_name(&folders, None, &new_folder.name)?;
        let (team_id, owner_user_id) = folder_place_columns(user_id, place);
        sqlx::query(folder_sql::INSERT_FOLDER)
            .bind(&new_folder.id)
            .bind(team_id)
            .bind(owner_user_id)
            .bind(&new_folder.name)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn rename_folder(
        &self,
        user_id: &str,
        place: FolderPlace<'_>,
        renamed_folder: &Folder,
    ) -> Result<(), AppError> {
        let (mut transaction, folders) = self.begin_folder_write(user_id, place).await?;
        find_folder(&folders, &renamed_folder.id)?;
        require_free_folder_name(&folders, Some(&renamed_folder.id), &renamed_folder.name)?;
        sqlx::query(folder_sql::UPDATE_FOLDER_NAME)
            .bind(&renamed_folder.name)
            .bind(&renamed_folder.id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn delete_folder(
        &self,
        user_id: &str,
        place: FolderPlace<'_>,
        folder_id: &str,
    ) -> Result<(), AppError> {
        let (mut transaction, folders) = self.begin_folder_write(user_id, place).await?;
        find_folder(&folders, folder_id)?;
        sqlx::query(folder_sql::DELETE_FOLDER)
            .bind(folder_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn set_diagram_folder(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        folder_id: Option<&str>,
    ) -> Result<(), AppError> {
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        if let Some(folder_id) = folder_id {
            sqlx::query_scalar::<_, String>(folder_sql::SELECT_FOLDER_BESIDE_DIAGRAM)
                .bind(folder_id)
                .bind(diagram_id)
                .fetch_optional(&mut *transaction)
                .await
                .map_err(AppError::internal)?
                .ok_or(AppError::FolderNotFound)?;
        }
        sqlx::query(folder_sql::UPDATE_DIAGRAM_FOLDER)
            .bind(folder_id)
            .bind(diagram_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }
}
