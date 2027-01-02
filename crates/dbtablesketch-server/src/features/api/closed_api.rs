//! The admin's switch for the API for programs (AP-10.8), which closes `/mcp` too (MC-01.6).

use axum::extract::{Request, State};
use axum::middleware::Next;
use axum::response::Response;

use super::request_limit::RequestsPerMinute;
use super::token_bearer::AnonymousIsAllowed;
use crate::error::AppError;
use crate::features::instance::service::InstanceSettingsService;

/// A layer on one route: 403 `api_closed` while the instance setting `api_open` is off, before a token
/// is looked at. It leaves the admin's limit for the next layer, which counts only what gets this far, and
/// whether `/mcp` takes requests without a token (MC-02.5).
pub async fn refuse_while_closed(
    State(instance_settings): State<InstanceSettingsService>,
    mut request: Request,
    next: Next,
) -> Result<Response, AppError> {
    let settings = instance_settings.read().await?;
    if !settings.api_open {
        return Err(AppError::ApiClosed);
    }
    let limit = RequestsPerMinute(settings.api_requests_per_minute);
    request.extensions_mut().insert(limit);
    let anonymous = AnonymousIsAllowed(settings.mcp_anonymous);
    request.extensions_mut().insert(anonymous);
    Ok(next.run(request).await)
}
