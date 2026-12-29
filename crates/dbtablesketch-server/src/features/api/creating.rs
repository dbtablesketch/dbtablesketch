//! `POST /v1/diagrams` (AP-06): a diagram made from SQL, DBML, a document or a patch, as the app's import
//! and links make it, and stored in the token's place.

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
use super::idempotency::{GivenIdempotencyKey, KeyedRequest};
use super::json_body::{HashedJsonBody, RequestFields};
use super::reference::DIALECT_INVALID;
use super::route_rules::DIAGRAMS_PATH;
use super::routes::V1_PATH;
use super::token_bearer::TokenBearer;
use crate::error::{AppError, FieldError};
use crate::features::diagram_making::patch_input::{PatchProblem, read_patch};
use crate::features::diagram_making::service::{DiagramMakingService, DiagramOrder};
use crate::features::diagram_making::{DiagramInput, MakingError, RefusalReason, RefusedInput};

/// What a body without an input, or with more than one, answers with.
const ONE_INPUT_REQUIRED: FieldError = FieldError {
    field: Cow::Borrowed("body"),
    code: "one_input_required",
    message: "Give exactly one of ddl, dbml, document and patch.",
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

const PATCH_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("patch"),
    code: "patch_invalid",
    message: "Give { \"ops\": [...] } with at least one operation, and no field but version beside it.",
};

const PATCH_TOO_DEEP: FieldError = FieldError {
    field: Cow::Borrowed("patch"),
    code: "patch_too_deep",
    message: "The operations are nested too deep.",
};

/// What a patch of another version of the format answers with (AL-03.4).
const PATCH_VERSION_UNKNOWN: FieldError = FieldError {
    field: Cow::Borrowed("patch.version"),
    code: "patch_version_unknown",
    message: "This server reads version 1 of the patch format.",
};

const NAME_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("name"),
    code: "name_invalid",
    message: "Give a text that is not blank, or leave name out.",
};

/// What a patch without a dialect answers with: it shows none that could be found.
const DIALECT_REQUIRED: FieldError = FieldError {
    field: Cow::Borrowed("dialect"),
    code: "dialect_required",
    message: "A patch needs a dialect: mysql, mariadb, postgresql, sqlserver or sqlite.",
};

const DIALECT_NOT_ALLOWED: FieldError = FieldError {
    field: Cow::Borrowed("dialect"),
    code: "dialect_not_allowed",
    message: "A document has its own dialect, so leave this one out.",
};

/// The body as it was sent. A field that is `null` counts as left out.
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct CreateDiagramFields {
    ddl: Value,
    dbml: Value,
    document: Value,
    patch: Value,
    name: Value,
    dialect: Value,
}

impl RequestFields for CreateDiagramFields {
    const FIELD_NAMES: &'static [&'static str] =
        &["ddl", "dbml", "document", "patch", "name", "dialect"];
}

impl CreateDiagramFields {
    /// With more than one input it is open which one is meant, so the dialect is not at fault.
    fn dialect_rule(&self) -> DialectRule {
        let has_text = !(self.ddl.is_null() && self.dbml.is_null());
        match (has_text, self.document.is_null(), self.patch.is_null()) {
            (false, false, true) => DialectRule::NotAllowed,
            (false, true, false) => DialectRule::Required,
            _ => DialectRule::Optional,
        }
    }

    /// What to make; 422 `invalid_fields` with every field that is wrong, 413 `schema_too_large` for a
    /// patch over the import's limit.
    fn read(self) -> Result<DiagramOrder, AppError> {
        let mut field_errors = Vec::new();
        let dialect_rule = self.dialect_rule();
        let input = match read_input(self.ddl, self.dbml, self.document, self.patch) {
            Ok(input) => Some(input),
            Err(InputProblem::TooLarge) => return Err(AppError::SchemaTooLarge),
            Err(InputProblem::Field(error)) => {
                field_errors.push(error);
                None
            }
        };
        let name = read_name(self.name)
            .map_err(|error| field_errors.push(error))
            .ok();
        let dialect = read_dialect(self.dialect, dialect_rule)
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

/// Why there is no input to make a diagram from.
enum InputProblem {
    Field(FieldError),
    TooLarge,
}

impl From<FieldError> for InputProblem {
    fn from(error: FieldError) -> Self {
        Self::Field(error)
    }
}

impl From<PatchProblem> for InputProblem {
    fn from(problem: PatchProblem) -> Self {
        Self::Field(match problem {
            PatchProblem::TooLarge => return Self::TooLarge,
            PatchProblem::OtherVersion => PATCH_VERSION_UNKNOWN,
            PatchProblem::WrongShape => PATCH_INVALID,
            PatchProblem::TooDeep => PATCH_TOO_DEEP,
        })
    }
}

/// The one input. Whether a document is one the core says, with codes of its own (SV-06.7).
fn read_input(
    ddl: Value,
    dbml: Value,
    document: Value,
    patch: Value,
) -> Result<DiagramInput, InputProblem> {
    match (ddl, dbml, document, patch) {
        (Value::String(text), Value::Null, Value::Null, Value::Null) => Ok(DiagramInput::Sql(text)),
        (Value::Null, Value::String(text), Value::Null, Value::Null) => {
            Ok(DiagramInput::Dbml(text))
        }
        (Value::Null, Value::Null, Value::Null, Value::Null) => Err(ONE_INPUT_REQUIRED.into()),
        (_, Value::Null, Value::Null, Value::Null) => Err(DDL_INVALID.into()),
        (Value::Null, _, Value::Null, Value::Null) => Err(DBML_INVALID.into()),
        (Value::Null, Value::Null, document, Value::Null) => Ok(DiagramInput::Document(document)),
        (Value::Null, Value::Null, Value::Null, patch) => {
            Ok(DiagramInput::Patch(read_patch(patch)?))
        }
        _ => Err(ONE_INPUT_REQUIRED.into()),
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

/// Whether `dialect` goes with the input (AP-06.3).
#[derive(Clone, Copy)]
enum DialectRule {
    /// The text may show one.
    Optional,
    /// A patch shows none.
    Required,
    /// A document has its own.
    NotAllowed,
}

fn read_dialect(dialect: Value, rule: DialectRule) -> Result<Option<Dialect>, FieldError> {
    match rule {
        DialectRule::NotAllowed if !dialect.is_null() => Err(DIALECT_NOT_ALLOWED),
        DialectRule::Required if dialect.is_null() => Err(DIALECT_REQUIRED),
        _ => serde_json::from_value(dialect).map_err(|_| DIALECT_INVALID),
    }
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
/// diagram, SV-06.7's codes for a wrong document, 413 `schema_too_large` for an input over the import's
/// limit and `diagram_too_large` for a body or a diagram over the server's, 503 `busy` when too many
/// imports run. A refusal stores nothing. Sent again with the same `Idempotency-Key` it answers 201 with
/// the first diagram as it is now, without what the import left out, which nothing keeps (AP-06.6).
pub async fn create_diagram(
    State(diagram_making): State<DiagramMakingService>,
    State(public_addresses): State<PublicAddresses>,
    token_bearer: TokenBearer,
    GivenIdempotencyKey(key): GivenIdempotencyKey,
    HashedJsonBody { fields, body_hash }: HashedJsonBody<CreateDiagramFields>,
) -> Result<impl IntoResponse, AppError> {
    let order = fields.read()?;
    let keyed_request = key.map(|key| KeyedRequest {
        token_id: token_bearer.token_id,
        key,
        body_hash,
    });
    let stored = diagram_making
        .make_and_store(
            &token_bearer.person,
            token_bearer.team_id.as_deref(),
            order,
            keyed_request,
        )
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
        operation_index,
        ..
    } = match error {
        MakingError::Failed(error) => return error,
        MakingError::Refused(refused) => refused,
    };
    let message = match reason {
        RefusalReason::TooLarge => return AppError::SchemaTooLarge,
        RefusalReason::NoDialect => return AppError::InvalidFields(vec![DIALECT_REQUIRED]),
        RefusalReason::NotADocument => return AppError::InvalidDocument,
        RefusalReason::DocumentTooNew => return AppError::FormatTooNew,
        RefusalReason::UnknownObject => {
            "This operation names an object that no operation before it made."
        }
        RefusalReason::Conflict => {
            "This operation clashes with what the operations before it made."
        }
        RefusalReason::Unreadable if operation_index.is_some() => {
            "This operation is not one of the patch format, or breaks one of its rules."
        }
        RefusalReason::Unreadable => "The input cannot be read.",
        RefusalReason::ZeroByte => "The diagram's name or description has a zero byte.",
        RefusalReason::NoTables => "The input holds no table that can be read.",
    };
    AppError::InvalidSchema {
        message: message.into(),
        line,
        column,
        operation_index,
    }
}
