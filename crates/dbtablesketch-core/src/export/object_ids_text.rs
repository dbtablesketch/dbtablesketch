//! The second part of Markdown for AI (MC-03.3, AI-10.2), which `with_ids` asks for: one line for
//! each object of the export with its kind, its name and its id, so that whoever reads the schema
//! can write a patch for it. The names are written as in the first part, in the same order. It is
//! never in the downloaded file.

use std::collections::{HashMap, HashSet};

use super::markdown_ai_exporter::{MarkdownWriter, code_span, line_text, sorted_by_key};
use crate::index_names::index_display_name;
use crate::model::{Check, Group, Note, Table};

/// `- column orders.user_id: <id>`; `name` is Markdown already.
fn id_line(kind: &str, name: &str, id: &str) -> String {
    format!("- {kind} {name}: {}", code_span(id, false))
}

fn table_lines(writer: &MarkdownWriter<'_>, table: &Table, lines: &mut Vec<String>) {
    let table_name = writer.table_name(table);
    let name_in_table = |name: &str| line_text(&format!("{table_name}.{name}"));
    let check_name = |check: &Check| match check.name.as_deref() {
        None | Some("") => {
            let expression = code_span(&check.expression, false);
            format!("{} {expression}", line_text(&table_name))
        }
        Some(name) => name_in_table(name),
    };
    lines.push(id_line("table", &line_text(&table_name), &table.id));
    for column in &table.columns {
        lines.push(id_line("column", &name_in_table(&column.name), &column.id));
    }
    for index in &table.indexes {
        let name = name_in_table(&index_display_name(table, index));
        lines.push(id_line("index", &name, &index.id));
    }
    let column_checks = table.columns.iter().flat_map(|column| &column.checks);
    for check in column_checks.chain(&table.checks) {
        lines.push(id_line("check", &check_name(check), &check.id));
    }
}

/// How many tables and notes of each group are not in the export. A patch names all members of a
/// group at once, so its writer has to know that there are more.
fn hidden_member_counts<'writer>(writer: &MarkdownWriter<'writer>) -> HashMap<&'writer str, usize> {
    let whole_schema = &writer.whole_document.schema;
    let schema = &writer.document.schema;
    let table_groups =
        |tables: &'writer [Table]| tables.iter().filter_map(|table| table.group_id.as_deref());
    let note_groups =
        |notes: &'writer [Note]| notes.iter().filter_map(|note| note.group_id.as_deref());
    let mut counts: HashMap<&str, usize> = HashMap::new();
    for group_id in table_groups(&whole_schema.tables).chain(note_groups(&whole_schema.notes)) {
        *counts.entry(group_id).or_default() += 1;
    }
    for group_id in table_groups(&schema.tables).chain(note_groups(&schema.notes)) {
        if let Some(count) = counts.get_mut(group_id) {
            *count = count.saturating_sub(1);
        }
    }
    counts
}

/// The groups of the export and those that hold one of its tables or notes, by name.
fn shown_groups<'writer>(writer: &MarkdownWriter<'writer>) -> Vec<&'writer Group> {
    let schema = &writer.document.schema;
    let shown_ids: HashSet<&str> = schema
        .groups
        .iter()
        .map(|group| group.id.as_str())
        .chain(
            schema
                .tables
                .iter()
                .filter_map(|table| table.group_id.as_deref()),
        )
        .chain(
            schema
                .notes
                .iter()
                .filter_map(|note| note.group_id.as_deref()),
        )
        .collect();
    sorted_by_key(&writer.whole_document.schema.groups, |group| {
        group.name.clone()
    })
    .into_iter()
    .filter(|group| shown_ids.contains(group.id.as_str()))
    .collect()
}

/// The part with the ids, to stand behind the schema. `revision` is the server's number of the
/// document the ids are from; a diagram in a file has none.
pub(super) fn object_ids_text(writer: &MarkdownWriter<'_>, revision: Option<u64>) -> String {
    let schema = &writer.document.schema;
    let mut lines = Vec::new();
    for namespace in sorted_by_key(&schema.schemas, |namespace| namespace.name.clone()) {
        lines.push(id_line(
            "schema",
            &line_text(&namespace.name),
            &namespace.id,
        ));
    }
    for table in &writer.shown_tables {
        table_lines(writer, table, &mut lines);
    }
    for relationship in writer.sorted_relationships(writer.document) {
        if let Some(name) = writer.relationship_name(relationship) {
            lines.push(id_line("relationship", &name, &relationship.id));
        }
    }
    for named_enum in writer.sorted_enums() {
        let name = writer.qualified_name(named_enum.schema_id.as_ref(), &named_enum.name);
        lines.push(id_line("enum", &line_text(&name), &named_enum.id));
    }
    let groups = shown_groups(writer);
    let hidden_counts = hidden_member_counts(writer);
    for group in &groups {
        let mut name = line_text(&group.name);
        if let Some(count) = hidden_counts
            .get(group.id.as_str())
            .filter(|count| **count > 0)
        {
            name.push_str(&format!(" (with {count} more not in this export)"));
        }
        lines.push(id_line("group", &name, &group.id));
    }
    let group_names: HashMap<&str, &str> = groups
        .iter()
        .map(|group| (group.id.as_str(), group.name.as_str()))
        .collect();
    for (position, note) in schema.notes.iter().enumerate() {
        let mut name = writer.note_name(position, note);
        // The Groups section names only tables.
        if let Some(group_name) = note.group_id.as_deref().and_then(|id| group_names.get(id)) {
            name.push_str(&format!(" (in group {})", line_text(group_name)));
        }
        lines.push(id_line("note", &name, &note.id));
    }
    let revision_line = revision.map(|revision| format!("Revision: {revision}"));
    let blocks: Vec<String> = std::iter::once("## Ids".to_owned())
        .chain(revision_line)
        .chain((!lines.is_empty()).then(|| lines.join("\n")))
        .collect();
    format!("{}\n", blocks.join("\n\n"))
}
