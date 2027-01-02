//! Proposals through `/v1` (AP-07): a program sends a change of a diagram, which a person applies or
//! declines in the app, and follows what became of it.

use axum::Json;
use axum::extract::rejection::PathRejection;
use axum::extract::{Path, State};
use axum::http::header::LOCATION;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use dbtablesketch_core::file_format::write_compact_json;
use serde::Deserialize;
use serde_json::Value;

use super::dto::{DataBody, PublicAddresses, V1ProposalBody};
use super::idempotency::{GivenIdempotencyKey, KeyedRequest, WhileFirstRuns, hash_of_request};
use super::json_body::{HashedJsonBody, RequestFields};
use super::patch_field::{InputProblem, read_patch_field};
use super::reference::json_unless_held;
use super::route_rules::{DIAGRAM_PROPOSALS_PATH, PROPOSAL_PATH};
use super::routes::V1_PATH;
use super::token_bearer::TokenBearer;
use crate::error::AppError;
use crate::features::diagrams::service::diagram_not_found;
use crate::features::proposals::proposal::SentThrough;
use crate::features::proposals::proposal_texts::{read_message, read_title};
use crate::features::proposals::repository::proposal_not_found;
use crate::features::proposals::service::{ProposalOrder, ProposalService};

/// The body as it was sent. A field that is `null` counts as left out.
#[derive(Default, Deserialize)]
#[serde(default)]
pub struct SendProposalFields {
    pub(crate) title: Value,
    pub(crate) message: Value,
    pub(crate) patch: Value,
}

impl RequestFields for SendProposalFields {
    const FIELD_NAMES: &'static [&'static str] = &["title", "message", "patch"];
}

impl SendProposalFields {
    /// What is proposed; 422 `invalid_fields` with every field that is wrong, 413 `schema_too_large` for
    /// a patch over the import's limit.
    pub(crate) fn read(self, sent_through: SentThrough) -> Result<ProposalOrder, AppError> {
        let mut field_errors = Vec::new();
        let title = read_title(&self.title)
            .map_err(|error| field_errors.push(error))
            .ok();
        let message = read_message(&self.message)
            .map_err(|error| field_errors.push(error))
            .ok();
        let operations = match read_patch_field(self.patch) {
            Ok(operations) => Some(operations),
            Err(InputProblem::TooLarge) => return Err(AppError::SchemaTooLarge),
            Err(InputProblem::Field(error)) => {
                field_errors.push(error);
                None
            }
        };
        match (title, message, operations) {
            (Some(title), Some(message), Some(operations)) => Ok(ProposalOrder {
                title,
                message,
                operations,
                sent_through,
            }),
            _ => Err(AppError::InvalidFields(field_errors)),
        }
    }
}

/// `POST /v1/diagrams/{diagram_id}/proposals` (AP-07.1): 201 with the stored proposal and its address in
/// `Location`; 404 `not_found` for a diagram the token's person cannot open in its place, 403 `forbidden`
/// for one they can only view, 422 `invalid_fields`, `invalid_schema` for a patch that does not run on the
/// diagram and `no_changes` for one that changes nothing, 413 `schema_too_large` and `diagram_too_large`,
/// 409 `too_many_proposals`, 503 `busy`. A refusal stores nothing. Sent again with the same
/// `Idempotency-Key` it answers 201 with the first proposal as it is now (AP-07.3).
pub async fn send_proposal(
    State(proposal_service): State<ProposalService>,
    State(public_addresses): State<PublicAddresses>,
    token_bearer: TokenBearer,
    diagram_id: Result<Path<String>, PathRejection>,
    GivenIdempotencyKey(key): GivenIdempotencyKey,
    HashedJsonBody { fields, body_hash }: HashedJsonBody<SendProposalFields>,
) -> Result<impl IntoResponse, AppError> {
    let Path(diagram_id) = diagram_id.map_err(|_| diagram_not_found())?;
    // Before the fields are looked at, so that whoever may not send one hears nothing else.
    let diagram = proposal_service
        .find_open_to_proposals(
            &token_bearer.person,
            token_bearer.team_id.as_deref(),
            &diagram_id,
        )
        .await?;
    let order = fields.read(SentThrough::Api)?;
    let keyed_request = key.map(|key| {
        let path = DIAGRAM_PROPOSALS_PATH.replace("{diagram_id}", &diagram.id);
        KeyedRequest {
            token_id: token_bearer.token_id,
            key,
            body_hash: hash_of_request(&path, &body_hash),
            while_first_runs: WhileFirstRuns::Refuse,
        }
    });
    let sent = proposal_service
        .send(&token_bearer.person, diagram, order, keyed_request)
        .await?;
    let path = PROPOSAL_PATH.replace("{proposal_id}", &sent.seen.entry.id);
    let data = V1ProposalBody::from_seen(sent.seen, &public_addresses)?;
    Ok((
        StatusCode::CREATED,
        [(LOCATION, format!("{V1_PATH}{path}"))],
        Json(DataBody { data }),
    ))
}

/// `GET /v1/proposals/{proposal_id}` (AP-07.4): 200 with what the proposal is and what became of it,
/// without its patch; 304 to a tag that fits, which a decision and the expiry change (AP-10.1); 404
/// `not_found` for one that does not exist and one of a diagram the token's person cannot open in its
/// place (AP-07.5).
pub async fn read_proposal(
    State(proposal_service): State<ProposalService>,
    State(public_addresses): State<PublicAddresses>,
    token_bearer: TokenBearer,
    proposal_id: Result<Path<String>, PathRejection>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let Path(proposal_id) = proposal_id.map_err(|_| proposal_not_found())?;
    let seen = proposal_service
        .find_in_place(
            &token_bearer.person,
            token_bearer.team_id.as_deref(),
            &proposal_id,
        )
        .await?;
    let data = V1ProposalBody::from_seen(seen, &public_addresses)?;
    let answer = write_compact_json(&DataBody { data });
    Ok(json_unless_held(&headers, PROPOSAL_PATH, answer))
}
