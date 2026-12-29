//! The endpoints of `/v1`: parse, call the service, answer.

use axum::Json;
use axum::extract::rejection::{PathRejection, QueryRejection};
use axum::extract::{Path, Query, State};
use axum::http::header::CONTENT_TYPE;
use axum::response::{IntoResponse, Response};

use super::cursor::{PageQuery, cursor_text};
use super::dto::{DataBody, PageBody, PublicAddresses, V1DiagramBody};
use super::schema_body::{SchemaQuery, schema_answer};
use super::token_bearer::TokenBearer;
use crate::error::AppError;
use crate::features::diagrams::service::{DiagramService, diagram_not_found};

/// `GET /v1/diagrams` (AP-02): 200 with a page of the diagrams of the token's place its person has a
/// level on; 422 `invalid_fields` for a `limit` or a `cursor` that is none.
pub async fn list_diagrams(
    State(diagram_service): State<DiagramService>,
    State(public_addresses): State<PublicAddresses>,
    token_bearer: TokenBearer,
    query: Result<Query<PageQuery>, QueryRejection>,
) -> Result<Json<PageBody<V1DiagramBody>>, AppError> {
    let page_request = PageQuery::read(query)?;
    let page = diagram_service
        .list_page(
            &token_bearer.person,
            token_bearer.team_id.as_deref(),
            page_request.after.as_ref(),
            page_request.entry_count,
        )
        .await?;
    let data = page
        .entries
        .into_iter()
        .map(|entry| V1DiagramBody::from_entry(entry, &public_addresses))
        .collect::<Result<Vec<_>, AppError>>()?;
    let next_cursor = page.next_after.as_ref().map(cursor_text).transpose()?;
    Ok(Json(PageBody { data, next_cursor }))
}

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

/// `GET /v1/diagrams/{diagram_id}/schema` (AP-04): 200 with the tables, relationships and enums by their
/// names, in full or with `?level=simple` in short; 404 as [`read_diagram`]; 422 `invalid_fields` for
/// another level.
pub async fn read_schema(
    State(diagram_service): State<DiagramService>,
    token_bearer: TokenBearer,
    diagram_id: Result<Path<String>, PathRejection>,
    query: Result<Query<SchemaQuery>, QueryRejection>,
) -> Result<Response, AppError> {
    let Path(diagram_id) = diagram_id.map_err(|_| diagram_not_found())?;
    let level = SchemaQuery::read(query)?;
    let stored = diagram_service
        .open_in_place(
            &token_bearer.person,
            token_bearer.team_id.as_deref(),
            &diagram_id,
        )
        .await?;
    let write_answer = move || schema_answer(&stored.document, stored.revision, level);
    let answer = tokio::task::spawn_blocking(write_answer)
        .await
        .map_err(AppError::internal)??;
    Ok(([(CONTENT_TYPE, "application/json")], answer).into_response())
}
