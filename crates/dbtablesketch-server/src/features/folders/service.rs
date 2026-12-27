//! The rules of folders (DM-02): a person runs those of their own diagrams, every member of a team
//! those of the team, and who can change a diagram puts it into one.

use std::sync::Arc;

use axum::extract::FromRef;

use super::folder::{Folder, FolderPlace};
use super::repository::{FolderRepository, ListedFolder};
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::accounts::repository::User;
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::teams::service::{TeamService, checked_name};
use crate::state::AppState;

/// Runs folders for the signed-in user, with the ports it needs.
#[derive(Clone)]
pub struct FolderService {
    folders: Arc<dyn FolderRepository>,
    teams: TeamService,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for FolderService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            folders: state.folders.clone(),
            teams: TeamService::from_ref(state),
            clock: state.clock.clone(),
        }
    }
}

impl FolderService {
    /// The folders of a place by name. Each counts only the diagrams the user can open (DM-02.5),
    /// but every member sees every folder of the team (row B1).
    pub async fn list(
        &self,
        user: &User,
        place: FolderPlace<'_>,
    ) -> Result<Vec<ListedFolder>, AppError> {
        if let FolderPlace::Team(team_id) = place {
            self.teams.find(user, team_id).await?;
        }
        let mut folders = self.folders.list_folders(&user.id, place).await?;
        folders.sort_by_cached_key(|listed| {
            (listed.folder.name.to_lowercase(), listed.folder.id.clone())
        });
        Ok(folders)
    }

    /// Makes an empty folder (DM-02.1). The name is checked before the storage is asked, here and in
    /// [`FolderService::rename`].
    pub async fn create(
        &self,
        user: &User,
        place: FolderPlace<'_>,
        name: &str,
    ) -> Result<Folder, AppError> {
        let new_folder = Folder {
            id: uuid_v7_at(self.clock.now()),
            name: checked_name(name)?,
        };
        self.folders
            .create_folder(&user.id, place, &new_folder)
            .await?;
        Ok(new_folder)
    }

    /// Gives a folder another name.
    pub async fn rename(
        &self,
        user: &User,
        place: FolderPlace<'_>,
        folder_id: &str,
        name: &str,
    ) -> Result<Folder, AppError> {
        let renamed_folder = Folder {
            id: folder_id.to_owned(),
            name: checked_name(name)?,
        };
        self.folders
            .rename_folder(&user.id, place, &renamed_folder)
            .await?;
        Ok(renamed_folder)
    }

    /// Deletes a folder and none of its diagrams (DM-02.6).
    pub async fn delete(
        &self,
        user: &User,
        place: FolderPlace<'_>,
        folder_id: &str,
    ) -> Result<(), AppError> {
        self.folders.delete_folder(&user.id, place, folder_id).await
    }

    /// Puts a diagram into a folder of its place, `None` for no folder (DM-02.3).
    pub async fn put_diagram(
        &self,
        user: &User,
        diagram_id: &str,
        folder_id: Option<&str>,
    ) -> Result<(), AppError> {
        self.folders
            .set_diagram_folder(
                LevelCheck::new(&user.id, AccessLevel::Edit),
                diagram_id,
                folder_id,
            )
            .await
    }
}
