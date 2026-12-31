//! What a model says about a diagram beside its words: what it found in a review (AI-04), and which
//! tables to arrange (AI-06.7). Both are lists for the browser and change nothing. A model names tables
//! by their names, and only those the diagram has get into a list.

use std::collections::{BTreeSet, HashMap};

use dbtablesketch_core::export::table_ids_by_name;
use dbtablesketch_core::model::Diagram;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::suggestion::shortened;

/// The most findings of one answer.
pub const MOST_FINDINGS: usize = 100;

/// The most characters of a finding's title.
const LONGEST_TITLE: usize = 200;

/// The most characters of a finding's reason.
const LONGEST_FINDING_REASON: usize = 2_000;

/// The most names an answer to the model lists.
const MOST_LISTED_NAMES: usize = 20;

/// The most characters of each of them.
const LONGEST_LISTED_NAME: usize = 200;

/// Something wrong or risky in the diagram, as the model sees it.
#[derive(Clone, PartialEq, Eq, Serialize)]
pub struct Finding {
    /// What it is, in a few words.
    pub title: String,
    /// Why it matters.
    pub reason: String,
    /// The tables it is about.
    pub table_ids: Vec<String>,
    /// The names the model gave that no table has.
    pub unknown_tables: Vec<String>,
    /// The operations that put it right, checked alone on the diagram of the question, with the ids of
    /// what they make. `None` without a change, and for one that cannot be applied.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ops: Option<Vec<Value>>,
    /// Why the change the model gave does not run (AI-04.3).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub change_problem: Option<String>,
}

/// A finding whose change was not tried yet.
pub(super) struct ReadFinding {
    /// The finding, without its change.
    pub finding: Finding,
    /// The patch as the model wrote it, which can be anything.
    pub change: Option<Value>,
}

/// What to arrange. With both lists empty it is the whole diagram.
#[derive(Clone, PartialEq, Eq, Serialize)]
pub struct LayoutSuggestion {
    /// The tables.
    pub table_ids: Vec<String>,
    /// The groups.
    pub group_ids: Vec<String>,
}

/// The arguments of `report_findings`.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct FindingsArguments {
    findings: Vec<GivenFinding>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GivenFinding {
    title: String,
    reason: String,
    #[serde(default)]
    tables: Vec<String>,
    #[serde(default)]
    change: Option<Value>,
}

/// The arguments of `suggest_layout`.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct LayoutArguments {
    #[serde(default)]
    tables: Vec<String>,
    #[serde(default)]
    groups: Vec<String>,
}

/// The findings, or what is wrong with them, in words for the model. One that names a table nobody has
/// is kept with that name, so that the person sees it (AI-04.3).
pub(super) fn read_findings(
    arguments: FindingsArguments,
    diagram: &Diagram,
) -> Result<Vec<ReadFinding>, String> {
    if arguments.findings.is_empty() {
        return Err("`findings` is empty. When you find nothing, say so in words.".to_owned());
    }
    let ids_by_name = table_ids_by_name(diagram);
    arguments
        .findings
        .into_iter()
        .map(|given| {
            let (title, reason) = (given.title.trim(), given.reason.trim());
            if title.is_empty() || reason.is_empty() {
                return Err("Each finding needs a `title` and a `reason`.".to_owned());
            }
            let named = objects_named(given.tables, &ids_by_name);
            let finding = Finding {
                title: shortened(title, LONGEST_TITLE),
                reason: shortened(reason, LONGEST_FINDING_REASON),
                table_ids: named.ids,
                unknown_tables: named.unknown_names,
                ops: None,
                change_problem: None,
            };
            Ok(ReadFinding {
                finding,
                change: given.change,
            })
        })
        .collect()
}

/// What to arrange, or which names the diagram does not have.
pub(super) fn read_layout(
    arguments: LayoutArguments,
    diagram: &Diagram,
) -> Result<LayoutSuggestion, String> {
    let mut group_ids_by_name: HashMap<String, Vec<&str>> = HashMap::new();
    for group in &diagram.schema.groups {
        let group_ids = group_ids_by_name.entry(group.name.clone()).or_default();
        group_ids.push(&group.id);
    }
    let tables = objects_named(arguments.tables, &table_ids_by_name(diagram));
    let groups = objects_named(arguments.groups, &group_ids_by_name);
    for (kind, unknown_names) in [
        ("table", &tables.unknown_names),
        ("group", &groups.unknown_names),
    ] {
        if !unknown_names.is_empty() {
            let names = listed_names(unknown_names);
            return Err(format!("This diagram has no {kind} {names}."));
        }
    }
    Ok(LayoutSuggestion {
        table_ids: tables.ids,
        group_ids: groups.ids,
    })
}

/// The objects a model named.
struct NamedObjects {
    ids: Vec<String>,
    unknown_names: Vec<String>,
}

/// Each object once, in the order of the names.
fn objects_named(names: Vec<String>, ids_by_name: &HashMap<String, Vec<&str>>) -> NamedObjects {
    let mut named = NamedObjects {
        ids: Vec::new(),
        unknown_names: Vec::new(),
    };
    let mut seen_ids = BTreeSet::new();
    for name in names {
        match ids_by_name.get(&name) {
            Some(ids) => {
                let new_ids = ids.iter().filter(|id| seen_ids.insert(**id));
                named.ids.extend(new_ids.map(|id| (*id).to_owned()));
            }
            None => named
                .unknown_names
                .push(shortened(&name, LONGEST_LISTED_NAME)),
        }
    }
    named
}

/// The first of these names in quotes, for an answer to the model that wrote them.
pub(super) fn listed_names(names: &[String]) -> String {
    let quoted_names: Vec<String> = names
        .iter()
        .take(MOST_LISTED_NAMES)
        .map(|name| serde_json::Value::from(name.as_str()).to_string())
        .collect();
    quoted_names.join(", ")
}
