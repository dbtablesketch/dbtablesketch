//! The published patch format (AL-03, D30): one JSON Schema of what a patch may hold, made from the
//! types of the operations (`operations/operation_types.rs`), so the two cannot differ. Only the
//! `patch-contract` feature builds it, for the `patch_contract` example.
//!
//! `schemars` reads the types and their comments. What it cannot see is added here:
//!
//! - whether a field takes `null`: it takes every `Option` for one that does, where the core refuses
//!   `null` in a field that may only be left out. A field that takes it says so with
//!   `extend("nullable" = "optional")`, or `"required"` when it may not be left out either;
//! - which texts are ids: the fields that `patch.apply` gives new ids to.

use schemars::generate::SchemaSettings;
use serde_json::{Map, Value, json};

use crate::editing::{REFUSED_OPERATIONS, names_other_objects};
use crate::operations::OperationPayload;

/// A hex color, as `field_checks::is_color` reads it.
pub const COLOR_PATTERN: &str = "^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$";

/// The color setting of new tables: a hex color or `auto`.
pub const COLOR_SETTING_PATTERN: &str = "^(auto|#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}))$";

/// The operations a patch for an existing diagram may not hold, besides `REFUSED_OPERATIONS`: what
/// the review of a proposal does not show (D30, What it can hold).
pub const REFUSED_IN_PROPOSALS: [&str; 5] = [
    "diagram.update",
    "settings.update",
    "dialect.change",
    "records.set",
    "records.update_cells",
];

/// What a note's `color` takes, by the names of `noteColorNames` (`note-styles.ts` in the app).
pub const NOTE_COLOR_DESCRIPTION: &str =
    "The note's color: `yellow`, `orange`, `pink`, `purple`, `blue`, `teal`, `green` or `gray`.";

/// The version of the patch format, which a patch may name.
const PATCH_VERSION: u32 = 1;

/// The mark of a field that takes `null` (see above); the published file does not have it.
const NULLABLE_MARK: &str = "nullable";

const ID_REFERENCE: &str = "#/$defs/Id";

/// The contract as the text of its file.
pub fn patch_contract() -> String {
    let generator = SchemaSettings::draft2020_12().into_generator();
    let mut generated = generator
        .into_root_schema_for::<OperationPayload>()
        .to_value();
    clean_schema(&mut generated);

    let mut definitions = take_object(&mut generated, "$defs");
    let mut proposal_references = Vec::new();
    let mut new_diagram_references = vec![json!({ "$ref": "#/$defs/ProposalOperation" })];
    for operation in take_list(&mut generated, "oneOf") {
        let name = operation["properties"]["op"]["const"]
            .as_str()
            .expect("every operation has its name in op")
            .to_string();
        if REFUSED_OPERATIONS.contains(&name.as_str()) {
            continue;
        }
        let reference = json!({ "$ref": format!("#/$defs/{name}") });
        if REFUSED_IN_PROPOSALS.contains(&name.as_str()) {
            new_diagram_references.push(reference);
        } else {
            proposal_references.push(reference);
        }
        definitions.insert(name, operation);
    }

    definitions.insert("Id".to_string(), id_schema());
    definitions.insert(
        "ProposalOperation".to_string(),
        json!({
            "description": "An operation that a patch for a new and for an existing diagram may hold.",
            "anyOf": proposal_references,
        }),
    );
    definitions.insert(
        "Operation".to_string(),
        json!({
            "description": "An operation that a patch for a new diagram may hold.",
            "anyOf": new_diagram_references,
        }),
    );
    definitions.insert(
        "RefusedOperation".to_string(),
        json!({
            "description": "Operations of the app that no patch may hold.",
            "enum": REFUSED_OPERATIONS,
        }),
    );
    definitions.insert(
        "RefusedInProposal".to_string(),
        json!({
            "description": "Operations that a patch for a new diagram may hold and one for an existing diagram may not.",
            "enum": REFUSED_IN_PROPOSALS,
        }),
    );
    definitions.insert(
        "proposal".to_string(),
        patch_schema(
            "A patch for an existing diagram. An id that the diagram has means that object; every other id has to be made by an earlier operation of the patch.",
            "#/$defs/ProposalOperation",
        ),
    );

    let contract = patch_schema(
        "A patch for a new, empty diagram: operations that run in order, all of them or none. The writer chooses the ids; every id an operation names has to be made by an earlier operation of the patch. A patch for an existing diagram is $defs/proposal.",
        "#/$defs/Operation",
    );
    remove_unused(
        &mut definitions,
        &["proposal", "RefusedOperation", "RefusedInProposal"],
        &contract,
    );
    contract_text(&contract, &definitions)
}

/// The file's text: one line for each field of the contract and for each definition, so a change
/// shows as the lines it is about and the file stays short enough for one answer (MC-07.6).
fn contract_text(contract: &Value, definitions: &Map<String, Value>) -> String {
    let mut lines = vec![
        "\"$schema\":\"https://json-schema.org/draft/2020-12/schema\"".to_string(),
        "\"title\":\"DBTableSketch schema patch\"".to_string(),
    ];
    let field_line = |(name, value): (&String, &Value)| format!("{}:{value}", json!(name));
    lines.extend(contract.as_object().into_iter().flatten().map(field_line));
    let definition_lines: Vec<String> = definitions.iter().map(field_line).collect();
    lines.push(format!(
        "\"$defs\":{{\n{}\n}}",
        definition_lines.join(",\n")
    ));
    format!("{{\n{}\n}}", lines.join(",\n"))
}

/// A patch: its version and its operations.
fn patch_schema(description: &str, operation_reference: &str) -> Value {
    json!({
        "description": description,
        "type": "object",
        "properties": {
            "version": {
                "description": "The version of the patch format. Left out, it is 1.",
                "const": PATCH_VERSION,
            },
            "ops": {
                "description": "The operations, in the order they run.",
                "type": "array",
                "minItems": 1,
                "items": { "$ref": operation_reference },
            },
        },
        "required": ["ops"],
        "additionalProperties": false,
    })
}

fn id_schema() -> Value {
    json!({
        "description": "The id of an object. The writer of the patch chooses the id of each object it adds, such as \"users\" or \"users.email\"; no two objects of any kind have the same one. The app replaces it with an id of its own, everywhere the patch has it. Any other id names an object that is there already: one an earlier operation added or, in a patch for an existing diagram, one the diagram has.",
        "type": "string",
        "minLength": 1,
    })
}

fn take_object(schema: &mut Value, keyword: &str) -> Map<String, Value> {
    match schema.get_mut(keyword).map(Value::take) {
        Some(Value::Object(fields)) => fields,
        _ => Map::new(),
    }
}

fn take_list(schema: &mut Value, keyword: &str) -> Vec<Value> {
    match schema.get_mut(keyword).map(Value::take) {
        Some(Value::Array(items)) => items,
        _ => Vec::new(),
    }
}

/// Removes the definitions that neither the patch nor one of `kept` leads to: those only a refused
/// operation has.
fn remove_unused(definitions: &mut Map<String, Value>, kept: &[&str], contract: &Value) {
    let mut used: Vec<String> = kept.iter().map(ToString::to_string).collect();
    collect_references(contract, &mut used);
    let mut position = 0;
    while let Some(name) = used.get(position).cloned() {
        if let Some(definition) = definitions.get(&name) {
            collect_references(definition, &mut used);
        }
        position += 1;
    }
    definitions.retain(|name, _| used.contains(name));
}

/// Adds the names of the definitions `value` refers to that `names` does not have yet.
fn collect_references(value: &Value, names: &mut Vec<String>) {
    match value {
        Value::Object(fields) => {
            let reference = fields.get("$ref").and_then(Value::as_str);
            if let Some(name) = reference.and_then(|path| path.strip_prefix("#/$defs/"))
                && !names.iter().any(|known| known == name)
            {
                names.push(name.to_string());
            }
            fields
                .values()
                .for_each(|field| collect_references(field, names));
        }
        Value::Array(items) => items
            .iter()
            .for_each(|item| collect_references(item, names)),
        _ => {}
    }
}

/// Turns what `schemars` made into what the contract says, in this schema and every one inside it.
fn clean_schema(schema: &mut Value) {
    let Some(fields) = schema.as_object_mut() else {
        return;
    };
    // `format` holds Rust's number types and `default` the `null` of a field left out.
    fields.remove("format");
    fields.remove("default");
    if let Some(Value::String(description)) = fields.get_mut("description") {
        *description = published_text(description);
    }

    let mut required_fields = Vec::new();
    if let Some(Value::Object(properties)) = fields.get_mut("properties") {
        for (name, property) in properties.iter_mut() {
            clean_schema(property);
            let nullable = property
                .as_object_mut()
                .and_then(|property| property.remove(NULLABLE_MARK));
            if nullable == Some(json!("required")) {
                required_fields.push(json!(name));
            }
            if nullable.is_none() {
                remove_null(property);
            }
            name_ids(name, property);
            describe_tag(name, property);
        }
    }
    if !required_fields.is_empty() {
        let required = fields.entry("required").or_insert_with(|| json!([]));
        if let Value::Array(names) = required {
            names.extend(required_fields);
        }
    }

    if let Some(Value::Object(definitions)) = fields.get_mut("$defs") {
        definitions.values_mut().for_each(clean_schema);
    }
    for keyword in ["anyOf", "oneOf"] {
        if let Some(Value::Array(choices)) = fields.get_mut(keyword) {
            choices.iter_mut().for_each(clean_schema);
        }
    }
    for keyword in ["items", "additionalProperties"] {
        if let Some(inner) = fields.get_mut(keyword) {
            clean_schema(inner);
        }
    }
}

/// Takes `null` out of the values of a field that may only be left out.
fn remove_null(property: &mut Value) {
    let Some(fields) = property.as_object_mut() else {
        return;
    };
    if let Some(Value::Array(types)) = fields.get_mut("type") {
        types.retain(|name| name != "null");
        if let [only_type] = types.as_slice() {
            let only_type = only_type.clone();
            fields.insert("type".to_string(), only_type);
        }
    }
    if let Some(Value::Array(choices)) = fields.get_mut("anyOf") {
        choices.retain(|choice| choice["type"] != "null");
        if let [Value::Object(only_choice)] = choices.as_slice() {
            let only_choice = only_choice.clone();
            fields.remove("anyOf");
            fields.extend(only_choice);
        }
    }
}

/// Describes the field that tells an operation or a default from the others, which no comment does.
fn describe_tag(field: &str, property: &mut Value) {
    let description = match field {
        "op" => "The operation's name.",
        "kind" => "What the default is.",
        _ => return,
    };
    if let Some(fields) = property.as_object_mut()
        && fields.contains_key("const")
    {
        fields.insert("description".to_string(), json!(description));
    }
}

/// Makes the texts of a field that holds ids an `Id`: the fields `patch.apply` puts new ids into.
fn name_ids(field: &str, property: &mut Value) {
    let Some(fields) = property.as_object_mut() else {
        return;
    };
    if field == "id_map" {
        fields.insert("propertyNames".to_string(), json!({ "$ref": ID_REFERENCE }));
        fields.insert(
            "additionalProperties".to_string(),
            json!({ "$ref": ID_REFERENCE }),
        );
    } else if field == "id" || names_other_objects(field) {
        if fields.get("type") == Some(&json!("string")) {
            fields.remove("type");
            fields.insert("$ref".to_string(), json!(ID_REFERENCE));
        } else if fields.get("type") == Some(&json!(["string", "null"])) {
            fields.remove("type");
            fields.insert(
                "anyOf".to_string(),
                json!([{ "$ref": ID_REFERENCE }, { "type": "null" }]),
            );
        } else if fields.get("items") == Some(&json!({ "type": "string" })) {
            fields.insert("items".to_string(), json!({ "$ref": ID_REFERENCE }));
        }
    }
}

/// A comment of the code as the contract says it: in one line, with JSON's `null`, about the app and
/// without the criteria it names, such as `(RL-09.2)`.
fn published_text(comment: &str) -> String {
    let mut text = comment
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .replace("`None`", "`null`")
        .replace("the core", "the app");
    let mut searched = 0;
    while let Some(start) = text[searched..].find(" (").map(|found| found + searched) {
        let inside = &text[start + 2..];
        let Some(length) = inside.find(')') else {
            break;
        };
        if is_criterion(&inside[..length]) {
            text.replace_range(start..start + 2 + length + 1, "");
        } else {
            searched = start + 2;
        }
    }
    text
}

/// Whether the text starts with the id of a criterion or a feature, such as `CO-18.2`.
fn is_criterion(text: &str) -> bool {
    let bytes = text.as_bytes();
    bytes.len() >= 5
        && bytes[..2].iter().all(u8::is_ascii_uppercase)
        && bytes[2] == b'-'
        && bytes[3..5].iter().all(u8::is_ascii_digit)
}
