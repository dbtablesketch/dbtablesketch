//! The statements of the folder repository, the same on both databases but for the locks.

use crate::features::folders::folder::{Folder, FolderPlace};
use crate::features::folders::repository::ListedFolder;

/// The folders of one place with what the person `$1` can open in each, as [`ListedFolderRow`]s.
/// `$place` picks the folders.
macro_rules! folder_list_sql {
    ($place:literal) => {
        concat!(
            "SELECT folders.id, folders.name, COUNT(levels.diagram_id), COUNT(diagrams.id) \
             FROM folders LEFT JOIN diagrams ON diagrams.folder_id = folders.id \
             LEFT JOIN (",
            reached_levels_sql!(),
            ") AS levels ON levels.diagram_id = diagrams.id WHERE ",
            $place,
            " GROUP BY folders.id, folders.name"
        )
    };
}

const LIST_PERSONAL_FOLDERS: &str = folder_list_sql!("folders.owner_user_id = $1");

const LIST_TEAM_FOLDERS: &str = folder_list_sql!("folders.team_id = $2");

/// The list's statement for this place and the team's id it takes as `$2`, if it takes one.
pub(super) fn folder_list_statement(place: FolderPlace<'_>) -> (&'static str, Option<&str>) {
    match place {
        FolderPlace::Personal => (LIST_PERSONAL_FOLDERS, None),
        FolderPlace::Team(team_id) => (LIST_TEAM_FOLDERS, Some(team_id)),
    }
}

/// The statement that reads every folder of a place as [`FolderRow`]s, and the id it takes as `$1`.
pub(super) fn place_folders_statement<'a>(
    user_id: &'a str,
    place: FolderPlace<'a>,
) -> (&'static str, &'a str) {
    match place {
        FolderPlace::Personal => (
            "SELECT id, name FROM folders WHERE owner_user_id = $1",
            user_id,
        ),
        FolderPlace::Team(team_id) => ("SELECT id, name FROM folders WHERE team_id = $1", team_id),
    }
}

/// The team and the owner of a folder in this place: exactly one of the two.
pub(super) fn folder_place_columns<'a>(
    user_id: &'a str,
    place: FolderPlace<'a>,
) -> (Option<&'a str>, Option<&'a str>) {
    match place {
        FolderPlace::Personal => (None, Some(user_id)),
        FolderPlace::Team(team_id) => (Some(team_id), None),
    }
}

pub(super) const INSERT_FOLDER: &str =
    "INSERT INTO folders (id, team_id, owner_user_id, name) VALUES ($1, $2, $3, $4)";

pub(super) const UPDATE_FOLDER_NAME: &str = "UPDATE folders SET name = $1 WHERE id = $2";

/// Deletes the folder `$1`; its diagrams lose it by `ON DELETE SET NULL`.
pub(super) const DELETE_FOLDER: &str = "DELETE FROM folders WHERE id = $1";

macro_rules! folder_beside_diagram_sql {
    ($row_lock:literal) => {
        concat!(
            "SELECT folders.id FROM folders JOIN diagrams \
             ON diagrams.team_id = folders.team_id \
             OR diagrams.owner_user_id = folders.owner_user_id \
             WHERE folders.id = $1 AND diagrams.id = $2",
            $row_lock
        )
    };
}

/// The folder `$1` when it is in the place of the diagram `$2`, no row otherwise.
pub(super) const SELECT_FOLDER_BESIDE_DIAGRAM: &str = folder_beside_diagram_sql!("");

/// The same in PostgreSQL, where the folder then stays until the transaction ends.
pub(super) const SELECT_FOLDER_BESIDE_DIAGRAM_LOCKING: &str =
    folder_beside_diagram_sql!(" FOR SHARE OF folders");

/// Puts the diagram `$2` into the folder `$1`, `NULL` for none. It is no save, so the revision and
/// `updated_at` stay (DM-02.3).
pub(super) const UPDATE_DIAGRAM_FOLDER: &str = "UPDATE diagrams SET folder_id = $1 WHERE id = $2";

/// A folder's id and name.
pub(super) type FolderRow = (String, String);

/// A folder's id and name, how many of its diagrams the person can open and how many it has.
pub(super) type ListedFolderRow = (String, String, i64, i64);

pub(super) fn folders(rows: Vec<FolderRow>) -> Vec<Folder> {
    rows.into_iter()
        .map(|(id, name)| Folder { id, name })
        .collect()
}

pub(super) fn listed_folders(rows: Vec<ListedFolderRow>) -> Vec<ListedFolder> {
    rows.into_iter()
        .map(
            |(id, name, diagram_count, whole_diagram_count)| ListedFolder {
                folder: Folder { id, name },
                diagram_count,
                has_other_diagrams: whole_diagram_count > diagram_count,
            },
        )
        .collect()
}
