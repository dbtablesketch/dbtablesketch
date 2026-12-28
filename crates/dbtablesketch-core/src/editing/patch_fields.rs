//! The fields a patch may hold where the operations pass over one they do not know (AL-03.3): beside
//! `op`, and in a position, a move, a bend, a route and a changed cell. A patch comes from somebody
//! who reads the published contract, so a misspelled field is told and not lost. Files, `apply` and
//! live batches go on passing over them, so that an editor of another version is not refused.
//!
//! What an operation adds or sets is not here: `field_checks` refuses unknown fields there for
//! everybody. A test holds both lists to the contract, which is made from the operations' types.

use serde_json::{Map, Value, json};

use crate::protocol::{CoreFailure, ErrorCode};

/// The fields of each operation a patch may hold, beside its `op`.
const OPERATION_FIELDS: [(&str, &[&str]); 47] = [
    ("diagram.update", &["set"]),
    ("settings.update", &["set"]),
    ("dialect.change", &["dialect"]),
    ("schema.add", &["schema"]),
    ("schema.update", &["id", "set"]),
    ("schema.delete", &["id"]),
    ("enum.add", &["enum"]),
    ("enum.update", &["id", "set"]),
    ("enum.delete", &["id"]),
    ("table.add", &["table", "position"]),
    ("table.update", &["id", "set"]),
    ("table.delete", &["id"]),
    ("table.duplicate", &["id", "new_id", "id_map", "position"]),
    ("column.add", &["table_id", "index", "column"]),
    ("column.update", &["id", "set"]),
    ("column.delete", &["id"]),
    ("column.move", &["id", "index"]),
    ("index.add", &["table_id", "index"]),
    ("index.update", &["id", "set"]),
    ("index.delete", &["id"]),
    ("index.move", &["id", "index"]),
    ("check.add", &["parent_id", "check"]),
    ("check.update", &["id", "set"]),
    ("check.delete", &["id"]),
    ("relationship.add", &["relationship"]),
    ("relationship.update", &["id", "set"]),
    ("relationship.swap", &["id"]),
    ("relationship.delete", &["id"]),
    ("group.add", &["group", "member_ids"]),
    ("group.update", &["id", "set"]),
    ("group.delete", &["id", "members"]),
    ("group.set_members", &["id", "member_ids"]),
    ("group.move", &["id", "index"]),
    ("note.add", &["note", "position"]),
    ("note.update", &["id", "set"]),
    ("note.delete", &["id"]),
    ("records.set", &["table_id", "records"]),
    ("records.update_cells", &["table_id", "cells"]),
    ("layout.move", &["moves"]),
    ("layout.resize", &["id", "width", "height"]),
    ("layout.collapse", &["ids", "collapsed"]),
    ("layout.bend", &["id", "bend"]),
    ("layout.route", &["id", "route"]),
    ("layout.flow", &["id", "reversed"]),
    ("layout.lock", &["ids", "locked"]),
    ("objects.delete", &["ids"]),
    ("objects.recolor", &["ids", "color"]),
];

/// The fields of the objects in an operation, or in a list of it, by the operation's field.
const INNER_FIELDS: [(&str, &[&str]); 5] = [
    ("position", &["x", "y"]),
    ("moves", &["id", "x", "y"]),
    ("bend", &["dx", "dy"]),
    (
        "route",
        &["from_side", "to_side", "vertical_xs", "horizontal_ys"],
    ),
    ("cells", &["row", "column_id", "value"]),
];

/// Fails with `invalid_op` for the first field of the operation that nothing would read.
pub(super) fn require_known_fields(operation: &Value) -> Result<(), CoreFailure> {
    let Some(fields) = operation.as_object() else {
        return Ok(());
    };
    let name = fields.get("op").and_then(Value::as_str).unwrap_or_default();
    if let Some((_, known_fields)) = OPERATION_FIELDS.iter().find(|(known, _)| *known == name) {
        let is_known = |field: &str| field == "op" || known_fields.contains(&field);
        refuse_unknown(fields, is_known, name)?;
    }
    for (field, known_fields) in INNER_FIELDS {
        let inner_objects = match fields.get(field) {
            Some(Value::Array(items)) => items.as_slice(),
            Some(inner) => std::slice::from_ref(inner),
            None => &[],
        };
        for inner_fields in inner_objects.iter().filter_map(Value::as_object) {
            let is_known = |field: &str| known_fields.contains(&field);
            refuse_unknown(inner_fields, is_known, &format!("{name}, {field}"))?;
        }
    }
    Ok(())
}

fn refuse_unknown(
    fields: &Map<String, Value>,
    is_known: impl Fn(&str) -> bool,
    place: &str,
) -> Result<(), CoreFailure> {
    match fields.keys().find(|field| !is_known(field)) {
        Some(field) => Err(CoreFailure::with_details(
            ErrorCode::InvalidOp,
            format!("{place}: {field} is not a field that can be set"),
            Map::from_iter([("field".to_string(), json!(field))]),
        )),
        None => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use super::*;
    use crate::editing::REFUSED_OPERATIONS;
    use crate::operations::OPERATION_TYPES;

    /// The fields the contract gives one of its definitions, without `op`.
    fn contract_fields(definition: &str) -> BTreeSet<String> {
        let contract: Value = serde_json::from_str(include_str!(
            "../../../../packages/core-protocol/schema-patch-contract.json"
        ))
        .expect("the contract is JSON");
        contract["$defs"][definition]["properties"]
            .as_object()
            .unwrap_or_else(|| panic!("the contract describes {definition}"))
            .keys()
            .filter(|field| *field != "op")
            .cloned()
            .collect()
    }

    fn as_set(fields: &[&str]) -> BTreeSet<String> {
        fields.iter().map(ToString::to_string).collect()
    }

    // AC: AL-03.3
    #[test]
    fn the_fields_beside_op_are_those_of_the_contract() {
        let listed: Vec<&str> = OPERATION_FIELDS.iter().map(|(name, _)| *name).collect();
        let expected: Vec<&str> = OPERATION_TYPES
            .into_iter()
            .filter(|name| !REFUSED_OPERATIONS.contains(name))
            .collect();
        assert_eq!(listed, expected);
        for (name, fields) in OPERATION_FIELDS {
            assert_eq!(as_set(fields), contract_fields(name), "{name}");
        }
    }

    // AC: AL-03.3
    #[test]
    fn the_fields_inside_an_operation_are_those_of_the_contract() {
        let definitions = [
            "Position",
            "ObjectMove",
            "Bend",
            "RelationshipRoute",
            "RecordCellChange",
        ];
        for ((field, fields), definition) in INNER_FIELDS.into_iter().zip(definitions) {
            assert_eq!(as_set(fields), contract_fields(definition), "{field}");
        }
    }
}
