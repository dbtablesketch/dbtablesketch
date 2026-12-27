//! Column operations (`column-operations.ts` in the TypeScript core). Deleting a column removes
//! its index parts (and indexes left with none), the relationships that use it and its sample
//! data values (`09-core-interface.md`, Operations).

use serde_json::{Map, Value};

use super::check_expressions::rename_column_in_checks;
use super::delete_objects::delete_column;
use super::primary_key::{PrimaryKeyException, require_no_other_primary_key};
use super::{Operation, OperationContext};
use crate::defaults::build_column;
use crate::document_lookup::{
    ObjectKind, require_column, require_enum_reference, require_table, require_unused_ids,
};
use crate::editing::ListOwner;
use crate::field_checks::{COLUMN_FIELD_CHECKS, is_whole_number, with_field_changes};
use crate::identity_columns::{settle_new_identity, settle_updated_identity};
use crate::protocol::{CoreFailure, ErrorCode};

/// A position in a list from an operation's `index`: a whole number up to `largest`.
fn require_list_position(
    context: &OperationContext<'_>,
    value: Option<&Value>,
    largest: usize,
    place: &str,
) -> Result<usize, CoreFailure> {
    let position = value.and_then(Value::as_f64);
    match position.map(|position| context.settled_position(position, largest)) {
        Some(position) if value.is_some_and(is_whole_number) && position <= largest as f64 => {
            Ok(position as usize)
        }
        _ => {
            let mut details = Map::new();
            if let Some(value) = value {
                details.insert("index".to_string(), value.clone());
            }
            Err(CoreFailure::with_details(
                ErrorCode::InvalidOp,
                format!("{place}: index must be a whole number from 0 to {largest}"),
                details,
            ))
        }
    }
}

/// `column.add { table_id, index?, column }`.
pub struct ColumnAdd;

impl Operation for ColumnAdd {
    fn name(&self) -> &'static str {
        "column.add"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let table_position = require_table(document, operation.get("table_id"))?;
        let mut column = build_column(
            operation.get("column"),
            "column.add",
            &document.settings.default_column_type,
        )?;
        let check_ids = column.checks.iter().map(|check| check.id.as_str());
        require_unused_ids(
            document,
            std::iter::once(column.id.as_str()).chain(check_ids),
        )?;
        require_enum_reference(document, &column)?;
        let table = &document.schema.tables[table_position];
        settle_new_identity(table, &mut column, document.dialect)?;
        let column_count = table.columns.len();
        let position = match operation.get("index") {
            None => column_count,
            Some(index) => require_list_position(context, Some(index), column_count, "column.add")?,
        };
        let touched = [column.id.clone(), table.id.clone()];
        context.recorder.insert_at(
            context.document,
            ListOwner::Table(table_position),
            position,
            column,
        );
        context.change.touch(touched.iter().map(String::as_str));
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `column.update { id, set }`. A new name is written in the table's checks too (CO-20.6).
pub struct ColumnUpdate;

impl Operation for ColumnUpdate {
    fn name(&self) -> &'static str {
        "column.update"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let place = require_column(document, operation.get("id"))?;
        let table = place.table(document);
        let column = place.column(document);
        let fields = operation.get("set");
        let sets_primary_key =
            fields.and_then(|fields| fields.get("primary_key")) == Some(&Value::Bool(true));
        if sets_primary_key && !column.primary_key {
            require_no_other_primary_key(
                table,
                PrimaryKeyException {
                    column_id: Some(&column.id),
                    ..PrimaryKeyException::default()
                },
            )?;
        }
        let mut updated =
            with_field_changes(column, fields, &COLUMN_FIELD_CHECKS, "column.update")?;
        require_enum_reference(document, &updated)?;
        settle_updated_identity(table, column, &mut updated, fields, document.dialect)?;
        let touched = [column.id.clone(), table.id.clone()];
        let previous_name = column.name.clone();
        let column_position = place.column_position;
        context.recorder.replace_at(
            context.document,
            ListOwner::Table(place.table_position),
            column_position,
            updated,
        );
        context.change.touch(touched.iter().map(String::as_str));
        rename_column_in_checks(
            context,
            place.table_position,
            column_position,
            &previous_name,
        );
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `column.delete { id }`, with its index parts, relationships and sample data values.
pub struct ColumnDelete;

impl Operation for ColumnDelete {
    fn name(&self) -> &'static str {
        "column.delete"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        delete_column(context, operation.get("id"))
    }
}

/// `column.move { id, index }`: reorders a column within its table.
pub struct ColumnMove;

impl Operation for ColumnMove {
    fn name(&self) -> &'static str {
        "column.move"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let place = require_column(document, operation.get("id"))?;
        let table = place.table(document);
        let largest = table.columns.len() - 1;
        let target =
            require_list_position(context, operation.get("index"), largest, "column.move")?;
        let touched = [place.column(document).id.clone(), table.id.clone()];
        context.recorder.move_to(
            context.document,
            ObjectKind::Column,
            ListOwner::Table(place.table_position),
            place.column_position,
            target,
        );
        context.change.touch(touched.iter().map(String::as_str));
        context.change.mark_schema_changed();
        Ok(())
    }
}
