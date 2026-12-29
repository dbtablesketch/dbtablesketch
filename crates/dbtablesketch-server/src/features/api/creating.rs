//! `POST /v1/diagrams` (AP-06): a diagram made from SQL or DBML, as the app's import makes it, and stored
//! in the token's place.

use std::borrow::Cow;

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use axum::http::header::LOCATION;
use axum::response::IntoResponse;
use dbtablesketch_core::field_checks::is_non_blank_text;
use dbtablesketch_core::import::{ImportWarning, SkippedStatement};
use dbtablesketch_core::model::Dialect;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::dto::{DataBody, PublicAddresses, V1DiagramBody};
use super::json_body::{JsonBody, RequestFields};
use super::reference::DIALECT_INVALID;
use super::route_rules::DIAGRAMS_PATH;
use super::routes::V1_PATH;
use super::token_bearer::TokenBearer;
use crate::error::{AppError, FieldError};
use crate::features::diagram_making::service::{DiagramMakingService, DiagramOrder};
use crate::features::diagram_making::{DiagramInput, MakingError, RefusalReason, RefusedInput};

/// What a body without an input, or with more than one, answers with.
const ONE_INPUT_REQUIRED: FieldError = FieldError {
    field: Cow::Borrowed("body"),
    code: "one_input_required",
    message: "Give either ddl or dbml.",
};

const DDL_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("ddl"),
    code: "ddl_invalid",
    message: "Give the SQL as a text.",
};

const DBML_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("dbml"),
    code: "dbml_invalid",
    message: "Give the DBML as a text.",
};

const NAME_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("name"),
    code: "name_invalid",
    message: "Give a text that is not blank, or leave name out.",
};

/// The body as it was sent. A field that is `null` counts as left out.
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct CreateDiagramFields {
    ddl: Value,
    dbml: Value,
    name: Value,
    dialect: Value,
}

impl RequestFields for CreateDiagramFields {
    const FIELD_NAMES: &'static [&'static str] = &["ddl", "dbml", "name", "dialect"];
}

impl CreateDiagramFields {
    /// What to make; 422 `invalid_fields` with every field that is wrong.
    fn read(self) -> Result<DiagramOrder, AppError> {
        let mut field_errors = Vec::new();
        let input = read_input(self.ddl, self.dbml)
            .map_err(|error| field_errors.push(error))
            .ok();
        let name = read_name(self.name)
            .map_err(|error| field_errors.push(error))
            .ok();
        let dialect = read_dialect(self.dialect)
            .map_err(|error| field_errors.push(error))
            .ok();
        match (input, name, dialect) {
            (Some(input), Some(name), Some(dialect)) => Ok(DiagramOrder {
                input,
                name,
                dialect,
            }),
            _ => Err(AppError::InvalidFields(field_errors)),
        }
    }
}

fn read_input(ddl: Value, dbml: Value) -> Result<DiagramInput, FieldError> {
    match (ddl, dbml) {
        (Value::String(text), Value::Null) => Ok(DiagramInput::Sql(text)),
        (Value::Null, Value::String(text)) => Ok(DiagramInput::Dbml(text)),
        (Value::Null, Value::Null) => Err(ONE_INPUT_REQUIRED),
        (_, Value::Null) => Err(DDL_INVALID),
        (Value::Null, _) => Err(DBML_INVALID),
        _ => Err(ONE_INPUT_REQUIRED),
    }
}

/// The core's rule for a diagram's name. PostgreSQL takes no zero byte in a text, and nobody can type one
/// in the editor.
fn read_name(name: Value) -> Result<Option<String>, FieldError> {
    let is_valid = is_non_blank_text(&name);
    match name {
        Value::Null => Ok(None),
        Value::String(text) if is_valid && !text.contains('\0') => Ok(Some(text)),
        _ => Err(NAME_INVALID),
    }
}

fn read_dialect(dialect: Value) -> Result<Option<Dialect>, FieldError> {
    serde_json::from_value(dialect).map_err(|_| DIALECT_INVALID)
}

/// One entry of the import log.
#[derive(Debug, Serialize)]
struct ImportNoteBody {
    /// The line of the input, `null` when it is about none.
    line: Option<u64>,
    /// What was changed or left out.
    message: String,
}

impl From<ImportWarning> for ImportNoteBody {
    fn from(warning: ImportWarning) -> Self {
        Self {
            line: warning.line,
            message: warning.message,
        }
    }
}

impl From<SkippedStatement> for ImportNoteBody {
    fn from(skipped: SkippedStatement) -> Self {
        Self {
            line: skipped.line,
            message: skipped.statement,
        }
    }
}

/// The new diagram, with what the import did not keep (AP-06.5).
#[derive(Debug, Serialize)]
struct CreatedDiagramBody {
    #[serde(flatten)]
    diagram: V1DiagramBody,
    warnings: Vec<ImportNoteBody>,
    skipped: Vec<ImportNoteBody>,
}

/// `POST /v1/diagrams` (AP-06.1): 201 with the stored diagram and its address in `Location`; 422
/// `invalid_fields` for a body without exactly one input, 422 `invalid_schema` for an input that makes no
/// diagram, 413 `schema_too_large` for one over the import's limit. A refusal stores nothing.
pub async fn create_diagram(
    State(diagram_making): State<DiagramMakingService>,
    State(public_addresses): State<PublicAddresses>,
    token_bearer: TokenBearer,
    JsonBody(fields): JsonBody<CreateDiagramFields>,
) -> Result<impl IntoResponse, AppError> {
    let order = fields.read()?;
    let stored = diagram_making
        .make_and_store(&token_bearer.person, token_bearer.team_id.as_deref(), order)
        .await
        .map_err(making_error)?;
    let location = format!("{V1_PATH}{DIAGRAMS_PATH}/{}", stored.entry.id);
    let data = CreatedDiagramBody {
        diagram: V1DiagramBody::from_entry(stored.entry, &public_addresses)?,
        warnings: stored.warnings.into_iter().map(Into::into).collect(),
        skipped: stored.skipped.into_iter().map(Into::into).collect(),
    };
    Ok((
        StatusCode::CREATED,
        [(LOCATION, location)],
        Json(DataBody { data }),
    ))
}

/// The answer to an input that makes no diagram, in words of its own: the core's can quote the input
/// (AP-09.3).
fn making_error(error: MakingError) -> AppError {
    let RefusedInput {
        reason,
        line,
        column,
        ..
    } = match error {
        MakingError::Failed(error) => return error,
        MakingError::Refused(refused) => refused,
    };
    let message = match reason {
        RefusalReason::TooLarge => return AppError::SchemaTooLarge,
        RefusalReason::NoDialect => return AppError::InvalidFields(vec![DIALECT_INVALID]),
        RefusalReason::Unreadable => "The input cannot be read.",
        RefusalReason::NoTables => "The input holds no table that can be read.",
    };
    AppError::InvalidSchema {
        message,
        line,
        column,
    }
}
