//! How `/v1` reads a JSON body (AP-09.3): what is wrong with it is told in the API's own words, which
//! never quote more of it than the name of a field.

use std::borrow::Cow;

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRequest, Request};
use axum::http::StatusCode;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value};

use crate::error::{AppError, FieldError};

/// The code of a field the endpoint does not know.
pub const UNKNOWN_FIELD_CODE: &str = "unknown_field";

/// A request body with the fields it may have. A field whose value may be of a wrong type is a
/// [`Value`], so that the service can say which one it is.
pub trait RequestFields: DeserializeOwned {
    /// The names of all its fields.
    const FIELD_NAMES: &'static [&'static str];
}

/// The JSON object a request to `/v1` sends. Another content type answers 415
/// `unsupported_media_type`, a body over the route's limit 413 `diagram_too_large` (AP-10.5), one
/// that is no JSON object 400 `invalid_json`, and fields that `Fields` does not have 422 `invalid_fields`.
#[derive(Debug)]
pub struct JsonBody<Fields>(pub Fields);

impl<RouterState, Fields> FromRequest<RouterState> for JsonBody<Fields>
where
    RouterState: Send + Sync,
    Fields: RequestFields,
{
    type Rejection = AppError;

    async fn from_request(request: Request, state: &RouterState) -> Result<Self, AppError> {
        let Json(fields) = Json::<Map<String, Value>>::from_request(request, state)
            .await
            .map_err(json_rejection_error)?;
        let unknown_fields: Vec<FieldError> = fields
            .keys()
            .filter(|name| !Fields::FIELD_NAMES.contains(&name.as_str()))
            .map(|name| FieldError {
                field: Cow::Owned(name.clone()),
                code: UNKNOWN_FIELD_CODE,
                message: "This endpoint has no such field.",
            })
            .collect();
        if !unknown_fields.is_empty() {
            return Err(AppError::InvalidFields(unknown_fields));
        }
        serde_json::from_value(Value::Object(fields))
            .map(Self)
            .map_err(|_| AppError::InvalidJson)
    }
}

fn json_rejection_error(rejection: JsonRejection) -> AppError {
    match rejection {
        JsonRejection::MissingJsonContentType(_) => AppError::UnsupportedMediaType {
            message: "Send the body as application/json.",
        },
        rejection if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE => {
            AppError::DiagramTooLarge
        }
        _ => AppError::InvalidJson,
    }
}
