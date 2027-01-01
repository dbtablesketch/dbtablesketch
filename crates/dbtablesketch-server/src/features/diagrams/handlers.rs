//! The diagram endpoints: parse, call the service, answer.

use std::borrow::Cow;

use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::{BytesRejection, JsonRejection, QueryRejection};
use axum::extract::{Path, Query, State};
use axum::http::header::{CACHE_CONTROL, CONTENT_TYPE};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use serde_json::value::RawValue;

use super::dto::{
    CreateQuery, CreatedDiagramBody, DiagramBody, DiagramListItemBody, DiagramPlaceRequest,
    ListQuery, MoveOutlookBody, MoveOutlookQuery, SaveQuery, SavedDiagramBody, ThumbnailQuery,
    wire_time,
};
use super::repository::DiagramPlace;
use super::service::{DiagramService, OpenedDiagram};
use super::thumbnail_format::ThumbnailFormat;
use crate::error::{AppError, FieldError};
use crate::features::auth::current_user::CurrentUser;
use crate::features::entity_tag::answer_unless_held;

/// The field error a missing or non-integer `base_revision` answers with.
const BASE_REVISION_REQUIRED: FieldError = FieldError {
    field: Cow::Borrowed("base_revision"),
    code: "base_revision_required",
    message: "Give the revision this save started from as a whole number.",
};

/// The field error of a query that names no single place.
const PLACE_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("team_id"),
    code: "place_invalid",
    message: "Name one team, or ask for the shared diagrams.",
};

/// `POST /api/diagrams` (SV-06.1), with `?team_id=<id>` in a team (DM-06.3): 201 with `id`,
/// `revision` and `updated_at`; 404 `not_found` for a team the user is not in, 409 `diagram_exists`, 422 `invalid_document` or `format_too_new`, 413 `body_too_large`.
pub async fn create_diagram(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    query: Result<Query<CreateQuery>, QueryRejection>,
    document: Result<Bytes, BytesRejection>,
) -> Result<(StatusCode, Json<CreatedDiagramBody>), AppError> {
    let document = document.map_err(document_rejection_error)?;
    let Query(query) = query.map_err(|_| AppError::InvalidFields(vec![PLACE_INVALID]))?;
    let created = diagram_service
        .create(&current_user.user, query.team_id, document)
        .await?;
    Ok((
        StatusCode::CREATED,
        Json(CreatedDiagramBody {
            id: created.id,
            revision: created.revision,
            updated_at: wire_time(created.updated_at)?,
        }),
    ))
}

/// `GET /api/diagrams` (SV-06.6, SV-06.12): 200 with the signed-in user's own diagrams, with
/// `?team_id=<id>` the team's they can open, with `?shared=true` those they are a guest on
/// (DM-06.2), newest `updated_at` first, without their documents; 404 `not_found` for a team the
/// user is not in, 422 `invalid_fields` for a query that names no single place.
pub async fn list_diagrams(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    query: Result<Query<ListQuery>, QueryRejection>,
) -> Result<Json<Vec<DiagramListItemBody>>, AppError> {
    let place_invalid = || AppError::InvalidFields(vec![PLACE_INVALID]);
    let Query(query) = query.map_err(|_| place_invalid())?;
    let place = match (&query.team_id, query.shared) {
        (None, false) => DiagramPlace::Personal,
        (Some(team_id), false) => DiagramPlace::Team(team_id),
        (None, true) => DiagramPlace::Shared,
        (Some(_), true) => return Err(place_invalid()),
    };
    let entries = diagram_service.list(&current_user.user, place).await?;
    let items = entries
        .into_iter()
        .map(|entry| DiagramListItemBody::from_entry(entry, place))
        .collect::<Result<Vec<_>, AppError>>()?;
    Ok(Json(items))
}

/// `GET /api/diagrams/{diagram_id}` (SV-06.2): 200 with `revision`, `updated_at`, `visibility`,
/// `share_id` (SH-01.1), the user's level as `access` (TM-03.3) and the document as it was last
/// saved, or 304 without a body when `If-None-Match` holds the `ETag`, as the docs left open ask
/// (DC-01.4); 404 `not_found`.
pub async fn read_diagram(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let opened = diagram_service
        .find(&current_user.user, &diagram_id)
        .await?;
    let entity_tag = opened_entity_tag(&opened);
    answer_unless_held(&headers, &entity_tag, || {
        let OpenedDiagram { stored, level } = opened;
        Ok(Json(DiagramBody {
            revision: stored.revision,
            updated_at: wire_time(stored.updated_at)?,
            access: stored.access.into(),
            level,
            document: RawValue::from_string(stored.document).map_err(AppError::internal)?,
        }))
    })
}

/// The entity tag of an opened diagram: its revision, the user's level, and its share id while it
/// is public, since the answer has those too and they change without a save.
fn opened_entity_tag(opened: &OpenedDiagram) -> String {
    let revision = opened.stored.revision;
    let level = opened.level.as_str();
    match &opened.stored.access.share_id {
        Some(share_id) => format!("W/\"{revision}-{level}-{}\"", share_id.as_str()),
        None => format!("W/\"{revision}-{level}\""),
    }
}

/// `PUT /api/diagrams/{diagram_id}?base_revision=<n>` (SV-06.3, SV-06.4): 200 with the next
/// `revision`, `updated_at`, `visibility` and `share_id`; 409 `revision_conflict` with the stored
/// `revision`, 404 `not_found`, 403 `forbidden`, 422 `invalid_fields`, `invalid_document` or
/// `format_too_new`, 413 `body_too_large`.
pub async fn save_diagram(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    query: Result<Query<SaveQuery>, QueryRejection>,
    document: Result<Bytes, BytesRejection>,
) -> Result<Json<SavedDiagramBody>, AppError> {
    let document = document.map_err(document_rejection_error)?;
    let Query(query) = query.map_err(|_| AppError::InvalidFields(vec![BASE_REVISION_REQUIRED]))?;
    let saved = diagram_service
        .save(
            &current_user.user,
            &diagram_id,
            query.base_revision,
            document,
        )
        .await?;
    Ok(Json(SavedDiagramBody {
        revision: saved.revision,
        updated_at: wire_time(saved.updated_at)?,
        access: saved.access.into(),
    }))
}

/// `DELETE /api/diagrams/{diagram_id}` (SV-06.5): 204; 404 `not_found`, 403 `forbidden`.
pub async fn delete_diagram(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<StatusCode, AppError> {
    diagram_service
        .delete(&current_user.user, &diagram_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `PUT /api/diagrams/{diagram_id}/place` (DM-06.4): 204, also when the diagram is in that place
/// already; 400 `invalid_json`, 404 `not_found` for the diagram, 403 `forbidden`, 404 `not_found` for
/// a team the user is not in.
pub async fn move_diagram(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    request: Result<Json<DiagramPlaceRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    diagram_service
        .move_to_place(&current_user.user, &diagram_id, request.team_id.as_deref())
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /api/diagrams/{diagram_id}/place?team_id=<id>` (DM-06.5), without the query for the user's own
/// diagrams: 200 with what moving the diagram there would do, and the refusals of [`move_diagram`].
pub async fn read_move_outlook(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    query: Result<Query<MoveOutlookQuery>, QueryRejection>,
) -> Result<Json<MoveOutlookBody>, AppError> {
    let Query(query) = query.map_err(|_| AppError::InvalidFields(vec![PLACE_INVALID]))?;
    let outlook = diagram_service
        .move_outlook(&current_user.user, &diagram_id, query.team_id.as_deref())
        .await?;
    Ok(Json(outlook.into()))
}

/// `PUT /api/diagrams/{diagram_id}/favorite` (DM-10.1): 204, also when it is a favorite already;
/// 404 `not_found`.
pub async fn add_favorite(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<StatusCode, AppError> {
    diagram_service
        .set_favorite(&current_user.user, &diagram_id, true)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/diagrams/{diagram_id}/favorite` (DM-10.1): 204, also when it is not a favorite;
/// 404 `not_found`.
pub async fn remove_favorite(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<StatusCode, AppError> {
    diagram_service
        .set_favorite(&current_user.user, &diagram_id, false)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `PUT /api/diagrams/{diagram_id}/thumbnail?revision=<n>` (SV-06.13): 204; 404 `not_found`, 403
/// `forbidden`, 415 `unsupported_media_type`, 413 `body_too_large`, 422 `invalid_fields`, 409
/// `thumbnail_outdated` with the stored thumbnail's `revision`.
pub async fn upload_thumbnail(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    query: Result<Query<ThumbnailQuery>, QueryRejection>,
    headers: HeaderMap,
    image: Result<Bytes, BytesRejection>,
) -> Result<StatusCode, AppError> {
    let revision = query.ok().map(|Query(query)| query.revision);
    let content_type = headers
        .get(CONTENT_TYPE)
        .and_then(|content_type| content_type.to_str().ok());
    diagram_service
        .save_thumbnail(
            &current_user.user,
            &diagram_id,
            revision,
            content_type,
            image.map_err(image_rejection_error),
        )
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /api/diagrams/{diagram_id}/thumbnail` (SV-06.14): 200 with the stored image under its own
/// content type, WebP or PNG; 404 `not_found` when the user has no level on the diagram or it has no
/// thumbnail. The dashboard adds the revision to the address to load a newer one, so the browser
/// checks before it reuses its copy.
pub async fn read_thumbnail(
    State(diagram_service): State<DiagramService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<impl IntoResponse, AppError> {
    let image = diagram_service
        .find_thumbnail(&current_user.user, &diagram_id)
        .await?;
    Ok((
        [
            (
                CONTENT_TYPE,
                HeaderValue::from_static(ThumbnailFormat::of_stored(&image).content_type()),
            ),
            (CACHE_CONTROL, HeaderValue::from_static("private, no-cache")),
        ],
        image,
    ))
}

/// An uploaded image over the route's limit answers 413 `body_too_large`; one whose body could not
/// be read at all is an unexpected failure.
pub(crate) fn image_rejection_error(rejection: BytesRejection) -> AppError {
    if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
        AppError::BodyTooLarge
    } else {
        AppError::internal(rejection)
    }
}

/// A document over `DBTABLESKETCH_MAX_DIAGRAM_BYTES` answers 413 `diagram_too_large` (SV-05.8);
/// one that could not be read is not a document.
pub(crate) fn document_rejection_error(rejection: BytesRejection) -> AppError {
    if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
        AppError::DiagramTooLarge
    } else {
        AppError::InvalidDocument
    }
}
