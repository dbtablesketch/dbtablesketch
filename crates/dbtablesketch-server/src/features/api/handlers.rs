//! The endpoints of `/v1`: parse, call the service, answer.

use axum::Json;
use axum::extract::rejection::PathRejection;
use axum::extract::{Path, State};

use super::dto::{DataBody, PublicAddresses, V1DiagramBody};
use super::token_bearer::TokenBearer;
use crate::error::AppError;
use crate::features::diagrams::service::{DiagramService, diagram_not_found};

/// `GET /v1/diagrams/{diagram_id}` (AP-03): 200 with what the diagram is, without its schema; 404
/// `not_found` for one outside the token's place, one its person has no level on and one that does not
/// exist.
pub async fn read_diagram(
    State(diagram_service): State<DiagramService>,
    State(public_addresses): State<PublicAddresses>,
    token_bearer: TokenBearer,
    diagram_id: Result<Path<String>, PathRejection>,
) -> Result<Json<DataBody<V1DiagramBody>>, AppError> {
    let Path(diagram_id) = diagram_id.map_err(|_| diagram_not_found())?;
    let entry = diagram_service
        .find_in_place(
            &token_bearer.person,
            token_bearer.team_id.as_deref(),
            &diagram_id,
        )
        .await?;
    let data = V1DiagramBody::from_entry(entry, &public_addresses)?;
    Ok(Json(DataBody { data }))
}
