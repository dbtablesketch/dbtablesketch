//! What can be counted for a review (AI-04.1): the styles of the names and the current issues (EX-12),
//! both from the core, so that the model does not guess them. The names in it are what people typed, so
//! it goes between marks (AI-06.4), and each stands in quotes, where a line break is seen as such.

use std::collections::HashSet;

use dbtablesketch_core::model::Diagram;
use dbtablesketch_core::naming_styles::{CountedNames, NamesByStyle, count_naming_styles};
use dbtablesketch_core::validation::{Issue, validate_document};
use serde_json::json;

/// The most characters the list of the issues has. The schema beside it has its own bound.
pub const LONGEST_ISSUE_LIST: usize = 12_000;

/// The counts and the issues as a model reads them. The issues of the selected tables come first, and
/// errors before warnings. When there are too many, whole ones are left out and their number is said.
pub fn review_facts_text(diagram: &Diagram, selected_table_ids: &[String]) -> String {
    let styles = count_naming_styles(diagram);
    let foreign_key_names = &styles.foreign_key_names;
    let mut lines = Vec::new();
    lines.extend(style_lines("Names of tables", &styles.tables));
    lines.extend(style_lines("Names of columns", &styles.columns));
    lines.extend(style_lines(
        "Names of foreign key columns, which are among the columns too",
        &styles.foreign_keys,
    ));
    lines.extend(count_lines(
        "What the foreign key columns are named after",
        &[
            (
                "the table they refer to and id, such as user_id or userId for users",
                &foreign_key_names.table_id,
            ),
            ("something else", &foreign_key_names.other),
        ],
    ));
    lines.extend(issue_lines(diagram, selected_table_ids));
    lines.join("\n")
}

fn style_lines(title: &str, names: &NamesByStyle) -> Vec<String> {
    count_lines(
        title,
        &[
            ("snake_case", &names.snake_case),
            (
                "one lower-case word, which fits snake_case and camelCase",
                &names.one_word,
            ),
            ("camelCase", &names.camel_case),
            ("PascalCase", &names.pascal_case),
            ("another style", &names.other),
        ],
    )
}

/// A title with the number of all, and a line for each kind there is.
fn count_lines(title: &str, kinds: &[(&str, &CountedNames)]) -> Vec<String> {
    let whole_count: usize = kinds.iter().map(|(_, names)| names.count).sum();
    let mut lines = vec![format!("{title}: {whole_count}")];
    for (kind, names) in kinds {
        if names.count == 0 {
            continue;
        }
        let examples: Vec<String> = names
            .examples
            .iter()
            .map(|example| json!(example).to_string())
            .collect();
        let examples = match examples.len() {
            0 => String::new(),
            shown_count if shown_count == names.count => format!(" ({})", examples.join(", ")),
            _ => format!(" (such as {})", examples.join(", ")),
        };
        lines.push(format!("- {kind}: {}{examples}", names.count));
    }
    lines.push(String::new());
    lines
}

/// The ids of these tables and their columns: not every issue names its table.
fn ids_of_tables<'diagram>(
    diagram: &'diagram Diagram,
    table_ids: &[String],
) -> HashSet<&'diagram str> {
    let wanted_ids: HashSet<&str> = table_ids.iter().map(String::as_str).collect();
    let tables = diagram.schema.tables.iter();
    tables
        .filter(|table| wanted_ids.contains(table.id.as_str()))
        .flat_map(|table| {
            let column_ids = table.columns.iter().map(|column| column.id.as_str());
            std::iter::once(table.id.as_str()).chain(column_ids)
        })
        .collect()
}

fn issue_lines(diagram: &Diagram, selected_table_ids: &[String]) -> Vec<String> {
    let issues = validate_document(diagram);
    let mut lines = vec![format!(
        "Issues the app found: errors {}, warnings {}",
        issues.errors.len(),
        issues.warnings.len()
    )];
    let selected_ids = ids_of_tables(diagram, selected_table_ids);
    let mut listed_issues: Vec<(&str, &Issue)> = issues
        .errors
        .iter()
        .map(|issue| ("error", issue))
        .chain(issues.warnings.iter().map(|issue| ("warning", issue)))
        .collect();
    // Stable, so the errors stay before the warnings in both halves.
    listed_issues.sort_by_key(|(_, issue)| {
        !issue
            .object_ids
            .iter()
            .any(|object_id| selected_ids.contains(object_id.as_str()))
    });
    let mut room = LONGEST_ISSUE_LIST;
    let mut unlisted_count = 0;
    for (severity, issue) in listed_issues {
        let line = format!("- {severity}: {}", json!(issue.message));
        // With its line break.
        match room.checked_sub(line.chars().count() + 1) {
            Some(left) => {
                room = left;
                lines.push(line);
            }
            None => unlisted_count += 1,
        }
    }
    if unlisted_count > 0 {
        lines.push(format!(
            "Not listed, for lack of room: {unlisted_count} more"
        ));
    }
    lines
}
