//! What a document that is saved as a whole does to a locked diagram (DM-12.6): one that differs in
//! nothing but the lock may be saved, and any other is refused.

use dbtablesketch_core::model::{Diagram, Settings};

/// Whether two documents of a diagram are the same but for `settings.locked` and `meta`, which says when
/// and by which version of the app it was saved. Every field is named here, so that a new one is not
/// forgotten.
pub(crate) fn is_same_but_for_lock(before: &Diagram, after: &Diagram) -> bool {
    let Diagram {
        format,
        format_version,
        id,
        name,
        description,
        dialect,
        settings,
        schema,
        layout,
        dbml_text,
        meta: _,
    } = before;
    let settings_with_lock_of_after = Settings {
        locked: after.settings.locked,
        ..settings.clone()
    };
    *format == after.format
        && *format_version == after.format_version
        && *id == after.id
        && *name == after.name
        && *description == after.description
        && *dialect == after.dialect
        && settings_with_lock_of_after == after.settings
        && *dbml_text == after.dbml_text
        && *layout == after.layout
        && *schema == after.schema
}

#[cfg(test)]
mod tests {
    use dbtablesketch_core::file_format::read_document;
    use serde_json::{Value, json};

    use super::*;

    const LIBRARY_DOCUMENT: &str =
        include_str!("../../../tests/fixtures/library-seven-tables.dbts.json");

    /// The library with this value at the place.
    fn library_with(place: &str, value: Value) -> Diagram {
        let mut library: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("JSON");
        *library.pointer_mut(place).expect("the place is there") = value;
        read(&library.to_string())
    }

    fn read(document: &str) -> Diagram {
        let read = read_document(document.as_bytes());
        read.expect("the document is readable").diagram
    }

    // AC: DM-12.6
    #[test]
    fn dm_12_6_only_the_lock_and_the_meta_fields_make_no_difference() {
        let library = read(LIBRARY_DOCUMENT);
        let mut locked = library.clone();
        locked.settings.locked = true;
        assert!(is_same_but_for_lock(&library, &locked));
        assert!(is_same_but_for_lock(&locked, &library));
        let saved_later = library_with("/meta/updated_at", json!("2027-01-01T10:00:00.000Z"));
        assert!(is_same_but_for_lock(&locked, &saved_later));

        for (place, value) in [
            ("/name", json!("Renamed")),
            ("/description", json!("Another one")),
            ("/dialect", json!("mysql")),
            ("/settings/comments_collapsed", json!(true)),
            ("/schema/tables/0/name", json!("renamed")),
            ("/layout/tables/books/x", json!(4321)),
            ("/dbml_text", json!("// Mine")),
        ] {
            let mut changed = library_with(place, value);
            assert!(!is_same_but_for_lock(&library, &changed), "{place}");
            changed.settings.locked = true;
            assert!(!is_same_but_for_lock(&library, &changed), "{place}");
        }
    }
}
