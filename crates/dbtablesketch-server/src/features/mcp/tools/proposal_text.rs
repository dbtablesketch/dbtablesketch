//! What the tools say of a proposal: the state it is in, in the server's words, and the proposal between
//! marks. `propose_diagram_changes` and `get_proposal_status` say the same of the same one.

use super::named_diagram::PATHS_SENTENCE;
use crate::error::AppError;
use crate::features::api::dto::V1ProposalBody;
use crate::features::mcp::marked_text::{AnswerMark, quoted};
use crate::features::proposals::proposal::ProposalState;

const OPEN_SENTENCE: &str = "It is open: a person has yet to decide about it. Nothing changes in the \
    diagram until a person applies it, so do not say that the changes are made. The address is where a \
    person reviews it.";

const APPLIED_SENTENCE: &str = "A person applied it, so its changes were made in the diagram. get_schema \
    shows the diagram as it is now.";

const DECLINED_SENTENCE: &str =
    "A person declined it, so its changes were not made in the diagram.";

const REASON_SENTENCE: &str = "The reason they gave is below.";

const NO_REASON_SENTENCE: &str = "They gave no reason.";

const EXPIRED_SENTENCE: &str = "It expired before a person decided about it, so its changes were not made \
    in the diagram. A person who can edit the diagram can reopen it at the address.";

/// The answer about a proposal: `beginning`, what became of it, and the proposal.
pub fn proposal_text(
    beginning: &str,
    proposal: &V1ProposalBody,
    is_path: bool,
) -> Result<String, AppError> {
    let state = state_sentences(proposal);
    let lines = proposal_lines(proposal).join("\n");
    let marked = AnswerMark::random()?.around(&lines)?;
    let mut paragraphs = vec![format!("{beginning} {state}"), marked.trim_end().to_owned()];
    if is_path {
        paragraphs.push(PATHS_SENTENCE.to_owned());
    }
    Ok(paragraphs.join("\n\n"))
}

fn state_sentences(proposal: &V1ProposalBody) -> String {
    match proposal.state {
        ProposalState::Open => OPEN_SENTENCE.to_owned(),
        ProposalState::Applied => APPLIED_SENTENCE.to_owned(),
        ProposalState::Declined => {
            let about_the_reason = if proposal.decline_reason.is_some() {
                REASON_SENTENCE
            } else {
                NO_REASON_SENTENCE
            };
            format!("{DECLINED_SENTENCE} {about_the_reason}")
        }
        ProposalState::Expired => EXPIRED_SENTENCE.to_owned(),
    }
}

/// Every line has a longest length: the title and the reason by their rules, and the diagram's id in the
/// address by [`is_short_enough`](super::named_diagram::is_short_enough).
fn proposal_lines(proposal: &V1ProposalBody) -> Vec<String> {
    let counts = &proposal.counts;
    let mut lines = vec![
        format!("- title: {}", quoted(&proposal.title)),
        format!("- id: {}", quoted(&proposal.id)),
        format!("- address: {}", proposal.url),
        format!(
            "- changes when it was sent: {} added, {} changed, {} removed, {} in the layout",
            counts.added, counts.changed, counts.removed, counts.layout
        ),
        format!("- sent: {}", proposal.created_at),
    ];
    match proposal.state {
        ProposalState::Open => lines.push(format!("- expires: {}", proposal.expires_at)),
        ProposalState::Expired => lines.push(format!("- expired: {}", proposal.expires_at)),
        ProposalState::Applied | ProposalState::Declined => {}
    }
    let decided = proposal.closed_at.as_ref();
    lines.extend(decided.map(|closed_at| format!("- decided: {closed_at}")));
    let reason = proposal.decline_reason.as_ref();
    lines.extend(reason.map(|reason| format!("- reason: {}", quoted(reason))));
    let revision = proposal.applied_revision;
    lines.extend(revision.map(|revision| format!("- revision with the changes: {revision}")));
    let version_id = proposal.applied_version_id.as_ref();
    lines.extend(
        version_id.map(|id| format!("- version from just before the changes: {}", quoted(id))),
    );
    lines
}

#[cfg(test)]
mod tests {
    use dbtablesketch_core::export::LONGEST_AGENT_TEXT;

    use super::*;
    use crate::features::proposals::proposal::ChangeCounts;
    use crate::features::proposals::proposal_texts::{REASON_MAX_CHARACTERS, TITLE_MAX_CHARACTERS};

    fn proposal_in(state: ProposalState) -> V1ProposalBody {
        V1ProposalBody {
            id: "0197c1f0-0000-7000-8000-000000000000".to_owned(),
            diagram_id: "shop".to_owned(),
            title: "Add a column".to_owned(),
            message: Some("Typed for the person.".to_owned()),
            state,
            created_at: "2026-12-13T09:30:00Z".to_owned(),
            expires_at: "2027-01-12T09:30:00Z".to_owned(),
            closed_at: None,
            decline_reason: None,
            applied_revision: None,
            applied_version_id: None,
            counts: ChangeCounts {
                added: 1,
                changed: 2,
                removed: 0,
                layout: 3,
            },
            url: "/d/shop?proposal=0197c1f0-0000-7000-8000-000000000000".to_owned(),
        }
    }

    // AC: MC-03.6
    #[test]
    fn mc_03_6_only_an_open_proposal_waits_for_a_person() {
        for state in [
            ProposalState::Open,
            ProposalState::Applied,
            ProposalState::Declined,
            ProposalState::Expired,
        ] {
            let text = proposal_text("Beginning.", &proposal_in(state), false).expect("a text");
            let waits = text.contains("has yet to decide");
            assert_eq!(waits, state == ProposalState::Open, "{text}");
            assert!(!text.contains("Typed for the person."), "{text}");
        }
    }

    // AC: MC-07.6
    #[test]
    fn mc_07_6_the_longest_proposal_fits_in_an_answer() {
        // A control character is six long in quotes, and one of an id twelve in an address.
        let mut proposal = proposal_in(ProposalState::Declined);
        proposal.title = "\u{1}".repeat(TITLE_MAX_CHARACTERS);
        proposal.decline_reason = Some("\u{1}".repeat(REASON_MAX_CHARACTERS));
        proposal.url = "%F0%9F%98%80".repeat(super::super::named_diagram::LONGEST_DIAGRAM_ID);
        let text = proposal_text("Beginning.", &proposal, true).expect("a text");
        let length = text.chars().count();
        assert!(length <= LONGEST_AGENT_TEXT, "{length}");
    }
}
