//! `create_diagram` (MC-04.1, MC-04.2): stores a new diagram in the token's place, by what
//! `POST /v1/diagrams` calls. The same call sent again gives the first one (MC-04.5).

use async_trait::async_trait;
use axum::extract::FromRef;
use dbtablesketch_core::import::{ImportWarning, SkippedStatement};

use super::named_diagram::PATHS_SENTENCE;
use super::schema_input::take_named_diagram_order;
use crate::error::AppError;
use crate::features::api::creating::making_error;
use crate::features::api::dto::{PublicAddresses, V1DiagramBody};
use crate::features::api::idempotency::STILL_CREATING_RETRY_SECONDS;
use crate::features::api::token_bearer::TokenBearer;
use crate::features::diagram_making::MakingError;
use crate::features::diagram_making::service::{DiagramMakingService, StoredMadeDiagram};
use crate::features::mcp::arguments::Arguments;
use crate::features::mcp::equal_calls::keyed_call;
use crate::features::mcp::marked_text::{AnswerMark, LONGEST_SHOWN_NAME, quoted, shortened};
use crate::features::mcp::tool_answer::ToolFailure;
use crate::features::mcp::tool_list::McpTool;
use crate::state::AppState;

const TOOL_NAME: &str = "create_diagram";

/// The most notes of the import that an answer has (MC-04.1).
const MOST_SHOWN_NOTES: usize = 20;

/// The most characters of one: it can quote a whole statement.
const LONGEST_SHOWN_NOTE: usize = 200;

const NEW_SENTENCE: &str = "It is private: only people with access can open its address. Give the person \
    the address.";

const THERE_ALREADY_SENTENCE: &str = "The same call was sent before, within the last 24 hours, and made \
    this diagram, so there is no second one. This is the diagram as it is now; get_schema shows what is in \
    it. If the person wants another one with this schema, call create_diagram again with another name.";

const FIRST_DIAGRAM_GONE_MESSAGE: &str = "The same call was sent before, within the last 24 hours, and the \
    diagram it made is not in the token's place any more, or you cannot open it.";

/// The tool, over the service of `/v1`.
pub struct CreateDiagramTool {
    diagram_making: DiagramMakingService,
    public_addresses: PublicAddresses,
}

impl CreateDiagramTool {
    /// The tool of this server.
    pub fn new(state: &AppState) -> Self {
        Self {
            diagram_making: DiagramMakingService::from_ref(state),
            public_addresses: PublicAddresses::from_ref(state),
        }
    }
}

#[async_trait]
impl McpTool for CreateDiagramTool {
    fn name(&self) -> &'static str {
        TOOL_NAME
    }

    async fn answer(
        &self,
        bearer: TokenBearer,
        mut arguments: Arguments,
    ) -> Result<String, ToolFailure> {
        let keyed_request = keyed_call(&bearer, TOOL_NAME, &arguments)?;
        let order = take_named_diagram_order(&mut arguments)?;
        let order = arguments.finish(order)?;
        let stored = self
            .diagram_making
            .make_and_store(
                &bearer.person,
                bearer.team_id.as_deref(),
                order,
                Some(keyed_request),
            )
            .await
            .map_err(creating_failure)?;
        let StoredMadeDiagram {
            entry,
            warnings,
            skipped,
            was_there_already,
        } = stored;
        let diagram = V1DiagramBody::from_entry(entry, &self.public_addresses)?;
        Ok(diagram_text(
            &diagram,
            &import_notes(warnings, skipped),
            was_there_already,
            self.public_addresses.are_paths(),
        )?)
    }
}

/// What `/v1` answers, in words for somebody who set no key and named no id.
fn creating_failure(error: MakingError) -> ToolFailure {
    if matches!(error, MakingError::FirstDiagramGone) {
        return ToolFailure {
            error: AppError::NotFound {
                message: FIRST_DIAGRAM_GONE_MESSAGE.to_owned(),
            },
            explanation: None,
            next_step: Some("To make a new one, call create_diagram again with another name."),
        };
    }
    match making_error(error) {
        AppError::StillCreating { .. } => ToolFailure {
            error: AppError::ImportsBusy {
                retry_after_seconds: STILL_CREATING_RETRY_SECONDS,
            },
            explanation: Some(
                "The same call was sent before and is still running. Send it again unchanged, and you \
                 get the diagram it makes."
                    .to_owned(),
            ),
            next_step: None,
        },
        // The team, for somebody who has just left it.
        error @ AppError::NotFound { .. } => ToolFailure {
            error,
            explanation: None,
            next_step: Some("Nothing was stored. Tell the person what this says."),
        },
        error => error.into(),
    }
}

/// One entry of the import log (IM-04.1) on a line of its own.
struct ImportNote {
    line: Option<u64>,
    text: String,
}

/// What the import did not keep, by its line in the input, first what is about no line.
fn import_notes(warnings: Vec<ImportWarning>, skipped: Vec<SkippedStatement>) -> Vec<ImportNote> {
    let changed = warnings.into_iter().map(|warning| ImportNote {
        line: warning.line,
        text: warning.message,
    });
    let left_out = skipped.into_iter().map(|skipped| ImportNote {
        line: skipped.line,
        text: format!("Left out: {}", skipped.statement),
    });
    let mut notes: Vec<ImportNote> = changed.chain(left_out).collect();
    notes.sort_by_key(|note| note.line);
    notes
}

fn diagram_text(
    diagram: &V1DiagramBody,
    notes: &[ImportNote],
    was_there_already: bool,
    is_path: bool,
) -> Result<String, AppError> {
    let table_count = diagram.table_count;
    let tables = if table_count == 1 { "table" } else { "tables" };
    let mut paragraphs = vec![if was_there_already {
        format!("{THERE_ALREADY_SENTENCE} It has {table_count} {tables}.")
    } else {
        format!("The diagram is stored, with {table_count} {tables}. {NEW_SENTENCE}")
    }];
    paragraphs.extend(notes_sentence(notes.len()));

    let mut lines = vec![
        format!(
            "- name: {}",
            quoted(&shortened(&diagram.name, LONGEST_SHOWN_NAME))
        ),
        format!("- id: {}", quoted(&diagram.id)),
        format!("- address: {}", diagram.url),
        format!("- database: {}", diagram.dialect),
    ];
    lines.extend(notes.iter().take(MOST_SHOWN_NOTES).map(note_line));
    let marked = AnswerMark::random()?.around(&lines.join("\n"))?;
    paragraphs.push(marked.trim_end().to_owned());
    if is_path {
        paragraphs.push(PATHS_SENTENCE.to_owned());
    }
    Ok(paragraphs.join("\n\n"))
}

/// How many notes there are, `None` when the import kept all.
fn notes_sentence(note_count: usize) -> Option<String> {
    let unshown_count = note_count.saturating_sub(MOST_SHOWN_NOTES);
    let shown = match (note_count, unshown_count) {
        (0, _) => return None,
        (_, 0) => "Each place is named below".to_owned(),
        _ => format!(
            "The first {MOST_SHOWN_NOTES} places are named below, and there are {unshown_count} more"
        ),
    };
    Some(format!(
        "The diagram does not have everything as you wrote it. {shown}: tell the person what is missing."
    ))
}

fn note_line(note: &ImportNote) -> String {
    let text = quoted(&shortened(&note.text, LONGEST_SHOWN_NOTE));
    match note.line {
        Some(line) => format!("- line {line}: {text}"),
        None => format!("- in general: {text}"),
    }
}

#[cfg(test)]
mod tests {
    use dbtablesketch_core::export::LONGEST_AGENT_TEXT;

    use super::*;
    use crate::features::access::level::AccessLevel;

    fn diagram_with_name(name: String) -> V1DiagramBody {
        V1DiagramBody {
            id: "0197c1f0-0000-7000-8000-000000000000".to_owned(),
            name,
            description: String::new(),
            dialect: "postgresql".to_owned(),
            revision: 1,
            table_count: 1,
            created_at: String::new(),
            updated_at: String::new(),
            visibility: "private",
            access: AccessLevel::Admin,
            url: "/d/0197c1f0-0000-7000-8000-000000000000".to_owned(),
            share_url: None,
            embed_url: None,
        }
    }

    // AC: MC-04.1
    #[test]
    fn mc_04_1_notes_stand_by_their_line_and_those_without_one_first() {
        let warning = |line, message: &str| ImportWarning {
            line,
            message: message.to_owned(),
        };
        let skipped = SkippedStatement {
            line: Some(2),
            statement: "CREATE VIEW names".to_owned(),
        };
        let warnings = vec![warning(Some(7), "Seven."), warning(None, "About all.")];
        let notes = import_notes(warnings, vec![skipped]);
        let lines: Vec<String> = notes.iter().map(note_line).collect();
        assert_eq!(
            lines,
            [
                "- in general: \"About all.\"",
                "- line 2: \"Left out: CREATE VIEW names\"",
                "- line 7: \"Seven.\"",
            ]
        );
    }

    // AC: MC-04.1
    #[test]
    fn mc_04_1_the_number_of_notes_beyond_the_first_twenty_is_told() {
        assert_eq!(notes_sentence(0), None);
        let sentence = |count| notes_sentence(count).expect("a sentence");
        assert!(sentence(20).contains("Each place is named"));
        assert!(sentence(23).contains("The first 20 places are named below, and there are 3 more"));
    }

    // AC: MC-07.6
    #[test]
    fn mc_07_6_the_longest_notes_fit_in_an_answer() {
        // A control character is six long in quotes.
        let worst = "\u{1}".repeat(1_000);
        let notes: Vec<ImportNote> = (0..100)
            .map(|number| ImportNote {
                line: Some(10_000_000 + number),
                text: worst[..300].to_owned(),
            })
            .collect();
        let diagram = diagram_with_name(worst);
        for was_there_already in [false, true] {
            let text = diagram_text(&diagram, &notes, was_there_already, true).expect("a text");
            let length = text.chars().count();
            assert!(length <= LONGEST_AGENT_TEXT, "{length}");
        }
    }

    // AC: MC-04.5
    #[test]
    fn mc_04_5_a_call_that_waited_too_long_for_its_first_is_told_to_ask_again() {
        let failure = creating_failure(AppError::still_creating().into());
        assert_eq!(failure.error.code(), "busy");
        let explanation = failure.explanation.expect("an explanation");
        assert!(explanation.contains("still running"), "{explanation}");
    }
}
