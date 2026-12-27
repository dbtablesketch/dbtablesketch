//! A folder and the rules about it (DM-02.1). They are pure, and each write judges them in its own
//! transaction, with the folder's place locked.

use crate::error::AppError;

/// The message a missing folder answers with; a folder of another place answers the same.
pub const FOLDER_NOT_FOUND_MESSAGE: &str = "No folder here has this id.";

/// A folder, without the diagrams in it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Folder {
    /// The folder's id.
    pub id: String,
    /// The folder's name.
    pub name: String,
}

/// Whose folders a request is about.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FolderPlace<'a> {
    /// The folders of the person asking, for their own diagrams.
    Personal,
    /// The folders of the team with this id.
    Team(&'a str),
}

/// The folder with this id among those of its place, else 404 `not_found`.
pub fn find_folder<'a>(folders: &'a [Folder], folder_id: &str) -> Result<&'a Folder, AppError> {
    folders
        .iter()
        .find(|folder| folder.id == folder_id)
        .ok_or_else(|| AppError::NotFound {
            message: FOLDER_NOT_FOUND_MESSAGE.to_owned(),
        })
}

/// Refuses a name another folder of the place has, without regard to case (DM-02.1). Compared here,
/// since SQLite folds only the letters of ASCII.
pub fn require_free_folder_name(
    folders: &[Folder],
    renamed_folder_id: Option<&str>,
    name: &str,
) -> Result<(), AppError> {
    let lowercase_name = name.to_lowercase();
    let is_taken = folders.iter().any(|folder| {
        Some(folder.id.as_str()) != renamed_folder_id
            && folder.name.to_lowercase() == lowercase_name
    });
    if is_taken {
        return Err(AppError::FolderNameTaken);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: DM-02.1
    #[test]
    fn dm_02_1_a_name_is_taken_without_regard_to_case_except_by_the_folder_itself() {
        let folders = [
            Folder {
                id: "drafts".to_owned(),
                name: "Drafts".to_owned(),
            },
            Folder {
                id: "overviews".to_owned(),
                name: "Übersicht".to_owned(),
            },
        ];
        for taken_name in ["drafts", "übersicht", "ÜBERSICHT"] {
            assert!(
                matches!(
                    require_free_folder_name(&folders, None, taken_name),
                    Err(AppError::FolderNameTaken)
                ),
                "{taken_name}"
            );
        }
        assert!(require_free_folder_name(&folders, Some("overviews"), "ÜBERSICHT").is_ok());
        assert!(matches!(
            require_free_folder_name(&folders, Some("overviews"), "DRAFTS"),
            Err(AppError::FolderNameTaken)
        ));
        assert!(require_free_folder_name(&folders, None, "Archive").is_ok());
    }
}
