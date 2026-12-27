//! The folder endpoints' wire shapes.

use serde::{Deserialize, Deserializer, Serialize};

use super::folder::Folder;
use super::repository::ListedFolder;

/// The body that makes or renames a folder (DM-02.1). A missing name counts as empty.
#[derive(Debug, Deserialize)]
pub struct FolderNameRequest {
    /// The folder's name.
    #[serde(default)]
    pub name: String,
}

/// The body of `PUT /api/diagrams/{diagram_id}/folder` (DM-02.3).
#[derive(Debug, Deserialize)]
pub struct DiagramFolderRequest {
    /// The folder the diagram goes into, `null` for none. A missing field is refused, so a request
    /// that forgot it takes no diagram out of its folder.
    #[serde(deserialize_with = "required_option")]
    pub folder_id: Option<String>,
}

/// Reads a field that may be `null` but has to be there: serde asks for one with a function of its
/// own.
fn required_option<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Option<String>, D::Error> {
    Option::deserialize(deserializer)
}

/// A folder, as the endpoints that make and rename one answer it.
#[derive(Debug, Serialize)]
pub struct FolderBody {
    /// The folder's id.
    pub id: String,
    /// The folder's name.
    pub name: String,
}

impl From<Folder> for FolderBody {
    fn from(folder: Folder) -> Self {
        Self {
            id: folder.id,
            name: folder.name,
        }
    }
}

/// A folder of the list, with what the person asking can open in it (DM-02.5).
#[derive(Debug, Serialize)]
pub struct ListedFolderBody {
    /// The folder.
    #[serde(flatten)]
    pub folder: FolderBody,
    /// How many of its diagrams the person can open.
    pub diagram_count: i64,
    /// Whether it also holds diagrams they cannot open, never how many.
    pub has_other_diagrams: bool,
}

impl From<ListedFolder> for ListedFolderBody {
    fn from(listed_folder: ListedFolder) -> Self {
        Self {
            folder: listed_folder.folder.into(),
            diagram_count: listed_folder.diagram_count,
            has_other_diagrams: listed_folder.has_other_diagrams,
        }
    }
}
