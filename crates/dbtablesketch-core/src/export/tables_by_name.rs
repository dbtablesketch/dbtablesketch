//! The option `tables` of Markdown for AI (MC-03.2): the names of the tables to write, for a caller
//! that knows the diagram by its names. The cut is that of a scope with their ids (EX-10.5).

use std::collections::{BTreeSet, HashMap};

use serde_json::{Map, Value};

use super::agent_text::AgentMark;
use crate::model::Diagram;
use crate::protocol::{CoreFailure, ErrorCode};
use crate::schema_names::default_schema_name;

/// How many names a refusal lists.
const LONGEST_NAME_LIST: usize = 20;

fn refusal(message: impl Into<String>) -> CoreFailure {
    CoreFailure::new(ErrorCode::InvalidRequest, message)
}

fn wanted_names(options: &Map<String, Value>) -> Result<Option<Vec<&str>>, CoreFailure> {
    let names = match options.get("tables") {
        None | Some(Value::Null) => return Ok(None),
        Some(Value::Array(names)) => names.iter().map(Value::as_str).collect::<Option<Vec<_>>>(),
        Some(_) => None,
    };
    names
        .filter(|names| !names.is_empty())
        .map(Some)
        .ok_or_else(|| refusal("tables must be a list of one or more table names"))
}

/// The name that tells a table from one in another schema; it names the default schema too.
fn full_table_names(document: &Diagram) -> Vec<String> {
    let schema_names: HashMap<&str, &str> = document
        .schema
        .schemas
        .iter()
        .map(|namespace| (namespace.id.as_str(), namespace.name.as_str()))
        .collect();
    let default_name = default_schema_name(document.dialect);
    document
        .schema
        .tables
        .iter()
        .map(|table| {
            let schema_name = match table.schema_id.as_deref() {
                Some(schema_id) => schema_names.get(schema_id).copied(),
                None => default_name,
            };
            match schema_name {
                Some(schema_name) => format!("{schema_name}.{}", table.name),
                None => table.name.clone(),
            }
        })
        .collect()
}

/// The names of the tables in the document's order, each as the option `tables` takes it for that table
/// alone: its heading in the text, or `public.users` for a table of the default schema whose name
/// another schema has too.
pub fn distinct_table_names(document: &Diagram) -> Vec<String> {
    let tables = &document.schema.tables;
    let mut name_counts: HashMap<&str, usize> = HashMap::new();
    for table in tables {
        *name_counts.entry(&table.name).or_default() += 1;
    }
    tables
        .iter()
        .zip(full_table_names(document))
        .map(|(table, full_name)| {
            let is_alone = name_counts.get(table.name.as_str()) == Some(&1);
            if table.schema_id.is_none() && is_alone {
                table.name.clone()
            } else {
                full_name
            }
        })
        .collect()
}

/// The ids of the tables that each name fits, by the names the option `tables` takes: a table's own and
/// `schema.name`.
pub fn table_ids_by_name(document: &Diagram) -> HashMap<String, Vec<&str>> {
    let mut ids_by_name: HashMap<String, Vec<&str>> = HashMap::new();
    for (table, full_name) in document
        .schema
        .tables
        .iter()
        .zip(full_table_names(document))
    {
        if full_name != table.name {
            ids_by_name.entry(full_name).or_default().push(&table.id);
        }
        ids_by_name
            .entry(table.name.clone())
            .or_default()
            .push(&table.id);
    }
    ids_by_name
}

/// The ids of the tables the option names, `None` without it. A name is a table's own or
/// `schema.name`; one that no table has, or that fits tables of two schemas, is refused.
pub(super) fn ids_of_named_tables(
    document: &Diagram,
    options: &Map<String, Value>,
    mark: Option<&AgentMark>,
) -> Result<Option<Vec<Value>>, CoreFailure> {
    let Some(names) = wanted_names(options)? else {
        return Ok(None);
    };
    let full_names = full_table_names(document);
    let mut ids = Vec::new();
    let mut unknown_names = Vec::new();
    for name in names {
        let matches: Vec<(&str, &str)> = document
            .schema
            .tables
            .iter()
            .zip(&full_names)
            .filter(|(table, full_name)| table.name == name || *full_name == name)
            .map(|(table, full_name)| (table.id.as_str(), full_name.as_str()))
            .collect();
        // Two tables of one schema may have one name while somebody is editing: both are meant.
        let matching_names: BTreeSet<&str> =
            matches.iter().map(|(_, full_name)| *full_name).collect();
        if matches.is_empty() {
            unknown_names.push(name);
        } else if matching_names.len() > 1 {
            return Err(refusal(ambiguous_name_text(name, &matching_names, mark)));
        }
        ids.extend(matches.into_iter().map(|(id, _)| Value::from(id)));
    }
    if unknown_names.is_empty() {
        return Ok(Some(ids));
    }
    let listed_names: Vec<String> = unknown_names
        .iter()
        .take(LONGEST_NAME_LIST)
        .map(|name| format!("\"{name}\""))
        .collect();
    Err(refusal(format!(
        "This diagram has no table {}.",
        listed_names.join(", ")
    )))
}

/// The schemas' names are typed by people, so an agent gets them between marks.
fn ambiguous_name_text(
    name: &str,
    matching_names: &BTreeSet<&str>,
    mark: Option<&AgentMark>,
) -> String {
    let listed_names: Vec<&str> = matching_names
        .iter()
        .take(LONGEST_NAME_LIST)
        .copied()
        .collect();
    let list = listed_names.join("\n");
    let list = mark.map_or_else(|| list.clone(), |mark| mark.around(&list));
    format!(
        "The name \"{name}\" fits tables of more than one schema. Name one with its schema:\n{list}"
    )
}
