//! The revisions of the protocol the server speaks, and the check for every other one (MC-01.2). `rmcp`
//! compares the header `MCP-Protocol-Version` with each revision it knows, not with these.

use axum::Json;
use axum::body::{Body, Bytes};
use axum::extract::{FromRequest, Request};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use rmcp::ErrorData;
use rmcp::model::{JsonRpcError, ProtocolVersion, RequestId};
use rmcp::transport::common::http_header::HEADER_MCP_PROTOCOL_VERSION;
use serde::Deserialize;
use serde_json::Value;

use crate::error::AppError;
use crate::features::diagrams::handlers::document_rejection_error;

/// The revisions the server speaks, the newest first.
pub const SPOKEN_REVISIONS: &[ProtocolVersion] = &[
    ProtocolVersion::V_2026_07_28,
    ProtocolVersion::V_2025_11_25,
    ProtocolVersion::V_2025_06_18,
];

/// What `initialize` is answered with when it names a revision the server does not speak; the client
/// then decides whether it goes on (decision D2 of the mcp-server plan).
pub const NEWEST_REVISION_WITH_INITIALIZE: ProtocolVersion = ProtocolVersion::V_2025_11_25;

/// The method that opens a connection in the revisions before 2026-07-28.
const INITIALIZE_METHOD: &str = "initialize";

/// What the check reads of a message. The rest of it is for `rmcp`, which also tells what is wrong with
/// a message that cannot be read.
#[derive(Debug, Default, Deserialize)]
struct MessageStart {
    id: Option<Value>,
    method: Option<String>,
    params: Option<MessageParameters>,
}

#[derive(Debug, Deserialize)]
struct MessageParameters {
    #[serde(rename = "_meta")]
    meta: Option<MessageMeta>,
}

#[derive(Debug, Deserialize)]
struct MessageMeta {
    #[serde(rename = "io.modelcontextprotocol/protocolVersion")]
    protocol_version: Option<String>,
}

impl MessageStart {
    fn revision_in_meta(&self) -> Option<&str> {
        self.params
            .as_ref()?
            .meta
            .as_ref()?
            .protocol_version
            .as_deref()
    }

    fn is_request(&self) -> bool {
        self.id.is_some() && self.method.is_some()
    }

    fn request_id(self) -> Option<RequestId> {
        serde_json::from_value(self.id?).ok()
    }
}

/// A layer in front of `rmcp`: a message in a revision the server does not speak answers 400 with
/// `-32022` and the revisions it does, and a request that names none 400 with `-32020`, since only
/// revisions before 2025-06-18 go without the header. `initialize` goes on whatever it names. A body over
/// the route's limit answers 413 `diagram_too_large`.
pub async fn refuse_other_revisions(request: Request, next: Next) -> Result<Response, AppError> {
    if request.method() != Method::POST {
        return Ok(next.run(request).await);
    }
    let (request_parts, body) = request.into_parts();
    let body = Bytes::from_request(Request::from_parts(request_parts.clone(), body), &())
        .await
        .map_err(document_rejection_error)?;
    let message: MessageStart = serde_json::from_slice(&body).unwrap_or_default();
    if let Some(refusal) = revision_refusal(&request_parts.headers, &message) {
        let error = JsonRpcError::new(message.request_id(), refusal);
        return Ok((StatusCode::BAD_REQUEST, Json(error)).into_response());
    }
    let request = Request::from_parts(request_parts, Body::from(body));
    Ok(next.run(request).await)
}

/// Why the message is refused for its revision, `None` when it is not. The header counts before `_meta`,
/// and `rmcp` refuses the two when they differ. It also refuses a header that is no text.
fn revision_refusal(headers: &HeaderMap, message: &MessageStart) -> Option<ErrorData> {
    if message.method.as_deref() == Some(INITIALIZE_METHOD) {
        return None;
    }
    let header = headers.get(HEADER_MCP_PROTOCOL_VERSION);
    let named_revision = match header {
        Some(value) => value.to_str().ok(),
        None => message.revision_in_meta(),
    };
    match named_revision {
        Some(revision) if is_spoken(revision) => None,
        Some(revision) => {
            let requested = serde_json::from_value(Value::from(revision)).ok()?;
            Some(ErrorData::unsupported_protocol_version(
                requested,
                SPOKEN_REVISIONS,
            ))
        }
        None if header.is_none() && message.is_request() => Some(ErrorData::header_mismatch(
            "The header MCP-Protocol-Version is missing. Send the revision of the protocol in it.",
            None,
        )),
        None => None,
    }
}

fn is_spoken(revision: &str) -> bool {
    SPOKEN_REVISIONS
        .iter()
        .any(|spoken| spoken.as_str() == revision)
}
