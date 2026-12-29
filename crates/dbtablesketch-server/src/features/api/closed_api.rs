//! The admin's switch for the API for programs (AP-10.8).

use axum::extract::{Request, State};
use axum::middleware::Next;
use axum::response::Response;

use crate::error::AppError;
use crate::features::instance::service::InstanceSettingsService;

/// A layer on one route: 403 `api_closed` while the instance setting `api_open` is off, before a token
/// is looked at.
pub async fn refuse_while_closed(
    State(instance_settings): State<InstanceSettingsService>,
    request: Request,
    next: Next,
) -> Result<Response, AppError> {
    if !instance_settings.read().await?.api_open {
        return Err(AppError::ApiClosed);
    }
    Ok(next.run(request).await)
}
