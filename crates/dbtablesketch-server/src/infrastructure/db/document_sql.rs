//! The statements of `diagram_documents`, the same on both databases, and the one way to a document
//! that has every batch in it. The stored document can be older than its diagram (RT-07.3),
//! so no other file reads the column: each adapter does it in its `documents.rs`.

use std::collections::HashSet;

use dbtablesketch_core::file_format::read_document;

use super::{diagram_access, read_time};
use crate::error::AppError;
use crate::features::diagrams::repository::StoredDiagram;
use crate::features::discussions::anchor::{Anchor, NamedObject, named_objects, names_of_removed};
use crate::features::live::repository::BatchContent;
use crate::features::live::stored_document::run_stored_batches;

/// How often a document is read again when batches after it are missing: they were written into the
/// stored document between the two queries.
pub(super) const READ_TRIES: usize = 5;

/// The columns of [`DiagramRow`] of the diagram `$1`.
pub(super) const SELECT_DIAGRAM: &str = "SELECT diagrams.id, diagrams.revision, \
     diagram_documents.revision, diagram_documents.document, diagrams.updated_at, \
     diagrams.visibility, diagrams.share_id FROM diagrams \
     JOIN diagram_documents ON diagram_documents.diagram_id = diagrams.id WHERE diagrams.id = $1";

/// The columns of [`DiagramRow`] of the public diagram that the share id `$1` opens.
pub(super) const SELECT_SHARED_DIAGRAM: &str = "SELECT diagrams.id, diagrams.revision, \
     diagram_documents.revision, diagram_documents.document, diagrams.updated_at, \
     diagrams.visibility, diagrams.share_id FROM diagrams \
     JOIN diagram_documents ON diagram_documents.diagram_id = diagrams.id \
     WHERE diagrams.share_id = $1 AND diagrams.visibility = 'public'";

/// Stores the document `$2` of the new diagram `$1`.
pub(super) const INSERT_DOCUMENT: &str =
    "INSERT INTO diagram_documents (diagram_id, revision, document) VALUES ($1, 1, $2)";

/// Stores the document `$1` of the revision `$2` of the diagram `$3`, which was saved as a whole.
pub(super) const REPLACE_DOCUMENT: &str =
    "UPDATE diagram_documents SET document = $1, revision = $2 WHERE diagram_id = $3";

/// Tags the revision `$7` of the diagram `$6` as the version `$1` by `$2` with the name `$3`, the
/// note `$4` and the time `$5`. Its document is `$8`, or the stored one when `$8` is null, but only
/// while no batch is missing in that.
pub(super) const TAG_DOCUMENT: &str = "INSERT INTO diagram_versions \
     (id, diagram_id, author_user_id, name, note, revision, document, created_at) \
     SELECT $1, diagrams.id, $2, $3, $4, diagrams.revision, \
     COALESCE($8, diagram_documents.document), $5 FROM diagrams \
     JOIN diagram_documents ON diagram_documents.diagram_id = diagrams.id \
     WHERE diagrams.id = $6 AND diagrams.revision = $7 \
     AND ($8 IS NOT NULL OR diagram_documents.revision = diagrams.revision)";

/// Tags the document `$8` of the revision `$7` of the diagram `$6` as in [`TAG_DOCUMENT`], also when
/// the diagram has changed since it was read.
pub(super) const TAG_READ_DOCUMENT: &str = "INSERT INTO diagram_versions \
     (id, diagram_id, author_user_id, name, note, revision, document, created_at) \
     VALUES ($1, $6, $2, $3, $4, $7, $8, $5)";

/// Tags the revision `$7` of the diagram `$6` as in [`TAG_DOCUMENT`], from which the diagram is just being
/// moved on. Its document is the stored one while that is of this revision, so the version is byte for
/// byte what the diagram was read as, and else `$8`, which has the batches after it.
pub(super) const TAG_DOCUMENT_BEFORE_BATCH: &str = "INSERT INTO diagram_versions \
     (id, diagram_id, author_user_id, name, note, revision, document, created_at) \
     SELECT $1, diagram_documents.diagram_id, $2, $3, $4, $7, \
     CASE WHEN diagram_documents.revision = $7 THEN diagram_documents.document ELSE $8 END, $5 \
     FROM diagram_documents WHERE diagram_documents.diagram_id = $6";

/// The `revision` and `batch` of the batches of the diagram `$1` after the revision `$2`, up to `$3`.
pub(super) const SELECT_BATCHES_OF_DOCUMENT: &str = "SELECT revision, batch FROM diagram_batches \
     WHERE diagram_id = $1 AND revision > $2 AND revision <= $3 ORDER BY revision";

/// A diagram as [`SELECT_DIAGRAM`] reads it: `id`, `revision`, the revision of its document,
/// `document`, `updated_at`, `visibility` and `share_id`.
pub(super) type DiagramRow = (String, i64, i64, String, String, String, Option<String>);

/// A batch as [`SELECT_BATCHES_OF_DOCUMENT`] reads it: `revision` and `batch`.
pub(super) type DocumentBatchRow = (i64, String);

/// The diagram of a row whose document has every batch in it.
pub(super) fn stored_diagram(
    (id, revision, document_revision, document, updated_at, visibility, share_id): DiagramRow,
) -> Result<StoredDiagram, AppError> {
    Ok(StoredDiagram {
        id,
        revision,
        document_revision,
        document,
        updated_at: read_time(&updated_at)?,
        access: diagram_access(&visibility, share_id)?,
    })
}

/// The diagram of a row with the batches after its document run on it, away from the threads that
/// answer requests. Without batches after its document it goes out as it is, unread. `None` when a
/// batch is missing.
pub(super) async fn diagram_with_batches(
    row: DiagramRow,
    batch_rows: Vec<DocumentBatchRow>,
) -> Result<Option<StoredDiagram>, AppError> {
    let (_, revision, document_revision, ..) = &row;
    if document_revision == revision {
        return stored_diagram(row).map(Some);
    }
    let (id, revision, document_revision, document, updated_at, visibility, share_id) = row;
    let is_complete = batch_rows
        .iter()
        .map(|(batch_revision, _)| *batch_revision)
        .eq(document_revision + 1..=revision);
    if !is_complete {
        return Ok(None);
    }
    let run = move || {
        let batches = batch_rows
            .iter()
            .map(|(_, batch)| serde_json::from_str(batch))
            .collect::<Result<Vec<BatchContent>, _>>()
            .map_err(|_| AppError::internal("a stored batch is not readable"))?;
        let live_document = run_stored_batches(&document, document_revision, &batches)?;
        Ok::<_, AppError>(live_document.to_json())
    };
    let document = tokio::task::spawn_blocking(run)
        .await
        .map_err(AppError::internal)??;
    let row = (
        id,
        revision,
        document_revision,
        document,
        updated_at,
        visibility,
        share_id,
    );
    stored_diagram(row).map(Some)
}

/// The objects of this document that are not among `objects_after`, with their names. It is read away
/// from the threads that answer requests.
pub(super) async fn objects_removed_from(
    document: String,
    objects_after: HashSet<Anchor>,
) -> Result<Vec<NamedObject>, AppError> {
    let read = move || {
        let read = read_document(document.as_bytes())
            .map_err(|_| AppError::internal("a stored document is not readable"))?;
        Ok(names_of_removed(
            named_objects(&read.diagram),
            &objects_after,
        ))
    };
    tokio::task::spawn_blocking(read)
        .await
        .map_err(AppError::internal)?
}

/// The error when the batches after a stored document stay missing.
pub(super) fn missing_batches() -> AppError {
    AppError::internal("the batches after a stored document are missing")
}

#[cfg(test)]
mod tests {
    use std::path::{Path, PathBuf};

    /// The one file that may read the column.
    const THIS_FILE: &str = "infrastructure/db/document_sql.rs";

    /// Other tables with a column `document`, whose rows never change.
    const OTHER_DOCUMENT_COLUMNS: [&str; 2] =
        ["diagram_versions.document", "snapshot_documents.document"];

    /// The string literals of a Rust source, line continuations joined and comments left out. The
    /// server's sources have no raw strings.
    fn string_literals(source: &str) -> Vec<String> {
        let mut literals = Vec::new();
        let mut rest = source;
        while let Some(position) = rest.find(['"', '/', '\'']) {
            let found = &rest[position..];
            if found.starts_with("//") {
                rest = found.find('\n').map_or("", |end| &found[end..]);
            } else if let Some(after) = found
                .strip_prefix("'\"'")
                .or_else(|| found.strip_prefix("'\\\"'"))
            {
                rest = after;
            } else if let Some(text) = found.strip_prefix('"') {
                let mut literal = String::new();
                let mut characters = text.char_indices();
                let mut end = text.len();
                while let Some((index, character)) = characters.next() {
                    match character {
                        '"' => {
                            end = index + 1;
                            break;
                        }
                        '\\' => {
                            characters.next();
                            literal.push(' ');
                        }
                        character => literal.push(character),
                    }
                }
                literals.push(literal);
                rest = &text[end..];
            } else {
                rest = &found[1..];
            }
        }
        literals
    }

    /// Whether a statement answers or copies the column `document` of `diagram_documents`.
    fn reads_diagram_document(sql: &str) -> bool {
        let is_name_character =
            |character: char| character.is_ascii_alphanumeric() || "_.*".contains(character);
        let words: Vec<&str> = sql
            .split(|character| !is_name_character(character))
            .filter(|word| !word.is_empty())
            .collect();
        let is_about_documents = words.windows(2).any(|pair| {
            ["FROM", "JOIN", "UPDATE"].contains(&pair[0]) && pair[1] == "diagram_documents"
        });
        let is_document = |word: &str| {
            word == "document"
                || word.ends_with(".*")
                || (word.ends_with(".document") && !OTHER_DOCUMENT_COLUMNS.contains(&word))
        };
        let Some(first_read) = words
            .iter()
            .position(|word| ["SELECT", "RETURNING"].contains(word))
        else {
            return false;
        };
        let reads_every_column = words
            .windows(2)
            .any(|pair| ["SELECT", "RETURNING"].contains(&pair[0]) && pair[1] == "*");
        is_about_documents
            && (reads_every_column || words[first_read..].iter().any(|word| is_document(word)))
    }

    fn rust_files(folder: &Path, files: &mut Vec<PathBuf>) {
        for entry in std::fs::read_dir(folder).expect("the folder is readable") {
            let path = entry.expect("a folder entry").path();
            if path.is_dir() {
                rust_files(&path, files);
            } else if path.extension().is_some_and(|extension| extension == "rs") {
                files.push(path);
            }
        }
    }

    // AC: RT-07.3
    #[test]
    fn only_this_file_reads_the_stored_document_of_a_diagram() {
        let sources = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
        let mut files = Vec::new();
        rust_files(&sources, &mut files);
        let mut own_statements = 0;
        for file in files {
            let source = std::fs::read_to_string(&file).expect("the file is readable");
            let is_this_file = file.ends_with(THIS_FILE);
            // The examples of the next test are no statements.
            let source = match source.split_once("\n#[cfg(test)]\n") {
                Some((code, _)) if is_this_file => code.to_owned(),
                _ => source,
            };
            for literal in string_literals(&source) {
                if !reads_diagram_document(&literal) {
                    continue;
                }
                assert!(
                    is_this_file,
                    "{} reads diagram_documents.document, which can lack batches: use read_diagram\n{literal}",
                    file.display()
                );
                own_statements += 1;
            }
        }
        assert_eq!(own_statements, 4, "the statements of this file are found");
    }

    #[test]
    fn a_statement_that_reads_the_document_is_told_from_the_others() {
        for sql in [
            "SELECT revision, document FROM diagram_documents WHERE diagram_id = $1",
            "SELECT * FROM diagram_documents",
            "SELECT diagram_documents.* FROM diagram_documents",
            "SELECT d.document FROM diagram_documents AS d",
            "SELECT diagrams.name, d.document FROM diagrams JOIN diagram_documents AS d ON TRUE",
            "UPDATE diagram_documents SET revision = $1 RETURNING document",
            "INSERT INTO copies (text) SELECT document FROM diagram_documents",
        ] {
            assert!(reads_diagram_document(sql), "{sql}");
        }
        for sql in [
            "SELECT revision FROM diagram_documents",
            "SELECT COUNT(*) FROM diagram_documents",
            "UPDATE diagram_documents SET document = $1 WHERE diagram_id = $2 RETURNING revision",
            "SELECT diagram_versions.document FROM diagram_versions \
             JOIN diagram_documents ON TRUE",
            "INSERT INTO diagram_documents (diagram_id, document) VALUES ($1, $2)",
        ] {
            assert!(!reads_diagram_document(sql), "{sql}");
        }
        let source = "// \"a comment\"\nlet quote = '\"'; let sql = \"SELECT document \\\n   FROM diagram_documents\";";
        let literals = string_literals(source);
        assert_eq!(literals.len(), 1);
        assert!(reads_diagram_document(&literals[0]));
    }
}
