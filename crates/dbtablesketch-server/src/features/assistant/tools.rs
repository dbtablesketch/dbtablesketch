//! The four tools of the model (AI-06.5). None stores, applies, sends or fetches anything, and none
//! takes an address or the id of a diagram: they read the diagram the question is about, and collect
//! what the model suggests for the person who asked. Whatever a model writes into a call, broken JSON
//! and names of tools that do not exist too, is answered to it and never fails the question.

use std::sync::Arc;

use dbtablesketch_core::export::LONGEST_AGENT_TEXT;
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};
use tokio::task::spawn_blocking;

use super::findings::{
    Finding, FindingsArguments, LayoutArguments, LayoutSuggestion, MOST_FINDINGS, ReadFinding,
    listed_names, read_findings, read_layout,
};
use super::provider::{AssistantTool, ToolCall, ToolResult};
use super::schema_for_a_model::{AskedDiagram, RequestMark};
use super::suggestion::{
    LARGEST_SUGGESTION_BYTES, PartOutcome, RefusedPart, SuggestionSoFar, shortened,
};
use crate::error::AppError;
use crate::features::auth::clock::Clock;
use crate::features::diagram_making::import_places::ImportPlaces;

/// Reads tables of the diagram in full.
pub const READ_TABLES: &str = "read_tables";
/// Takes a part of a suggestion.
pub const SUGGEST_CHANGES: &str = "suggest_changes";
/// Takes what a review found.
pub const REPORT_FINDINGS: &str = "report_findings";
/// Takes what to arrange.
pub const SUGGEST_LAYOUT: &str = "suggest_layout";

/// The most characters of what the model wrote that an error repeats.
const LONGEST_REPEATED_TEXT: usize = 300;

/// The tools as the model gets them, the same in every request.
pub fn tools() -> Vec<AssistantTool> {
    let tool = |name: &str, description: &str, argument_schema| AssistantTool {
        name: name.to_owned(),
        description: description.to_owned(),
        argument_schema,
    };
    let patch_schema = |ops_description: &str| {
        json!({
            "type": "object",
            "properties": {
                "version": { "type": "integer", "description": "Always 1." },
                "ops": {
                    "type": "array",
                    "items": { "type": "object" },
                    "description": ops_description,
                },
            },
            "required": ["version", "ops"],
            "additionalProperties": false,
        })
    };
    let names = |description: &str| json!({ "type": "array", "items": { "type": "string" }, "description": description });
    vec![
        tool(
            READ_TABLES,
            "Reads tables of the open diagram in full, with the ids of what is in them. Use it when the \
             schema came as names only.",
            json!({
                "type": "object",
                "properties": {
                    "names": names("The names of the tables, each as the list of names has it."),
                },
                "required": ["names"],
                "additionalProperties": false,
            }),
        ),
        tool(
            SUGGEST_CHANGES,
            "Suggests changes to the open diagram as one patch, all of it or nothing. The person sees \
             them and decides. The answer says whether the patch fits the diagram.",
            patch_schema(
                "The operations in order, as the contract in your instructions describes them.",
            ),
        ),
        tool(
            REPORT_FINDINGS,
            "Shows the person what is wrong or risky in the schema, one card for each finding.",
            json!({
                "type": "object",
                "properties": {
                    "findings": {
                        "type": "array",
                        "description": "The findings, the most important first.",
                        "items": {
                            "type": "object",
                            "properties": {
                                "title": {
                                    "type": "string",
                                    "description": "What it is, in a few words.",
                                },
                                "reason": {
                                    "type": "string",
                                    "description": "Why it matters, in one to three sentences.",
                                },
                                "tables": names("The names of the tables it is about."),
                                "change": patch_schema(
                                    "The operations that put this one finding right, as in \
                                     `suggest_changes`. They run alone on the diagram as it is, \
                                     without the changes of other findings.",
                                ),
                            },
                            "required": ["title", "reason", "tables"],
                            "additionalProperties": false,
                        },
                    },
                },
                "required": ["findings"],
                "additionalProperties": false,
            }),
        ),
        tool(
            SUGGEST_LAYOUT,
            "Offers the person to arrange the diagram. The app finds the places. Without names it is \
             the whole diagram.",
            json!({
                "type": "object",
                "properties": {
                    "tables": names("The names of the tables to arrange."),
                    "groups": names("The names of the groups to arrange."),
                },
                "additionalProperties": false,
            }),
        ),
    ]
}

/// The arguments of `read_tables`.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct TableNames {
    names: Vec<String>,
}

/// The tools of one question, with what the model has suggested by now.
pub struct QuestionTools {
    asked_diagram: Arc<AskedDiagram>,
    /// What the model knows as the diagram and reads tables of.
    seen_diagram: Arc<AskedDiagram>,
    mark: Arc<RequestMark>,
    suggestion: SuggestionSoFar,
    findings: Vec<Finding>,
    /// The bytes that the changes of the findings have together.
    finding_operation_bytes: usize,
    layout: Option<LayoutSuggestion>,
}

impl QuestionTools {
    /// The tools for a question about this diagram, with the mark of its request. Writes the whole
    /// document, so on a large diagram it takes many milliseconds.
    pub fn new(
        asked_diagram: Arc<AskedDiagram>,
        mark: Arc<RequestMark>,
        clock: Arc<dyn Clock>,
        import_places: Arc<ImportPlaces>,
        max_diagram_bytes: usize,
    ) -> Self {
        Self {
            suggestion: SuggestionSoFar::new(
                &asked_diagram,
                clock,
                import_places,
                max_diagram_bytes,
            ),
            seen_diagram: Arc::clone(&asked_diagram),
            asked_diagram,
            mark,
            findings: Vec::new(),
            finding_operation_bytes: 0,
            layout: None,
        }
    }

    /// Goes on with an answer that was cut off, whose parts so far are these operations (AI-03.5). The
    /// model then sees the diagram with them, so that it can use what they made.
    pub async fn go_on_after(
        &mut self,
        operations: Vec<Value>,
    ) -> Result<Result<(), RefusedPart>, AppError> {
        if let Err(refused_part) = self.suggestion.begin_with(operations).await? {
            return Ok(Err(refused_part));
        }
        self.seen_diagram = Arc::new(AskedDiagram {
            diagram: self.suggestion.diagram_with_parts().await?,
            revision: self.asked_diagram.revision,
        });
        Ok(Ok(()))
    }

    /// The diagram to show the model: the stored one, with the parts of an answer it goes on with.
    pub fn seen_diagram(&self) -> &Arc<AskedDiagram> {
        &self.seen_diagram
    }

    /// Does what the call asks for. It fails only when the server does.
    pub async fn answer(&mut self, call: &ToolCall) -> Result<ToolResult, AppError> {
        let content = match call.name.as_str() {
            READ_TABLES => self.read_tables(&call.arguments).await?,
            SUGGEST_CHANGES => self.suggest_changes(&call.arguments).await?,
            REPORT_FINDINGS => self.report_findings(&call.arguments).await?,
            SUGGEST_LAYOUT => self.suggest_layout(&call.arguments),
            other => format!(
                "There is no tool {}. The tools are {READ_TABLES}, {SUGGEST_CHANGES}, \
                 {REPORT_FINDINGS} and {SUGGEST_LAYOUT}.",
                json!(shortened(other, LONGEST_REPEATED_TEXT))
            ),
        };
        Ok(ToolResult {
            call_id: call.id.clone(),
            content,
        })
    }

    /// Says that all calls of a turn are answered and the model is asked again.
    pub fn next_turn(&mut self) {
        self.suggestion.next_turn();
    }

    /// The changes suggested by now.
    pub fn suggestion(&self) -> &SuggestionSoFar {
        &self.suggestion
    }

    /// What the review found by now.
    pub fn findings(&self) -> &[Finding] {
        &self.findings
    }

    /// What to arrange, when the model suggested it. The last one counts.
    pub fn layout(&self) -> Option<&LayoutSuggestion> {
        self.layout.as_ref()
    }

    async fn read_tables(&self, arguments: &str) -> Result<String, AppError> {
        let names = match read_arguments::<TableNames>(arguments) {
            Ok(TableNames { names }) => names,
            Err(problem) => return Ok(problem),
        };
        if names.is_empty() {
            return Ok("`names` is empty. Give the names of the tables you need.".to_owned());
        }
        let name_characters: usize = names.iter().map(|name| name.chars().count()).sum();
        if name_characters > LONGEST_AGENT_TEXT {
            return Ok("These are too many names. Ask for fewer tables.".to_owned());
        }
        let (seen_diagram, mark) = (self.seen_diagram.clone(), self.mark.clone());
        spawn_blocking(move || seen_diagram.text_of_tables_named(&names, &mark))
            .await
            .map_err(AppError::internal)?
    }

    async fn suggest_changes(&mut self, arguments: &str) -> Result<String, AppError> {
        match self.suggestion.add_part(arguments).await? {
            PartOutcome::Kept { added_table_count } => Ok(format!(
                "The patch fits. All patches of this answer together add {added_table_count} tables. \
                 The diagram is as it was until the person applies them."
            )),
            PartOutcome::SendAgain(refused_part) => self.refusal_text(
                &refused_part,
                "Nothing of this patch was kept. Correct it and send the whole patch again.",
            ),
            PartOutcome::LeftOut(refused_part) => self.refusal_text(
                &refused_part,
                "Nothing of this patch was kept, and it is left out. Do not send it again. Tell the \
                 person in a few words what is missing.",
            ),
        }
    }

    /// The reason can hold names of the diagram, so it stands between marks.
    fn refusal_text(&self, refused_part: &RefusedPart, advice: &str) -> Result<String, AppError> {
        let marked_problem = self.mark.around(&problem_json(refused_part).to_string())?;
        Ok(format!(
            "{advice} This is what is wrong; `op_index` is the place of the operation in `ops`, \
             counted from 0.\n\n{marked_problem}"
        ))
    }

    /// Keeps every finding. One whose change does not run is kept without it, with the reason (AI-04.3).
    async fn report_findings(&mut self, arguments: &str) -> Result<String, AppError> {
        let findings = read_arguments::<FindingsArguments>(arguments)
            .and_then(|given| read_findings(given, &self.asked_diagram.diagram));
        let findings = match findings {
            Ok(findings) => findings,
            Err(problem) => return Ok(problem),
        };
        if self.findings.len() + findings.len() > MOST_FINDINGS {
            return Ok(format!(
                "An answer has at most {MOST_FINDINGS} findings. None of these was kept: send only the \
                 most important."
            ));
        }
        let mut unknown_names = Vec::new();
        let mut problems = Vec::new();
        for (position, ReadFinding { finding, change }) in findings.into_iter().enumerate() {
            let mut finding = finding;
            unknown_names.extend(finding.unknown_tables.iter().cloned());
            // What is said about a table that is not there cannot be applied, whatever its change does.
            if let Some(change) = change.filter(|_| finding.unknown_tables.is_empty()) {
                match self.check_change(change).await? {
                    Ok(operations) => finding.ops = Some(operations),
                    Err(refused_part) => {
                        let mut problem = problem_json(&refused_part);
                        problem["finding"] = json!(position);
                        problems.push(problem);
                        finding.change_problem = Some(refused_part.reason);
                    }
                }
            }
            self.findings.push(finding);
        }

        let mut content = "The person sees these findings.".to_owned();
        if !unknown_names.is_empty() {
            content = format!(
                "The person sees these findings, with a note that this diagram has no table {}. Do not \
                 report them again.",
                listed_names(&unknown_names)
            );
        }
        if !problems.is_empty() {
            let marked_problems = self.mark.around(&Value::from(problems).to_string())?;
            content.push_str(&format!(
                " Some changes do not fit the diagram, and the person sees those findings without a \
                 change. Do not report them again. This is what is wrong; `finding` is the place in \
                 `findings` and `op_index` the one in its `ops`, both counted from 0.\n\n\
                 {marked_problems}"
            ));
        }
        Ok(content)
    }

    /// The operations of a finding's change, tried alone by what tries the parts of a suggestion.
    async fn check_change(
        &mut self,
        change: Value,
    ) -> Result<Result<Vec<Value>, RefusedPart>, AppError> {
        let checked = match self.suggestion.check_alone(change).await? {
            Ok(checked) => checked,
            Err(refused_part) => return Ok(Err(refused_part)),
        };
        let change_bytes = serde_json::to_vec(&checked.operations)
            .map_err(AppError::internal)?
            .len();
        if self.finding_operation_bytes + change_bytes > LARGEST_SUGGESTION_BYTES {
            return Ok(Err(RefusedPart {
                operation_index: None,
                reason: "The changes of all findings together are larger than 10 MB.".to_owned(),
            }));
        }
        self.finding_operation_bytes += change_bytes;
        Ok(Ok(checked.operations))
    }

    fn suggest_layout(&mut self, arguments: &str) -> String {
        // Some models write nothing at all for a call without arguments.
        let arguments = match arguments.trim() {
            "" => "{}",
            arguments => arguments,
        };
        let layout = read_arguments::<LayoutArguments>(arguments)
            .and_then(|given| read_layout(given, &self.asked_diagram.diagram));
        match layout {
            Ok(layout) => {
                self.layout = Some(layout);
                "The person is offered to arrange them.".to_owned()
            }
            Err(problem) => problem,
        }
    }
}

/// Why something was refused, as the model reads it.
fn problem_json(refused_part: &RefusedPart) -> Value {
    let mut problem = json!({ "message": refused_part.reason });
    if let Some(operation_index) = refused_part.operation_index {
        problem["op_index"] = json!(operation_index);
    }
    problem
}

/// The arguments of a call, or what is wrong with them in words for the model.
fn read_arguments<Arguments: DeserializeOwned>(arguments: &str) -> Result<Arguments, String> {
    serde_json::from_str(arguments).map_err(|error| {
        // It repeats a piece of what the model wrote.
        let problem = shortened(&error.to_string(), LONGEST_REPEATED_TEXT);
        format!("The arguments do not fit the tool: {problem}. Correct them and call it again.")
    })
}
