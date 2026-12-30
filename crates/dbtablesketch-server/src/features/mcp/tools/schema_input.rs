//! The schema a tool takes: exactly one of `ddl`, `dbml` and `patch`, and the `dialect`, read by the rules of
//! `POST /v1/diagrams` (AP-06.3).

use std::borrow::Cow;

use serde_json::Value;

use crate::error::{AppError, FieldError};
use crate::features::api::creating::{CreateDiagramFields, ONE_INPUT_REQUIRED};
use crate::features::diagram_making::service::DiagramOrder;
use crate::features::mcp::arguments::Arguments;

/// As `/v1` says it, but for the tools, which take no document.
const ONE_SCHEMA_REQUIRED: FieldError = FieldError {
    field: Cow::Borrowed("ddl, dbml, patch"),
    code: "one_input_required",
    message: "Give exactly one of these three.",
};

/// What to make of the arguments. What is wrong with them is told by [`Arguments::finish`], but for a patch
/// over the import's limit, which is refused here.
pub fn take_diagram_order(arguments: &mut Arguments) -> Result<Option<DiagramOrder>, AppError> {
    take_order(arguments, Value::Null)
}

/// As [`take_diagram_order`], for a tool that takes a `name` too.
pub fn take_named_diagram_order(
    arguments: &mut Arguments,
) -> Result<Option<DiagramOrder>, AppError> {
    let name = arguments.take("name").unwrap_or_default();
    take_order(arguments, name)
}

fn take_order(arguments: &mut Arguments, name: Value) -> Result<Option<DiagramOrder>, AppError> {
    let mut take = |name| arguments.take(name).unwrap_or_default();
    let fields = CreateDiagramFields {
        ddl: take("ddl"),
        dbml: take("dbml"),
        patch: take("patch"),
        dialect: take("dialect"),
        document: Value::Null,
        name,
    };
    let read = match fields.read() {
        Ok(order) => Ok(order),
        Err(AppError::InvalidFields(field_errors)) => {
            Err(field_errors.into_iter().map(for_a_tool).collect())
        }
        Err(refusal) => return Err(refusal),
    };
    Ok(arguments.check(read))
}

fn for_a_tool(field_error: FieldError) -> FieldError {
    if field_error.code == ONE_INPUT_REQUIRED.code {
        ONE_SCHEMA_REQUIRED
    } else {
        field_error
    }
}
