//! The endpoints of `/v1`: parse, call the service, answer.

use axum::Json;
use axum::extract::rejection::{PathRejection, QueryRejection};
use axum::extract::{Path, Query, State};
use axum::http::HeaderMap;
use axum::http::header::{CONTENT_TYPE, VARY};
use axum::response::{IntoResponse, Response};
use dbtablesketch_core::file_format::read_document;

use super::answer_form::{AnswerForm, SchemaFormat, SchemaQuery};
use super::cursor::{PageQuery, cursor_text};
use super::dto::{DataBody, PageBody, PublicAddresses, V1DiagramBody, WholeDocumentBody};
use super::schema_body::schema_json;
use super::schema_markdown::{MARKDOWN_CONTENT_TYPE, schema_markdown};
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
/// names, as JSON or as Markdown, in full or with `?level=simple` in short; 404 as [`read_diagram`]; 422
/// `invalid_fields` for another format or level. Whatever this answers has `Vary: Accept`, a refusal
/// too, which is JSON for everybody.
pub async fn read_schema(
    State(diagram_service): State<DiagramService>,
    token_bearer: TokenBearer,
    diagram_id: Result<Path<String>, PathRejection>,
    query: Result<Query<SchemaQuery>, QueryRejection>,
    headers: HeaderMap,
) -> impl IntoResponse {
    let form = AnswerForm::read(query, &headers);
    let answer = write_schema(&diagram_service, &token_bearer, diagram_id, form).await;
    ([(VARY, "Accept")], answer)
}

async fn write_schema(
    diagram_service: &DiagramService,
    token_bearer: &TokenBearer,
    diagram_id: Result<Path<String>, PathRejection>,
    form: Result<AnswerForm, AppError>,
) -> Result<Response, AppError> {
    let Path(diagram_id) = diagram_id.map_err(|_| diagram_not_found())?;
    let AnswerForm { format, level } = form?;
    let stored = diagram_service
        .open_in_place(
            &token_bearer.person,
            token_bearer.team_id.as_deref(),
            &diagram_id,
        )
        .await?;
    let write_answer = move || {
        let read = read_document(stored.document.as_bytes())
            .map_err(|_| AppError::internal("a stored document is not readable"))?;
        match format {
            SchemaFormat::Json => Ok((
                "application/json",
                schema_json(&read.diagram, stored.revision, level),
            )),
            SchemaFormat::Markdown => {
                let text = schema_markdown(&read.diagram, level)?;
                Ok((MARKDOWN_CONTENT_TYPE, text))
            }
        }
    };
    let (content_type, answer) = tokio::task::spawn_blocking(write_answer)
        .await
        .map_err(AppError::internal)??;
    Ok(([(CONTENT_TYPE, content_type)], answer).into_response())
}

/// `GET /v1/diagrams/{diagram_id}/schema-full` (AP-05): 200 with the document as it is, the drawing and
/// the sample rows included; 404 as [`read_diagram`].
pub async fn read_whole_document(
    State(diagram_service): State<DiagramService>,
    token_bearer: TokenBearer,
    diagram_id: Result<Path<String>, PathRejection>,
) -> Result<Json<DataBody<WholeDocumentBody>>, AppError> {
    let Path(diagram_id) = diagram_id.map_err(|_| diagram_not_found())?;
    let stored = diagram_service
        .open_in_place(
            &token_bearer.person,
            token_bearer.team_id.as_deref(),
            &diagram_id,
        )
        .await?;
    let data = WholeDocumentBody::from_stored(stored)?;
    Ok(Json(DataBody { data }))
}
