//! The diagram a call names by its id, and what the tools say about the addresses of one.

use std::borrow::Cow;

use serde_json::Value;

use crate::error::{AppError, FieldError};
use crate::features::api::token_bearer::TokenBearer;
use crate::features::diagrams::repository::DiagramListEntry;
use crate::features::diagrams::service::{DiagramService, diagram_not_found};
use crate::features::mcp::arguments::Arguments;
use crate::features::mcp::tool_answer::ToolFailure;

/// The most characters of an id the tools take. The app's own ids have 36, but any text can be one, and
/// an answer that holds it has a longest length.
pub const LONGEST_DIAGRAM_ID: usize = 200;

/// Behind addresses that are paths, since the admin has set no public URL.
pub const PATHS_SENTENCE: &str = "The addresses are paths on this server, since its admin has set no \
    public URL: the address you reach the server at goes in front of them.";

const DIAGRAM_ID_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("diagram_id"),
    code: "diagram_id_invalid",
    message: "Give the id of a diagram, as list_diagrams answers it.",
};

/// Whether the tools take this id.
pub fn is_short_enough(diagram_id: &str) -> bool {
    diagram_id.chars().nth(LONGEST_DIAGRAM_ID).is_none()
}

/// The id a call has to name.
pub fn take_diagram_id(arguments: &mut Arguments) -> Option<String> {
    arguments.take_required(DIAGRAM_ID_INVALID, |value| match value {
        Value::String(diagram_id) => Some(diagram_id),
        _ => None,
    })
}

/// The diagram with this id, when the token's person can open it in the token's place at this moment.
/// Every other id has one answer, whatever the reason is (MC-03.7).
pub async fn find_diagram(
    diagram_service: &DiagramService,
    bearer: &TokenBearer,
    diagram_id: &str,
) -> Result<DiagramListEntry, ToolFailure> {
    let found = if is_short_enough(diagram_id) {
        let team_id = bearer.team_id.as_deref();
        diagram_service
            .find_in_place(&bearer.person, team_id, diagram_id)
            .await
    } else {
        Err(diagram_not_found())
    };
    found.map_err(finding_failure)
}

/// The refusal of a call about a diagram, which says for `not_found` where the ids are.
pub fn finding_failure(error: AppError) -> ToolFailure {
    ToolFailure {
        explanation: matches!(error, AppError::NotFound { .. })
            .then(|| "list_diagrams has the diagrams you can open.".to_owned()),
        error,
        next_step: None,
    }
}
