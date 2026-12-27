//! The folder endpoints: parse, call the service, answer. Every one needs a session (401
//! `unauthenticated`). Those below a team answer 404 `not_found` to whoever is not in it, and a
//! folder of another place answers 404 as one that does not exist.

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::extract::{Path, State};
use axum::http::StatusCode;

use super::dto::{DiagramFolderRequest, FolderBody, FolderNameRequest, ListedFolderBody};
use super::folder::FolderPlace;
use super::service::FolderService;
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::auth::current_user::CurrentUser;

/// `GET /api/folders` (DM-02.5): 200 with the user's own folders by name.
pub async fn list_own_folders(
    State(folder_service): State<FolderService>,
    current_user: CurrentUser,
) -> Result<Json<Vec<ListedFolderBody>>, AppError> {
    list_folders(&folder_service, &current_user.user, FolderPlace::Personal).await
}

/// `GET /api/teams/{team_id}/folders` (DM-02.5): 200 with the team's folders by name.
pub async fn list_team_folders(
    State(folder_service): State<FolderService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
) -> Result<Json<Vec<ListedFolderBody>>, AppError> {
    let place = FolderPlace::Team(&team_id);
    list_folders(&folder_service, &current_user.user, place).await
}

async fn list_folders(
    folder_service: &FolderService,
    user: &User,
    place: FolderPlace<'_>,
) -> Result<Json<Vec<ListedFolderBody>>, AppError> {
    let folders = folder_service.list(user, place).await?;
    Ok(Json(
        folders.into_iter().map(ListedFolderBody::from).collect(),
    ))
}

/// `POST /api/folders` (DM-02.1): 201 with the folder; 400 `invalid_json`, 422 `invalid_fields`, 409
/// `folder_name_taken`.
pub async fn create_own_folder(
    State(folder_service): State<FolderService>,
    current_user: CurrentUser,
    request: Result<Json<FolderNameRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<FolderBody>), AppError> {
    let place = FolderPlace::Personal;
    create_folder(&folder_service, &current_user.user, place, request).await
}

/// `POST /api/teams/{team_id}/folders` (DM-02.1): as [`create_own_folder`], for the team.
pub async fn create_team_folder(
    State(folder_service): State<FolderService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
    request: Result<Json<FolderNameRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<FolderBody>), AppError> {
    let place = FolderPlace::Team(&team_id);
    create_folder(&folder_service, &current_user.user, place, request).await
}

async fn create_folder(
    folder_service: &FolderService,
    user: &User,
    place: FolderPlace<'_>,
    request: Result<Json<FolderNameRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<FolderBody>), AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let folder = folder_service.create(user, place, &request.name).await?;
    Ok((StatusCode::CREATED, Json(folder.into())))
}

/// `PATCH /api/folders/{folder_id}` (DM-02.2): 200 with the folder; the refusals of
/// [`create_own_folder`] and 404 `not_found`.
pub async fn rename_own_folder(
    State(folder_service): State<FolderService>,
    current_user: CurrentUser,
    Path(folder_id): Path<String>,
    request: Result<Json<FolderNameRequest>, JsonRejection>,
) -> Result<Json<FolderBody>, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let folder = folder_service
        .rename(
            &current_user.user,
            FolderPlace::Personal,
            &folder_id,
            &request.name,
        )
        .await?;
    Ok(Json(folder.into()))
}

/// `PATCH /api/teams/{team_id}/folders/{folder_id}` (DM-02.2): as [`rename_own_folder`], for the
/// team.
pub async fn rename_team_folder(
    State(folder_service): State<FolderService>,
    current_user: CurrentUser,
    Path((team_id, folder_id)): Path<(String, String)>,
    request: Result<Json<FolderNameRequest>, JsonRejection>,
) -> Result<Json<FolderBody>, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let folder = folder_service
        .rename(
            &current_user.user,
            FolderPlace::Team(&team_id),
            &folder_id,
            &request.name,
        )
        .await?;
    Ok(Json(folder.into()))
}

/// `DELETE /api/folders/{folder_id}` (DM-02.6): 204, and its diagrams stay; 404 `not_found`.
pub async fn delete_own_folder(
    State(folder_service): State<FolderService>,
    current_user: CurrentUser,
    Path(folder_id): Path<String>,
) -> Result<StatusCode, AppError> {
    folder_service
        .delete(&current_user.user, FolderPlace::Personal, &folder_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/teams/{team_id}/folders/{folder_id}` (DM-02.6): as [`delete_own_folder`], for the
/// team.
pub async fn delete_team_folder(
    State(folder_service): State<FolderService>,
    current_user: CurrentUser,
    Path((team_id, folder_id)): Path<(String, String)>,
) -> Result<StatusCode, AppError> {
    folder_service
        .delete(&current_user.user, FolderPlace::Team(&team_id), &folder_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `PUT /api/diagrams/{diagram_id}/folder` (DM-02.3): 204, also when the diagram is in that folder
/// already; 400 `invalid_json`, 404 `not_found`, 403 `forbidden`, 422 `folder_not_found` for a
/// folder that is not in the diagram's place.
pub async fn put_diagram_in_folder(
    State(folder_service): State<FolderService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    request: Result<Json<DiagramFolderRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    folder_service
        .put_diagram(
            &current_user.user,
            &diagram_id,
            request.folder_id.as_deref(),
        )
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
