//! The endpoints of the audit log: parse, call the service, answer. The same three for the instance
//! and for a team: 403 `forbidden` to a user who may not read it, 404 `not_found` for a team the user
//! is not in, 422 `invalid_fields` for a filter that cannot be read.

use axum::Json;
use axum::body::Body;
use axum::extract::rejection::QueryRejection;
use axum::extract::{Path, Query, State};
use axum::http::HeaderValue;
use axum::http::header::{CONTENT_DISPOSITION, CONTENT_TYPE};
use axum::response::{IntoResponse, Response};

use super::dto::{AuditPageBody, AuditPersonChoiceBody};
use super::export::AuditExport;
use super::filter::{AuditPeopleQuery, AuditQuery, QUERY_INVALID};
use super::repository::AuditLog;
use super::service::AuditService;
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::current_user::CurrentUser;

type QueryOf<Fields> = Result<Query<Fields>, QueryRejection>;

/// `GET /api/instance/audit` (SV-12.5, SV-12.7): 200 with a page of the instance's events.
pub async fn read_instance_log(
    State(audit_service): State<AuditService>,
    current_user: CurrentUser,
    query: QueryOf<AuditQuery>,
) -> Result<Json<AuditPageBody>, AppError> {
    read_page(&audit_service, &current_user, AuditLog::Instance, query).await
}

/// `GET /api/teams/{team_id}/audit` (SV-12.5, SV-12.7): 200 with a page of the team's events.
pub async fn read_team_log(
    State(audit_service): State<AuditService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
    query: QueryOf<AuditQuery>,
) -> Result<Json<AuditPageBody>, AppError> {
    read_page(
        &audit_service,
        &current_user,
        AuditLog::Team(&team_id),
        query,
    )
    .await
}

async fn read_page(
    audit_service: &AuditService,
    current_user: &CurrentUser,
    log: AuditLog<'_>,
    query: QueryOf<AuditQuery>,
) -> Result<Json<AuditPageBody>, AppError> {
    let query = fields_of(query)?;
    let page = audit_service
        .read_page(&current_user.user, log, &query)
        .await?;
    Ok(Json(AuditPageBody::from_page(page)?))
}

/// `GET /api/instance/audit/people` (SV-12.7): 200 with at most 20 people the instance's log names,
/// by name.
pub async fn find_people_of_instance_log(
    State(audit_service): State<AuditService>,
    current_user: CurrentUser,
    query: QueryOf<AuditPeopleQuery>,
) -> Result<Json<Vec<AuditPersonChoiceBody>>, AppError> {
    find_people(&audit_service, &current_user, AuditLog::Instance, query).await
}

/// `GET /api/teams/{team_id}/audit/people` (SV-12.7): the same for the team's log.
pub async fn find_people_of_team_log(
    State(audit_service): State<AuditService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
    query: QueryOf<AuditPeopleQuery>,
) -> Result<Json<Vec<AuditPersonChoiceBody>>, AppError> {
    find_people(
        &audit_service,
        &current_user,
        AuditLog::Team(&team_id),
        query,
    )
    .await
}

async fn find_people(
    audit_service: &AuditService,
    current_user: &CurrentUser,
    log: AuditLog<'_>,
    query: QueryOf<AuditPeopleQuery>,
) -> Result<Json<Vec<AuditPersonChoiceBody>>, AppError> {
    let query = fields_of(query)?;
    let people = audit_service
        .find_people(&current_user.user, log, &query)
        .await?;
    Ok(Json(
        people
            .into_iter()
            .map(|(id, name)| AuditPersonChoiceBody { id, name })
            .collect(),
    ))
}

/// `GET /api/instance/audit/export` (SV-12.8): 200 with the instance's events as a file.
pub async fn export_instance_log(
    State(audit_service): State<AuditService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    query: QueryOf<AuditQuery>,
) -> Result<Response, AppError> {
    let query = fields_of(query)?;
    let export = audit_service
        .export(
            &current_user.user,
            AuditLog::Instance,
            &query,
            client_address,
        )
        .await?;
    file_answer(export)
}

/// `GET /api/teams/{team_id}/audit/export` (SV-12.8): the same for the team's events.
pub async fn export_team_log(
    State(audit_service): State<AuditService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
    query: QueryOf<AuditQuery>,
) -> Result<Response, AppError> {
    let query = fields_of(query)?;
    let log = AuditLog::Team(&team_id);
    let export = audit_service
        .export(&current_user.user, log, &query, client_address)
        .await?;
    file_answer(export)
}

fn fields_of<Fields>(query: QueryOf<Fields>) -> Result<Fields, AppError> {
    let Query(fields) = query.map_err(|_| AppError::InvalidFields(vec![QUERY_INVALID]))?;
    Ok(fields)
}

fn file_answer(export: AuditExport) -> Result<Response, AppError> {
    let content_type = HeaderValue::from_static(export.format().content_type());
    let disposition = format!("attachment; filename=\"{}\"", export.file_name());
    let disposition = HeaderValue::try_from(disposition).map_err(AppError::internal)?;
    Ok((
        [
            (CONTENT_TYPE, content_type),
            (CONTENT_DISPOSITION, disposition),
        ],
        Body::from_stream(export.into_pieces()),
    )
        .into_response())
}
