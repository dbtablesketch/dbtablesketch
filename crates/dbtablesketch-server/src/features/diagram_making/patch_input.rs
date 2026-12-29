//! A patch as a program sends it: `{ "ops": [...] }`, with the `version` of the format when it has one
//! (AL-03.4). Here is checked what the app checks of a link's changes before the core sees them
//! (`link-changes.ts`), with the same limits; the core checks each operation, its name too. Whoever
//! takes a patch reads it with this, so nothing here belongs to one route.

use std::io::{self, Write};

use dbtablesketch_core::import::LARGEST_IMPORT_BYTES;
use serde_json::Value;

/// The version of the patch format this server reads, as the published contract names it.
const PATCH_VERSION: f64 = 1.0;

/// Far deeper than any operation goes.
const DEEPEST_NESTING: usize = 64;

/// Why a patch is not looked at any further.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PatchProblem {
    /// It is over the import limit (IM-06.2), without the white space between its values.
    TooLarge,
    /// It is of another version of the format, so it may have operations nobody knows here.
    OtherVersion,
    /// It is not `{ "ops": [...] }` with at least one operation, or has a field beside these two.
    WrongShape,
    /// Its operations are nested deeper than any needs to be.
    TooDeep,
}

/// The patch's operations, or what is wrong with it as a whole.
pub fn read_patch(patch: Value) -> Result<Vec<Value>, PatchProblem> {
    if is_over_the_import_limit(&patch) {
        return Err(PatchProblem::TooLarge);
    }
    let Value::Object(mut fields) = patch else {
        return Err(PatchProblem::WrongShape);
    };
    // Before anything else of it is read: a later version may look different.
    let version = fields.remove("version");
    if version.is_some_and(|version| version.as_f64() != Some(PATCH_VERSION)) {
        return Err(PatchProblem::OtherVersion);
    }
    let Some(Value::Array(operations)) = fields.remove("ops") else {
        return Err(PatchProblem::WrongShape);
    };
    if operations.is_empty() || !fields.is_empty() {
        return Err(PatchProblem::WrongShape);
    }
    // The list itself is the first level.
    if operations
        .iter()
        .any(|operation| is_nested_deeper_than(operation, DEEPEST_NESTING - 1))
    {
        return Err(PatchProblem::TooDeep);
    }
    Ok(operations)
}

fn is_nested_deeper_than(value: &Value, levels: usize) -> bool {
    let is_too_deep = |inner: &Value| is_nested_deeper_than(inner, levels - 1);
    match value {
        Value::Array(_) | Value::Object(_) if levels == 0 => true,
        Value::Array(items) => items.iter().any(is_too_deep),
        Value::Object(fields) => fields.values().any(is_too_deep),
        _ => false,
    }
}

/// Counts the bytes it is given, and stops whoever writes more than the import takes.
struct ImportLimitCounter {
    bytes_left: usize,
}

impl Write for ImportLimitCounter {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.bytes_left = self
            .bytes_left
            .checked_sub(bytes.len())
            .ok_or_else(|| io::Error::other("over the import limit"))?;
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

fn is_over_the_import_limit(patch: &Value) -> bool {
    let counter = ImportLimitCounter {
        bytes_left: LARGEST_IMPORT_BYTES,
    };
    serde_json::to_writer(counter, patch).is_err()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    /// A patch whose one operation holds this many lists inside each other.
    fn nested_patch(list_count: usize) -> Value {
        let nested = (0..list_count).fold(json!(1), |inner, _| json!([inner]));
        json!({ "ops": [{ "op": "table.add", "table": nested }] })
    }

    // AC: AL-03.4
    #[test]
    fn al_03_4_a_patch_of_version_1_is_one_without_a_version() {
        let operations =
            json!([{ "op": "table.add", "table": { "id": "users", "name": "users" } }]);
        for patch in [
            json!({ "ops": operations }),
            json!({ "version": 1, "ops": operations }),
            json!({ "version": 1.0, "ops": operations }),
        ] {
            assert_eq!(read_patch(patch).map(Value::Array), Ok(operations.clone()));
        }
    }

    // AC: AL-03.4
    #[test]
    fn al_03_4_another_version_is_told_before_anything_else_is_read() {
        for patch in [
            json!({ "version": 2, "ops": [{ "op": "table.add" }] }),
            json!({ "version": 2, "changes": {} }),
            json!({ "version": 0, "ops": [{}] }),
            json!({ "version": "1", "ops": [{ "op": "table.add" }] }),
            json!({ "version": null, "ops": [{ "op": "table.add" }] }),
        ] {
            let case = patch.to_string();
            assert_eq!(read_patch(patch), Err(PatchProblem::OtherVersion), "{case}");
        }
    }

    #[test]
    fn anything_but_a_list_of_operations_has_the_wrong_shape() {
        for patch in [
            json!([]),
            json!("ops"),
            json!({}),
            json!({ "ops": [] }),
            json!({ "ops": {} }),
            json!({ "ops": [{ "op": "table.add" }], "name": "Shop" }),
        ] {
            let case = patch.to_string();
            assert_eq!(read_patch(patch), Err(PatchProblem::WrongShape), "{case}");
        }
    }

    #[test]
    fn operations_go_as_deep_as_in_a_link() {
        // The list and the operation are two of the 64 levels.
        assert!(read_patch(nested_patch(62)).is_ok());
        assert_eq!(read_patch(nested_patch(63)), Err(PatchProblem::TooDeep));
    }

    #[test]
    fn a_patch_is_as_large_as_an_import_at_most() {
        let patch_of = |bytes: usize| {
            let empty = json!({ "ops": [{ "op": "" }] });
            let name = "a".repeat(bytes - empty.to_string().len());
            json!({ "ops": [{ "op": name }] })
        };
        assert!(read_patch(patch_of(LARGEST_IMPORT_BYTES)).is_ok());
        assert_eq!(
            read_patch(patch_of(LARGEST_IMPORT_BYTES + 1)),
            Err(PatchProblem::TooLarge)
        );
    }
}
