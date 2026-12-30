//! The field `patch` of a request to `/v1`, which makes a diagram or proposes a change of one, and what is
//! told when there is no patch in it.

use std::borrow::Cow;

use serde_json::Value;

use crate::error::FieldError;
use crate::features::diagram_making::patch_input::{PatchProblem, read_patch};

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

/// Why there is no input to work with.
pub(super) enum InputProblem {
    /// A field is wrong: 422 `invalid_fields`.
    Field(FieldError),
    /// It is over the import's limit: 413 `schema_too_large`.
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

/// The operations of the patch in this field.
pub(super) fn read_patch_field(patch: Value) -> Result<Vec<Value>, InputProblem> {
    Ok(read_patch(patch)?)
}
