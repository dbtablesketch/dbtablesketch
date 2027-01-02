//! The form of a tool's answer (MC-07.4): Markdown, and for what a call got wrong the code of `/v1`, what
//! is wrong and what to do next. Only an unexpected failure is an error of the protocol.

use rmcp::ErrorData;
use rmcp::model::{CallToolResult, ContentBlock};
use serde_json::json;

use crate::error::{AppError, FieldError, INTERNAL_ERROR_MESSAGE};

/// The most arguments an answer names one by one.
const MOST_NAMED_ARGUMENTS: usize = 20;

/// The most characters of an argument's name that an answer repeats: an unknown one is as long as the
/// agent made it.
const LONGEST_REPEATED_NAME: usize = 100;

/// Why a tool did not do what it was asked.
#[derive(Debug)]
pub struct ToolFailure {
    /// What `/v1` answers for the same mistake.
    pub error: AppError,
    /// What helps besides, as Markdown. What a person typed stands between marks in it.
    pub explanation: Option<String>,
    /// What to do next, where this tool knows better than [`next_step`] what helps.
    pub next_step: Option<&'static str>,
}

impl From<AppError> for ToolFailure {
    fn from(error: AppError) -> Self {
        Self {
            error,
            explanation: None,
            next_step: None,
        }
    }
}

/// The answer of a call to this tool. The cause of an unexpected failure goes to the log only, as for
/// `/v1`.
pub fn tool_answer(
    tool_name: &str,
    outcome: Result<String, ToolFailure>,
) -> Result<CallToolResult, ErrorData> {
    match outcome {
        Ok(text) => Ok(CallToolResult::success(vec![ContentBlock::text(text)])),
        Err(ToolFailure {
            error: AppError::Internal(cause),
            ..
        }) => {
            tracing::error!(cause = %cause, "unexpected failure");
            Err(ErrorData::internal_error(INTERNAL_ERROR_MESSAGE, None))
        }
        Err(failure) => {
            let text = refusal_text(tool_name, &failure);
            Ok(CallToolResult::error(vec![ContentBlock::text(text)]))
        }
    }
}

/// `invalid_fields: Some fields need changes.`, then each argument or the place of the mistake, then what
/// the tool explains, then what to do next.
fn refusal_text(tool_name: &str, failure: &ToolFailure) -> String {
    let ToolFailure {
        error,
        explanation,
        next_step: own_next_step,
    } = failure;
    let mut paragraphs = vec![format!("{}: {}", error.code(), error.public_message())];
    if let AppError::InvalidFields(field_errors) = error {
        paragraphs.push(argument_lines(field_errors));
    }
    paragraphs.extend(place_of_the_mistake(error));
    paragraphs.extend(explanation.clone());
    paragraphs.push(own_next_step.map_or_else(|| next_step(tool_name, error), str::to_owned));
    paragraphs.join("\n\n")
}

fn argument_lines(field_errors: &[FieldError]) -> String {
    let mut lines: Vec<String> = field_errors
        .iter()
        .take(MOST_NAMED_ARGUMENTS)
        .map(|field_error| {
            let name: String = field_error
                .field
                .chars()
                .take(LONGEST_REPEATED_NAME)
                .collect();
            // As JSON, so that no line break of a name ends the line.
            format!("- {}: {}", json!(name), field_error.message)
        })
        .collect();
    let unnamed_count = field_errors.len().saturating_sub(MOST_NAMED_ARGUMENTS);
    if unnamed_count > 0 {
        lines.push(format!("- and {unnamed_count} more"));
    }
    lines.join("\n")
}

/// Where the input is wrong, under the names `/v1` has for it.
fn place_of_the_mistake(error: &AppError) -> Option<String> {
    let AppError::InvalidSchema {
        line,
        column,
        operation_index,
        ..
    } = error
    else {
        return None;
    };
    let places: Vec<String> = [
        ("line", line, ""),
        ("column", column, ""),
        ("op_index", operation_index, ", counted from 0 in ops"),
    ]
    .into_iter()
    .filter_map(|(name, place, counting)| Some(format!("{name}: {}{counting}", (*place)?)))
    .collect();
    (!places.is_empty()).then(|| places.join("\n"))
}

fn next_step(tool_name: &str, error: &AppError) -> String {
    match error {
        AppError::InsufficientScope { needed_scope } => format!(
            "Nothing was done. {tool_name} needs a token with the scope {}: ask the person to make one on \
             this server's page /settings/tokens and to connect you with it.",
            needed_scope.as_str()
        ),
        AppError::ImportsBusy {
            retry_after_seconds,
        } => format!("Call {tool_name} again in {retry_after_seconds} seconds."),
        AppError::NotFound { .. } => {
            format!("Check the id, then call {tool_name} again.")
        }
        AppError::InvalidFields(_) | AppError::InvalidSchema { .. } | AppError::NoChanges => {
            format!("Correct this and call {tool_name} again.")
        }
        AppError::SchemaTooLarge | AppError::DiagramTooLarge => {
            format!("Call {tool_name} again with a smaller input.")
        }
        AppError::LinkTooLong => {
            "Make a diagram on this server with create_diagram, if you have that tool. \
             Else give the person the schema as a file, which opens with File > Import in the app."
                .to_owned()
        }
        _ => "Calling again does not help by itself. Tell the person what this says.".to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use std::borrow::Cow;

    use super::*;
    use crate::features::api_tokens::api_token::ApiTokenScope;

    fn field_error(name: String) -> FieldError {
        FieldError {
            field: Cow::Owned(name),
            code: "unknown_field",
            message: "Leave it out.",
        }
    }

    // AC: MC-07.4
    #[test]
    fn mc_07_4_a_refusal_begins_with_its_code_and_ends_with_what_to_do() {
        let invalid_schema = |line, column, operation_index| AppError::InvalidSchema {
            message: Cow::Borrowed("This cannot be read."),
            line,
            column,
            operation_index,
        };
        for (error, expected) in [
            (
                invalid_schema(Some(3), Some(14), None),
                "invalid_schema: This cannot be read.\n\nline: 3\ncolumn: 14\n\nCorrect this and call a_tool again.",
            ),
            (
                invalid_schema(None, None, Some(0)),
                "invalid_schema: This cannot be read.\n\nop_index: 0, counted from 0 in ops\n\nCorrect this and call a_tool again.",
            ),
            (
                invalid_schema(None, None, None),
                "invalid_schema: This cannot be read.\n\nCorrect this and call a_tool again.",
            ),
            (
                AppError::ImportsBusy {
                    retry_after_seconds: 5,
                },
                "busy: Too many imports are running. Try again later.\n\nCall a_tool again in 5 seconds.",
            ),
            (
                AppError::LinkTooLong,
                "link_too_long: This schema is too long for a link.\n\nMake a diagram on this server with create_diagram, if you have that tool. Else give the person the schema as a file, which opens with File > Import in the app.",
            ),
            (
                AppError::InsufficientScope {
                    needed_scope: ApiTokenScope::ReadWrite,
                },
                "insufficient_scope: The scope of this API token does not allow this.\n\nNothing was done. a_tool needs a token with the scope read_write: ask the person to make one on this server's page /settings/tokens and to connect you with it.",
            ),
        ] {
            let answer = tool_answer("a_tool", Err(error.into())).expect("a refusal is a result");
            assert_eq!(answer.is_error, Some(true));
            let content = json!(answer.content);
            assert_eq!(content, json!([{ "type": "text", "text": expected }]));
        }
    }

    // AC: MC-07.4
    #[test]
    fn mc_07_4_what_a_tool_explains_stands_before_what_to_do() {
        let failure = ToolFailure {
            error: AppError::NoChanges,
            explanation: Some("The diagram has this column.".to_owned()),
            next_step: None,
        };
        let text = refusal_text("a_tool", &failure);
        let paragraphs: Vec<&str> = text.split("\n\n").collect();
        assert_eq!(
            paragraphs[1..],
            [
                "The diagram has this column.",
                "Correct this and call a_tool again."
            ]
        );
        let knowing_better = ToolFailure {
            next_step: Some("Ask the person."),
            ..failure
        };
        let text = refusal_text("a_tool", &knowing_better);
        assert!(text.ends_with("this column.\n\nAsk the person."), "{text}");
    }

    // AC: MC-07.4
    #[test]
    fn mc_07_4_the_names_of_wrong_arguments_stay_on_their_lines_and_short() {
        let long_name = "n".repeat(5_000);
        let mut field_errors = vec![
            field_error("two\nlines".to_owned()),
            field_error(long_name.clone()),
        ];
        field_errors.extend((0..30).map(|number| field_error(format!("field_{number}"))));
        let text = refusal_text("a_tool", &AppError::InvalidFields(field_errors).into());
        let lines: Vec<&str> = text.lines().collect();
        assert_eq!(lines[0], "invalid_fields: Some fields need changes.");
        assert_eq!(lines[2], r#"- "two\nlines": Leave it out."#);
        assert_eq!(
            lines[3],
            format!("- {:?}: Leave it out.", &long_name[..LONGEST_REPEATED_NAME])
        );
        assert_eq!(lines[22], "- and 12 more");
        assert_eq!(lines[24], "Correct this and call a_tool again.");
        assert_eq!(lines.len(), 25);
    }

    // AC: MC-07.4
    #[test]
    fn mc_07_4_an_unexpected_failure_says_nothing_of_its_cause() {
        let failure = tool_answer(
            "a_tool",
            Err(AppError::internal("no such table: diagrams").into()),
        )
        .expect_err("a failure is an error of the protocol");
        assert_eq!(
            json!(failure),
            json!({ "code": -32603, "message": INTERNAL_ERROR_MESSAGE })
        );
    }
}
