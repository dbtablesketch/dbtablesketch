//! `get_proposal_status` (MC-03.6): what became of a proposal, by what `GET /v1/proposals/{proposal_id}`
//! calls.

use std::borrow::Cow;

use async_trait::async_trait;
use axum::extract::FromRef;
use serde_json::Value;

use super::named_diagram::is_short_enough;
use super::proposal_text::proposal_text;
use crate::error::{AppError, FieldError};
use crate::features::api::dto::{PublicAddresses, V1ProposalBody};
use crate::features::api::token_bearer::TokenBearer;
use crate::features::mcp::arguments::Arguments;
use crate::features::mcp::tool_answer::ToolFailure;
use crate::features::mcp::tool_list::McpTool;
use crate::features::proposals::repository::proposal_not_found;
use crate::features::proposals::service::ProposalService;
use crate::state::AppState;

const PROPOSAL_ID_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("proposal_id"),
    code: "proposal_id_invalid",
    message: "Give the id of a proposal, as propose_diagram_changes answers it.",
};

/// The same for every reason, so that it tells nobody of a proposal they cannot see (MC-03.7).
const NOT_FOUND_EXPLANATION: &str = "propose_diagram_changes answers the id of what it sent. A proposal is \
    not found either when a person has deleted it or when you cannot open its diagram.";

/// The tool, over the service of `/v1`.
pub struct ProposalStatusTool {
    proposal_service: ProposalService,
    public_addresses: PublicAddresses,
}

impl ProposalStatusTool {
    /// The tool of this server.
    pub fn new(state: &AppState) -> Self {
        Self {
            proposal_service: ProposalService::from_ref(state),
            public_addresses: PublicAddresses::from_ref(state),
        }
    }

    /// The proposal as it is now. One of a diagram whose id the tools do not take is not found, as the
    /// diagram is not: its address would have no longest length.
    async fn find(
        &self,
        bearer: &TokenBearer,
        proposal_id: &str,
    ) -> Result<V1ProposalBody, AppError> {
        let seen = self
            .proposal_service
            .find_in_place(&bearer.person, bearer.team_id.as_deref(), proposal_id)
            .await?;
        if !is_short_enough(&seen.entry.diagram_id) {
            return Err(proposal_not_found());
        }
        V1ProposalBody::from_seen(seen, &self.public_addresses)
    }
}

#[async_trait]
impl McpTool for ProposalStatusTool {
    fn name(&self) -> &'static str {
        "get_proposal_status"
    }

    async fn answer(
        &self,
        bearer: TokenBearer,
        mut arguments: Arguments,
    ) -> Result<String, ToolFailure> {
        let proposal_id = arguments.take_required(PROPOSAL_ID_INVALID, |value| match value {
            Value::String(proposal_id) => Some(proposal_id),
            _ => None,
        });
        let proposal_id = arguments.finish(proposal_id)?;
        let proposal = self
            .find(&bearer, &proposal_id)
            .await
            .map_err(|error| ToolFailure {
                explanation: matches!(error, AppError::NotFound { .. })
                    .then(|| NOT_FOUND_EXPLANATION.to_owned()),
                error,
                next_step: None,
            })?;
        let is_path = self.public_addresses.are_paths();
        Ok(proposal_text("This is the proposal.", &proposal, is_path)?)
    }
}
