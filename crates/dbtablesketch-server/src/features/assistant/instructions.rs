//! What a model is told before the conversation (AI-06.1): what it is for, how it answers and suggests,
//! and the contract of a patch. It is the same in every request, so that a provider can keep what it
//! read of it, and holds nothing of a diagram or a person.

use std::collections::BTreeSet;
use std::sync::LazyLock;

use serde_json::{Map, Value};

use crate::features::api::reference::SCHEMA_PATCH_CONTRACT;

/// What the assistant is for and how it answers.
const TASK: &str = include_str!("instructions.md");

/// Where the contract keeps its definitions, and what begins a reference to one of them.
const DEFINITIONS: &str = "$defs";
const REFERENCE_START: &str = "#/$defs/";

/// The definition of a patch for a diagram that is there already.
const PATCH_FOR_A_DIAGRAM: &str = "proposal";

static CONTRACT: LazyLock<String> = LazyLock::new(|| {
    let whole_contract =
        serde_json::from_str(SCHEMA_PATCH_CONTRACT).expect("the published contract is JSON");
    contract_of(&whole_contract, PATCH_FOR_A_DIAGRAM).to_string()
});

static INSTRUCTIONS: LazyLock<String> =
    LazyLock::new(|| format!("{TASK}\n```json\n{}\n```\n", contract_for_a_model()));

/// The published contract (AL-03) without what only a patch for a new diagram may hold.
pub fn contract_for_a_model() -> &'static str {
    &CONTRACT
}

/// The instructions, with the contract at their end.
pub fn instructions() -> &'static str {
    &INSTRUCTIONS
}

/// The definition `name` as a schema of its own, with the definitions it needs.
fn contract_of(whole_contract: &Value, name: &str) -> Value {
    let definitions = &whole_contract[DEFINITIONS];
    let mut needed_names = BTreeSet::new();
    let mut unread_names = referenced_names(&definitions[name]);
    while let Some(needed_name) = unread_names.pop() {
        if needed_names.insert(needed_name) {
            unread_names.extend(referenced_names(&definitions[needed_name]));
        }
    }
    let needed_definitions: Map<String, Value> = needed_names
        .into_iter()
        .map(|needed_name| (needed_name.to_owned(), definitions[needed_name].clone()))
        .collect();
    let mut contract = definitions[name].clone();
    contract[DEFINITIONS] = Value::Object(needed_definitions);
    contract
}

/// The definitions that this part of the contract refers to.
fn referenced_names(part: &Value) -> Vec<&str> {
    match part {
        Value::Object(fields) => fields
            .iter()
            .flat_map(|(field, value)| match value.as_str() {
                Some(reference) if field == "$ref" => reference
                    .strip_prefix(REFERENCE_START)
                    .into_iter()
                    .collect(),
                _ => referenced_names(value),
            })
            .collect(),
        Value::Array(parts) => parts.iter().flat_map(referenced_names).collect(),
        _ => Vec::new(),
    }
}
