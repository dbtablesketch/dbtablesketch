//! The port folders are stored behind.

use async_trait::async_trait;

use super::folder::{Folder, FolderPlace};
use crate::error::AppError;
use crate::features::access::level::LevelCheck;

/// A folder as the list of its place has it for one person.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ListedFolder {
    /// The folder.
    pub folder: Folder,
    /// How many of its diagrams the person can open (DM-02.5).
    pub diagram_count: i64,
    /// Whether it also holds diagrams the person cannot open.
    pub has_other_diagrams: bool,
}

/// Where folders are stored. Every write on the folders of a team is refused to whoever is not in it,
/// as [`crate::features::teams::role::RoleCheck::judge`] does (row B2). It holds the place locked, so
/// it never misses another folder made or renamed at the same moment.
#[async_trait]
pub trait FolderRepository: Send + Sync {
    /// The folders of a place, in no order, with what the person can open in each. Whether they are
    /// in the team was asked before.
    async fn list_folders(
        &self,
        user_id: &str,
        place: FolderPlace<'_>,
    ) -> Result<Vec<ListedFolder>, AppError>;

    /// Stores a new folder, refused when its name is taken in the place.
    async fn create_folder(
        &self,
        user_id: &str,
        place: FolderPlace<'_>,
        new_folder: &Folder,
    ) -> Result<(), AppError>;

    /// Gives a folder of the place another name; 404 for no folder of it, 409 for a taken name.
    async fn rename_folder(
        &self,
        user_id: &str,
        place: FolderPlace<'_>,
        renamed_folder: &Folder,
    ) -> Result<(), AppError>;

    /// Deletes a folder of the place, 404 for none of it. Its diagrams stay in the place without a
    /// folder.
    async fn delete_folder(
        &self,
        user_id: &str,
        place: FolderPlace<'_>,
        folder_id: &str,
    ) -> Result<(), AppError>;

    /// Puts the diagram into a folder of its own place, or into none (row A3), and leaves its
    /// revision and `updated_at` as they are. After the refusals of [`LevelCheck::judge`], a folder
    /// that is not in the diagram's place answers [`AppError::FolderNotFound`].
    async fn set_diagram_folder(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        folder_id: Option<&str>,
    ) -> Result<(), AppError>;
}
