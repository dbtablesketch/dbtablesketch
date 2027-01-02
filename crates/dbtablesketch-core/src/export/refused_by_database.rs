//! What a diagram may hold and its database refuses (EX-02.2, EX-03.5; `refused-by-database.ts`),
//! which would stop the script or every migration after it: the export is written from a copy
//! without it, and a comment at the table says what is different. The columns of a foreign key may
//! only change places, which no comment says.

use std::borrow::Cow;
use std::collections::{HashMap, HashSet};

use super::foreign_expressions::{compared_with_no_value, foreign_part_of};
use super::primary_key::{primary_key_column_ids, starts_key};
use super::sql::{SetDefaultRule, SqlDialect, referential_action_words};
use crate::counted_values::add_counted_values;
use crate::identity_columns::DEFAULT_IDENTITY;
use crate::model::{
    Check, Column, ColumnDefault, ColumnType, Diagram, Dialect, Enum, Id, Index, IndexKind,
    IndexPart, ReferentialAction, Relationship, RelationshipKind, Table, TypeParameter,
};
use crate::operations::check_expressions::names_column;
use crate::type_catalog::{TypeFamily, find_catalog_type};
use crate::validation::cascade_tree::CascadeTree;

/// Whether the column counts: SQL Server's by either field of an identity column (CO-07).
fn counts(column: &Column, sql: &dyn SqlDialect) -> bool {
    column.auto_increment || (sql.counts_one_column() && column.identity.is_some())
}

/// The actions of a foreign key that the database refuses, each with the reason, as what follows
/// its name.
#[derive(Clone, Default)]
pub(super) struct RefusedActions {
    on_delete: Option<String>,
    on_update: Option<String>,
}

/// The refused actions of every foreign key that has some, by the relationship's id.
pub(super) type RefusedActionsById = HashMap<Id, RefusedActions>;

/// Why the database does not take the action on these columns (`refusedActionReason`).
fn refused_action_reason(
    action: Option<ReferentialAction>,
    relationship: &Relationship,
    from: &Table,
    dialect: Dialect,
    sql: &dyn SqlDialect,
) -> Option<String> {
    let database = dialect.display_name();
    let is_required = |column: &Column| {
        !column.nullable || counts(column, sql) || primary_key_column_ids(from).contains(&column.id)
    };
    let mut columns = from
        .columns
        .iter()
        .filter(|column| relationship.from.column_ids.contains(&column.id));
    match action? {
        // Without it the row of the other table cannot be deleted, which is what the action comes
        // to on a column that is never null elsewhere.
        ReferentialAction::SetNull => (!sql.takes_set_null_on_required_columns()
            && columns.any(is_required))
        .then(|| format!("which {database} refuses on a column that is never null")),
        ReferentialAction::SetDefault => match sql.set_default_rule() {
            SetDefaultRule::Never => Some(format!("which {database} does not have")),
            SetDefaultRule::WithDefaults => columns
                .any(|column| is_required(column) && column.default.is_none())
                .then(|| {
                    format!("which {database} refuses on a required column without a default")
                }),
            SetDefaultRule::Always => None,
        },
        _ => None,
    }
}

fn tables_by_id(document: &Diagram) -> HashMap<&str, &Table> {
    let tables = document.schema.tables.iter();
    tables.map(|table| (table.id.as_str(), table)).collect()
}

/// What the database refuses of the diagram's foreign keys (`refusedActions`).
pub(super) fn refused_actions(document: &Diagram, sql: &dyn SqlDialect) -> RefusedActionsById {
    let dialect = document.dialect;
    let tables_by_id = tables_by_id(document);
    let positions: HashMap<&str, usize> = document
        .schema
        .tables
        .iter()
        .enumerate()
        .map(|(position, table)| (table.id.as_str(), position))
        .collect();
    // The rule of the Issues panel (DB-15.8), here for each action alone, so the other one stays.
    let mut cascades = CascadeTree::new(document.schema.tables.len());
    let mut refused_by_id = RefusedActionsById::new();
    for relationship in &document.schema.relationships {
        let to_id = relationship.to.table_id.as_str();
        let Some(from) = tables_by_id.get(relationship.from.table_id.as_str()) else {
            continue;
        };
        if !tables_by_id.contains_key(to_id) || relationship.kind == RelationshipKind::ManyToMany {
            continue;
        }
        let reason_of = |action| refused_action_reason(action, relationship, from, dialect, sql);
        let mut refused = RefusedActions {
            on_delete: reason_of(relationship.on_delete),
            on_update: reason_of(relationship.on_update),
        };
        if !sql.takes_several_cascade_paths() {
            let referenced = positions[to_id];
            let referencing = positions[from.id.as_str()];
            let reason = || {
                format!(
                    "since {} lets a change reach {} in one way only",
                    dialect.display_name(),
                    from.name
                )
            };
            if refused.on_delete.is_none() {
                refused.on_delete = cascades
                    .join(referenced, referencing, relationship.on_delete, None)
                    .map(|_| reason());
            }
            if refused.on_update.is_none() {
                refused.on_update = cascades
                    .join(referenced, referencing, None, relationship.on_update)
                    .map(|_| reason());
            }
        }
        if refused.on_delete.is_some() || refused.on_update.is_some() {
            refused_by_id.insert(relationship.id.clone(), refused);
        }
    }
    refused_by_id
}

/// Whether the column's type is an enum or a set without values that the database refuses.
pub(super) fn is_refused_enum(column: &Column, enums: &[Enum], sql: &dyn SqlDialect) -> bool {
    if sql.takes_enums_without_values() {
        return false;
    }
    match &column.column_type {
        ColumnType::NamedEnum {
            enum_id,
            array_dims: 0,
        } => enums
            .iter()
            .find(|named_enum| named_enum.id == *enum_id)
            .is_none_or(|named_enum| named_enum.values.is_empty()),
        ColumnType::Named {
            name,
            array_dims: 0,
            values,
            ..
        } => {
            (name.eq_ignore_ascii_case("enum") || name.eq_ignore_ascii_case("set"))
                && values.as_ref().is_none_or(Vec::is_empty)
        }
        _ => false,
    }
}

/// The places of the counting columns the database does not let count, each with the reason
/// (`refusedCounters`).
fn refused_counters(table: &Table, dialect: Dialect, sql: &dyn SqlDialect) -> Vec<(usize, String)> {
    let database = dialect.display_name();
    let mut has_counter = false;
    let mut refused = Vec::new();
    for (position, column) in table.columns.iter().enumerate() {
        if !counts(column, sql) || sql.auto_increment(column).is_none() {
            continue;
        }
        if sql.counts_only_in_keys() && !starts_key(table, column) {
            refused.push((
                position,
                format!("{database} counts only in a column that a key starts with"),
            ));
        } else if sql.counts_one_column() && has_counter {
            refused.push((
                position,
                format!("{database} counts in only one column of a table"),
            ));
        } else {
            has_counter = true;
        }
    }
    refused
}

/// The columns of a table that the actions of its foreign keys change, by what is left of them
/// (`changedColumnIds`).
fn changed_column_ids<'document>(
    table: &Table,
    document: &'document Diagram,
    sql: &dyn SqlDialect,
    refused_by_id: &RefusedActionsById,
) -> HashSet<&'document str> {
    if sql.takes_changed_foreign_keys_in_checks() {
        return HashSet::new();
    }
    document
        .schema
        .relationships
        .iter()
        .filter(|relationship| {
            let refused = refused_by_id.get(&relationship.id);
            let takes_delete = refused.is_none_or(|refused| refused.on_delete.is_none());
            let takes_update = refused.is_none_or(|refused| refused.on_update.is_none());
            // A deleted row changes no column.
            let is_changed_by_delete =
                relationship.on_delete == Some(ReferentialAction::SetNull) && takes_delete;
            let is_changed_by_update = matches!(
                relationship.on_update,
                Some(ReferentialAction::Cascade | ReferentialAction::SetNull)
            ) && takes_update;
            relationship.kind != RelationshipKind::ManyToMany
                && relationship.from.table_id == table.id
                && (is_changed_by_delete || is_changed_by_update)
        })
        .flat_map(|relationship| relationship.from.column_ids.iter().map(String::as_str))
        .collect()
}

/// Why the database refuses each check of a table and its columns that it does not take, by the
/// check's id (`refusedChecks`).
fn refused_checks<'document>(
    table: &'document Table,
    document: &'document Diagram,
    sql: &dyn SqlDialect,
    refused_by_id: &RefusedActionsById,
) -> Vec<(&'document Check, String)> {
    let dialect = document.dialect;
    let database = dialect.display_name();
    let checks: Vec<&Check> = table
        .columns
        .iter()
        .flat_map(|column| &column.checks)
        .chain(&table.checks)
        .collect();
    if checks.is_empty() {
        return Vec::new();
    }
    let changed_ids = changed_column_ids(table, document, sql, refused_by_id);
    let reason_of = |check: &Check| {
        let names =
            |column: &Column| names_column(dialect, &table.name, &check.expression, &column.name);
        let counter = table
            .columns
            .iter()
            .find(|column| !sql.takes_counters_in_checks() && counts(column, sql) && names(column));
        if let Some(counter) = counter {
            return Some(format!(
                "names the AUTO_INCREMENT column {}, which {database} refuses",
                counter.name
            ));
        }
        let changed = table
            .columns
            .iter()
            .find(|column| changed_ids.contains(column.id.as_str()) && names(column));
        if let Some(changed) = changed {
            return Some(format!(
                "names the column {}, which a foreign key changes, and {database} refuses that",
                changed.name
            ));
        }
        if let Some(foreign_part) = foreign_part_of(dialect, &check.expression) {
            return Some(format!(
                "uses {foreign_part}, which {database} does not have"
            ));
        }
        if !sql.has_enum_types() {
            return None;
        }
        compared_with_no_value(dialect, table, &check.expression, &document.schema.enums).map(
            |(column, text)| {
                format!(
                    "compares the enum {} with '{text}', which is none of its values",
                    column.name
                )
            },
        )
    };
    checks
        .into_iter()
        .filter_map(|check| Some((check, reason_of(check)?)))
        .collect()
}

/// What of a default only another database has.
fn foreign_part_of_default(default: Option<&ColumnDefault>, dialect: Dialect) -> Option<String> {
    match default {
        Some(ColumnDefault::Expression { value }) => foreign_part_of(dialect, value),
        _ => None,
    }
}

/// How many letters of a long text an index has where the diagram says none and the database asks.
const INDEXED_LETTERS: f64 = 255.0;

/// The ids and names of the long texts that a plain index names without a length, where the
/// database needs one (`wholeTextsOf`).
fn whole_texts_of<'table>(
    index: &Index,
    table: &'table Table,
    dialect: Dialect,
    sql: &dyn SqlDialect,
) -> Vec<&'table Column> {
    let is_full_text = index
        .method
        .as_deref()
        .is_some_and(|method| method.eq_ignore_ascii_case("fulltext"));
    if !sql.indexes_start_of_text() || index.kind != IndexKind::Index || is_full_text {
        return Vec::new();
    }
    index
        .parts
        .iter()
        .filter_map(|part| {
            let IndexPart::Column {
                column_id,
                length: None,
                ..
            } = part
            else {
                return None;
            };
            let column = table
                .columns
                .iter()
                .find(|column| column.id == *column_id)?;
            let ColumnType::Named {
                name,
                array_dims: 0,
                ..
            } = &column.column_type
            else {
                return None;
            };
            let catalog_type = find_catalog_type(dialect, name)?;
            (catalog_type.family == TypeFamily::Text || catalog_type.name.ends_with("blob"))
                .then_some(column)
        })
        .collect()
}

/// What comments say of a table's columns, checks and indexes otherwise than the diagram
/// (`refusedPartTexts`).
pub(super) fn refused_part_texts(
    table: &Table,
    document: &Diagram,
    sql: &dyn SqlDialect,
    refused_by_id: &RefusedActionsById,
) -> Vec<String> {
    let dialect = document.dialect;
    let database = dialect.display_name();
    let mut texts: Vec<String> = refused_counters(table, dialect, sql)
        .into_iter()
        .map(|(position, reason)| {
            let name = &table.columns[position].name;
            format!("The column {name} does not count, since {reason}")
        })
        .collect();
    texts.extend(table.columns.iter().filter_map(|column| {
        let default = column.default.as_ref();
        let foreign_part = foreign_part_of_default(default, dialect)?;
        let Some(ColumnDefault::Expression { value }) = default else {
            return None;
        };
        Some(format!(
            "The default of the column {} ({value}) uses {foreign_part}, which {database} does not have, so it is not written",
            column.name
        ))
    }));
    let checks = refused_checks(table, document, sql, refused_by_id);
    texts.extend(checks.into_iter().map(|(check, reason)| {
        let name = match check.name.as_deref() {
            Some(name) if !name.is_empty() => format!(" {name}"),
            _ => String::new(),
        };
        format!(
            "The check{name} ({}) {reason}, so it is not written",
            check.expression
        )
    }));
    for index in &table.indexes {
        for column in whole_texts_of(index, table, dialect, sql) {
            let index_name = index
                .name
                .clone()
                .unwrap_or_else(|| format!("on {}", column.name));
            texts.push(format!(
                "The index {index_name} has the first {INDEXED_LETTERS} letters of {}, since {database} indexes no whole text",
                column.name
            ));
        }
    }
    texts
}

/// Puts the pairs of a foreign key in the order of the key it points to, which means the same.
/// Nothing changes when they are in the order of a key already or no key has exactly these columns.
fn put_in_key_order(relationship: &mut Relationship, to_table: &Table) {
    let to_ids = &relationship.to.column_ids;
    let from_ids = &relationship.from.column_ids;
    if to_ids.len() < 2 || from_ids.len() != to_ids.len() {
        return;
    }
    // An expression and the start of a column are nothing a foreign key can point to.
    let unique_keys = to_table
        .indexes
        .iter()
        .filter(|index| index.kind == IndexKind::Unique)
        .filter_map(|index| {
            index
                .parts
                .iter()
                .map(|part| match part {
                    IndexPart::Column {
                        column_id,
                        length: None,
                        ..
                    } => Some(column_id.clone()),
                    _ => None,
                })
                .collect::<Option<Vec<Id>>>()
        });
    let keys: Vec<Vec<Id>> = std::iter::once(primary_key_column_ids(to_table))
        .chain(unique_keys)
        .filter(|key| {
            key.len() == to_ids.len()
                && to_ids.iter().all(|column_id| key.contains(column_id))
                && key.iter().all(|column_id| to_ids.contains(column_id))
        })
        .collect();
    if keys.contains(to_ids) {
        return;
    }
    let Some(first_key) = keys.into_iter().next() else {
        return;
    };
    let ordered_from_ids: Vec<Id> = first_key
        .iter()
        .filter_map(|column_id| to_ids.iter().position(|to_id| to_id == column_id))
        .map(|position| from_ids[position].clone())
        .collect();
    relationship.from.column_ids = ordered_from_ids;
    relationship.to.column_ids = first_key;
}

/// Whether the database refuses the whole table, since it has no columns.
pub(super) fn is_refused_table(table: &Table, sql: &dyn SqlDialect) -> bool {
    table.columns.is_empty() && !sql.creates_tables_without_columns()
}

/// What a comment says of a table that is refused.
pub(super) fn refused_table_text(table: &Table, dialect: Dialect) -> String {
    format!(
        "The table {} has no columns, which {} refuses, so it is not created",
        table.name,
        dialect.display_name()
    )
}

/// What a comment says of a column whose enum is refused.
pub(super) fn refused_enum_text(column: &Column, dialect: Dialect) -> String {
    format!(
        "The column {} is an enum without values, which {} refuses, so it is a varchar(255)",
        column.name,
        dialect.display_name()
    )
}

/// A foreign key as a comment names it.
pub(super) fn foreign_key_text(relationship: &Relationship, from: &Table, to: &Table) -> String {
    let names_of = |table: &Table, column_ids: &[Id]| {
        let names: Vec<&str> = column_ids
            .iter()
            .map(|column_id| {
                table
                    .columns
                    .iter()
                    .find(|column| column.id == *column_id)
                    .map_or(column_id.as_str(), |column| column.name.as_str())
            })
            .collect();
        names.join(", ")
    };
    let name = match relationship.name.as_deref() {
        Some(name) if !name.is_empty() => format!(" {name}"),
        _ => String::new(),
    };
    format!(
        "The foreign key{name} ({}) to {} ({})",
        names_of(from, &relationship.from.column_ids),
        to.name,
        names_of(to, &relationship.to.column_ids)
    )
}

/// What comments say of a foreign key's actions that are refused, one text each.
pub(super) fn refused_action_texts(
    relationship: &Relationship,
    from: &Table,
    to: &Table,
    refused_by_id: &RefusedActionsById,
) -> Vec<String> {
    let Some(refused) = refused_by_id.get(&relationship.id) else {
        return Vec::new();
    };
    [
        ("ON DELETE", relationship.on_delete, &refused.on_delete),
        ("ON UPDATE", relationship.on_update, &refused.on_update),
    ]
    .into_iter()
    .filter_map(|(event, action, reason)| {
        Some(format!(
            "{} has no {event} {}, {}",
            foreign_key_text(relationship, from, to),
            referential_action_words(action?),
            reason.as_ref()?
        ))
    })
    .collect()
}

/// Everything each table's SQL has otherwise than the diagram, one text each, by the table's id; a
/// table without any is not in it (`refusedTextsByTable`).
fn refused_texts_by_table(
    document: &Diagram,
    sql: &dyn SqlDialect,
    refused_by_id: &RefusedActionsById,
) -> HashMap<Id, Vec<String>> {
    let schema = &document.schema;
    let dialect = document.dialect;
    let mut action_texts = refused_action_texts_by_table(document, refused_by_id);
    let mut texts_of = |table: &Table| {
        if is_refused_table(table, sql) {
            return vec![refused_table_text(table, dialect)];
        }
        let mut texts: Vec<String> = table
            .columns
            .iter()
            .filter(|column| is_refused_enum(column, &schema.enums, sql))
            .map(|column| refused_enum_text(column, dialect))
            .collect();
        texts.extend(refused_part_texts(table, document, sql, refused_by_id));
        texts.extend(action_texts.remove(table.id.as_str()).unwrap_or_default());
        texts
    };
    schema
        .tables
        .iter()
        .map(|table| (table.id.clone(), texts_of(table)))
        .filter(|(_, texts)| !texts.is_empty())
        .collect()
}

/// What comments say of the refused actions, by the id of the table that has the foreign key. It goes
/// over the relationships once, since a large diagram has thousands of them and of tables.
fn refused_action_texts_by_table<'document>(
    document: &'document Diagram,
    refused_by_id: &RefusedActionsById,
) -> HashMap<&'document str, Vec<String>> {
    let mut texts_by_table: HashMap<&str, Vec<String>> = HashMap::new();
    if refused_by_id.is_empty() {
        return texts_by_table;
    }
    let tables_by_id = tables_by_id(document);
    for relationship in &document.schema.relationships {
        let from = tables_by_id.get(relationship.from.table_id.as_str());
        let to = tables_by_id.get(relationship.to.table_id.as_str());
        if let (Some(from), Some(to)) = (from, to) {
            let texts = refused_action_texts(relationship, from, to, refused_by_id);
            texts_by_table
                .entry(from.id.as_str())
                .or_default()
                .extend(texts);
        }
    }
    texts_by_table
}

/// Makes the copy of a table what its database takes, but for its foreign keys.
fn take_refused_out(
    table: &mut Table,
    whole_table: &Table,
    document: &Diagram,
    sql: &dyn SqlDialect,
    refused_by_id: &RefusedActionsById,
) {
    let dialect = document.dialect;
    let refused_checks = refused_checks(whole_table, document, sql, refused_by_id);
    let is_taken = |check: &Check| {
        !refused_checks
            .iter()
            .any(|(refused_check, _)| refused_check.id == check.id)
    };
    table.checks.retain(is_taken);
    let refused_positions: Vec<usize> = refused_counters(whole_table, dialect, sql)
        .into_iter()
        .map(|(position, _)| position)
        .collect();
    for (position, column) in table.columns.iter_mut().enumerate() {
        column.checks.retain(is_taken);
        column.auto_increment = counts(column, sql) && !refused_positions.contains(&position);
        if foreign_part_of_default(column.default.as_ref(), dialect).is_some() {
            column.default = None;
        }
        if is_refused_enum(column, &document.schema.enums, sql) {
            // A text of any value, which may have a key and a default.
            column.column_type = ColumnType::Named {
                name: "varchar".to_owned(),
                params: vec![TypeParameter::Number(255.0)],
                array_dims: 0,
                values: None,
            };
        }
    }
    if let Some(records) = &mut table.records {
        let lost_counters: Vec<_> = refused_positions
            .iter()
            .map(|position| {
                let column = &whole_table.columns[*position];
                let counting = column.identity.clone().unwrap_or(DEFAULT_IDENTITY);
                (column, counting)
            })
            .collect();
        add_counted_values(records, &lost_counters);
    }
    for index in &mut table.indexes {
        let text_ids: Vec<&str> = whole_texts_of(index, whole_table, dialect, sql)
            .into_iter()
            .map(|column| column.id.as_str())
            .collect();
        for part in &mut index.parts {
            if let IndexPart::Column {
                column_id, length, ..
            } = part
                && length.is_none()
                && text_ids.contains(&column_id.as_str())
            {
                *length = Some(INDEXED_LETTERS);
            }
        }
    }
}

/// The diagram as its database takes it.
pub(super) fn document_without_refused(document: &Diagram, sql: &dyn SqlDialect) -> Diagram {
    copy_without_refused(document, sql, &refused_actions(document, sql))
}

/// The diagram as its database takes it, and what comments say of each table that differs, by its id. A
/// diagram of which nothing is refused is not copied, which takes long for a large one.
pub(super) fn taken_by_database<'document>(
    document: &'document Diagram,
    sql: &dyn SqlDialect,
) -> (Cow<'document, Diagram>, HashMap<Id, Vec<String>>) {
    let refused_by_id = refused_actions(document, sql);
    let texts = refused_texts_by_table(document, sql, &refused_by_id);
    // These two change a diagram without a comment: the order of a key, and how a column counts.
    let changes_silently = sql.orders_foreign_keys() || sql.counts_one_column();
    let taken = if texts.is_empty() && !changes_silently {
        Cow::Borrowed(document)
    } else {
        Cow::Owned(copy_without_refused(document, sql, &refused_by_id))
    };
    (taken, texts)
}

fn copy_without_refused(
    document: &Diagram,
    sql: &dyn SqlDialect,
    refused_by_id: &RefusedActionsById,
) -> Diagram {
    let mut taken = document.clone();
    for (table, whole_table) in taken.schema.tables.iter_mut().zip(&document.schema.tables) {
        take_refused_out(table, whole_table, document, sql, refused_by_id);
    }
    let ordered_tables = sql.orders_foreign_keys().then(|| tables_by_id(document));
    for relationship in &mut taken.schema.relationships {
        if let Some(refused) = refused_by_id.get(&relationship.id) {
            if refused.on_delete.is_some() {
                relationship.on_delete = None;
            }
            if refused.on_update.is_some() {
                relationship.on_update = None;
            }
        }
        let to = ordered_tables
            .as_ref()
            .and_then(|tables| tables.get(relationship.to.table_id.as_str()));
        if let Some(to) = to {
            put_in_key_order(relationship, to);
        }
    }
    taken
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::export::sql::{MySqlDialect, PostgreSqlDialect};
    use crate::file_format::read_document;

    fn online_shop(text: &str) -> Diagram {
        let read = read_document(text.as_bytes()).expect("the online shop is readable");
        read.diagram
    }

    // AC: DR-08.7
    #[test]
    fn a_diagram_of_which_nothing_is_refused_is_written_without_a_copy() {
        let shop = online_shop(include_str!(
            "../../../../packages/core-protocol/fixtures/online-shop/postgresql.dbts.json"
        ));
        let (taken, texts) = taken_by_database(&shop, &PostgreSqlDialect);
        assert!(matches!(taken, Cow::Borrowed(_)));
        assert!(texts.is_empty());
        // A copy would be the same.
        assert!(document_without_refused(&shop, &PostgreSqlDialect) == shop);
    }

    // AC: DR-08.7
    #[test]
    fn a_refused_action_is_taken_out_of_a_copy_and_told_at_its_own_table() {
        let mut shop = online_shop(include_str!(
            "../../../../packages/core-protocol/fixtures/online-shop/mysql.dbts.json"
        ));
        let (_, texts_before) = taken_by_database(&shop, &MySqlDialect);
        let relationship = &mut shop.schema.relationships[0];
        relationship.on_delete = Some(ReferentialAction::SetDefault);
        let from_id = relationship.from.table_id.clone();
        let (taken, mut texts) = taken_by_database(&shop, &MySqlDialect);
        assert_eq!(taken.schema.relationships[0].on_delete, None);
        let told = texts.remove(&from_id).expect("the table has a comment");
        let refused = told
            .iter()
            .filter(|text| text.contains("has no ON DELETE SET DEFAULT"));
        assert_eq!(refused.count(), 1);
        // Every other table says what it said before.
        let mut others = texts_before;
        others.remove(&from_id);
        assert_eq!(texts, others);
    }
}
