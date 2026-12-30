//! The endpoints of proposals in the app: parse, call the service, answer. Every one needs a session
//! (401 `unauthenticated`), and answers 404 `not_found` for a diagram the person cannot open and for a
//! proposal that is not this diagram's.

use axum::Json;
use axum::extract::rejection::{JsonRejection, QueryRejection};
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;

use super::applying::ApplyRequest;
use super::dto::{
    AppliedBody, DeclineRequest, ProposalBody, ProposalListBody, ProposalListQuery,
    ProposalWithPatchBody,
};
use super::service::ProposalService;
use crate::error::AppError;
use crate::features::audit::filter::QUERY_INVALID;
use crate::features::auth::current_user::CurrentUser;

/// `GET /api/diagrams/{diagram_id}/proposals?state=open|closed&after=` (PR-02.1): 200 with 50 proposals
/// without their patches, the newest first, and the number of all open ones; the open ones without a
/// state. 422 `invalid_fields`.
pub async fn list_proposals(
    State(proposal_service): State<ProposalService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    query: Result<Query<ProposalListQuery>, QueryRejection>,
) -> Result<Json<ProposalListBody>, AppError> {
    let Query(query) = query.map_err(|_| AppError::InvalidFields(vec![QUERY_INVALID]))?;
    let page = proposal_service
        .list(&current_user.user, &diagram_id, &query)
        .await?;
    Ok(Json(ProposalListBody::from_page(page)?))
}

/// `GET /api/diagrams/{diagram_id}/proposals/{proposal_id}`: 200 with the proposal, its operations and
/// what they changed when it was sent, from which the browser's core makes the review.
pub async fn read_proposal(
    State(proposal_service): State<ProposalService>,
    current_user: CurrentUser,
    Path((diagram_id, proposal_id)): Path<(String, String)>,
) -> Result<Json<ProposalWithPatchBody>, AppError> {
    let seen = proposal_service
        .find_with_patch(&current_user.user, &diagram_id, &proposal_id)
        .await?;
    Ok(Json(ProposalWithPatchBody::from_seen(seen)?))
}

/// `POST /api/diagrams/{diagram_id}/proposals/{proposal_id}/apply` with the id the tab chose for the batch and
/// the digest of the review (PR-04.1): 200 with the diagram's `revision` and the `version_id` of the version
/// from before it. Nothing is stored with any other answer: 400 `invalid_json`, 403 `forbidden` without
/// edit, 409 `proposal_closed` with the state, who and when (PR-04.7), 409 `review_outdated`,
/// `proposal_does_not_fit` with `op_index` or `no_changes`, 413 `body_too_large` and `diagram_too_large`,
/// 422 `invalid_fields`, 503 `busy`.
pub async fn apply_proposal(
    State(proposal_service): State<ProposalService>,
    current_user: CurrentUser,
    Path((diagram_id, proposal_id)): Path<(String, String)>,
    request: Result<Json<ApplyRequest>, JsonRejection>,
) -> Result<Json<AppliedBody>, AppError> {
    let Json(request) = request.map_err(decision_rejection_error)?;
    let applied = proposal_service
        .apply(&current_user.user, &diagram_id, &proposal_id, &request)
        .await?;
    Ok(Json(applied.into()))
}

/// `POST /api/diagrams/{diagram_id}/proposals/{proposal_id}/decline` (PR-04.5): 200 with the closed
/// proposal; 400 `invalid_json`, 403 `forbidden` without edit, 409 `proposal_closed` with the state, who
/// and when for one that is not open any more (PR-04.7), 413 `body_too_large`, 422 `invalid_fields`.
pub async fn decline_proposal(
    State(proposal_service): State<ProposalService>,
    current_user: CurrentUser,
    Path((diagram_id, proposal_id)): Path<(String, String)>,
    request: Result<Json<DeclineRequest>, JsonRejection>,
) -> Result<Json<ProposalBody>, AppError> {
    let Json(request) = request.map_err(decision_rejection_error)?;
    let declined = proposal_service
        .decline(
            &current_user.user,
            &diagram_id,
            &proposal_id,
            &request.reason,
        )
        .await?;
    Ok(Json(ProposalBody::from_seen(declined)?))
}

/// `POST /api/diagrams/{diagram_id}/proposals/{proposal_id}/reopen` (PR-04.6, PR-06.2): 200 with the open
/// proposal, also when it was open already; 403 `forbidden` without edit, 409 `too_many_proposals`
/// (PR-01.4).
pub async fn reopen_proposal(
    State(proposal_service): State<ProposalService>,
    current_user: CurrentUser,
    Path((diagram_id, proposal_id)): Path<(String, String)>,
) -> Result<Json<ProposalBody>, AppError> {
    let reopened = proposal_service
        .reopen(&current_user.user, &diagram_id, &proposal_id)
        .await?;
    Ok(Json(ProposalBody::from_seen(reopened)?))
}

/// `DELETE /api/diagrams/{diagram_id}/proposals/{proposal_id}` (PR-06.3): 204, open or closed; 403
/// `forbidden` without comment, and for one that somebody else sent without edit (PR-07.1).
pub async fn delete_proposal(
    State(proposal_service): State<ProposalService>,
    current_user: CurrentUser,
    Path((diagram_id, proposal_id)): Path<(String, String)>,
) -> Result<StatusCode, AppError> {
    proposal_service
        .delete(&current_user.user, &diagram_id, &proposal_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// A body over the route's limit answers 413 `body_too_large`; any other that is no JSON object answers
/// 400 `invalid_json`.
fn decision_rejection_error(rejection: JsonRejection) -> AppError {
    if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
        AppError::BodyTooLarge
    } else {
        AppError::InvalidJson
    }
}
