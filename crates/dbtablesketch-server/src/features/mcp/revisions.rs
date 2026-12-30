//! The revisions of the protocol the server speaks, and the check for every other one (MC-01.2). `rmcp`
//! compares the header `MCP-Protocol-Version` with each revision it knows, not with these.

use std::collections::HashMap;

use axum::Json;
use axum::body::{Body, Bytes};
use axum::extract::{DefaultBodyLimit, FromRequest, Request};
use axum::http::{HeaderMap, Method, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use rmcp::ErrorData;
use rmcp::model::{ErrorCode, JsonRpcError, ProtocolVersion, RequestId};
use rmcp::transport::common::http_header::HEADER_MCP_PROTOCOL_VERSION;
use serde_json::Value;
use serde_json::value::RawValue;

use crate::error::AppError;
use crate::features::api::token_bearer::WithoutToken;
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

/// The method that opens a connection in the revisions before 2026-07-28, which has none.
pub const INITIALIZE_METHOD: &str = "initialize";

/// The most bytes of a message without a token. The one tool there gives a link, and what fits in
/// [`LONGEST_LINK`](super::schema_link::LONGEST_LINK) has at most six bytes in JSON for each character of
/// it, so that nobody can fill the memory with more (MC-02.5).
pub const LARGEST_MESSAGE_WITHOUT_A_TOKEN: usize = 512 * 1024;

/// The key of `_meta` that names the revision of a request.
const REVISION_META_KEY: &str = "io.modelcontextprotocol/protocolVersion";

/// The answer to a method nobody here knows.
pub fn unknown_method() -> ErrorData {
    ErrorData::new(
        ErrorCode::METHOD_NOT_FOUND,
        "Unknown method. This server has tools only: call tools/list or tools/call.",
        None,
    )
}

/// What the check reads of a message, each field by itself: one of another type hides no other. The rest
/// is for `rmcp`, which also tells what is wrong with a message.
struct MessageStart<'body> {
    /// The fields as they stand in the body, none when the message is no object.
    fields: HashMap<String, &'body RawValue>,
    is_object: bool,
}

impl<'body> MessageStart<'body> {
    /// `None` for a body that is no JSON.
    fn read(body: &'body [u8]) -> Option<Self> {
        let message: &RawValue = serde_json::from_slice(body).ok()?;
        let fields = fields_of(message);
        Some(Self {
            is_object: fields.is_some(),
            fields: fields.unwrap_or_default(),
        })
    }

    fn is_initialize(&self) -> bool {
        let method = self.fields.get("method").copied().and_then(text_of);
        method.as_deref() == Some(INITIALIZE_METHOD)
    }

    /// The revision `initialize` asks for.
    fn revision_to_open(&self) -> Option<String> {
        let parameters = fields_of(self.fields.get("params")?)?;
        text_of(parameters.get("protocolVersion")?)
    }

    fn revision_in_meta(&self) -> Option<String> {
        let parameters = fields_of(self.fields.get("params")?)?;
        let meta = fields_of(parameters.get("_meta")?)?;
        text_of(meta.get(REVISION_META_KEY)?)
    }

    /// Whether the message asks for an answer. A list of messages counts as one that does, since only a
    /// revision that is not spoken has lists.
    fn is_request(&self) -> bool {
        !self.is_object || (self.fields.contains_key("id") && self.fields.contains_key("method"))
    }

    fn request_id(&self) -> Option<RequestId> {
        serde_json::from_str(self.fields.get("id")?.get()).ok()
    }
}

/// The fields of a JSON object, `None` for any other value.
fn fields_of(value: &RawValue) -> Option<HashMap<String, &RawValue>> {
    serde_json::from_str(value.get()).ok()
}

/// The text of a JSON string, `None` for any other value.
fn text_of(value: &RawValue) -> Option<String> {
    serde_json::from_str(value.get()).ok()
}

/// A layer in front of `rmcp`: a message in a revision the server does not speak answers 400 with
/// `-32022` and the revisions it does, and a request that names none 400 with `-32020`, since only
/// revisions before 2025-06-18 go without the header. `initialize` goes on whatever revision it names, as
/// long as its header names the same one; as a request of 2026-07-28, with that revision in its header and in
/// `_meta`, it is an unknown method and answers 404 with `-32601` (MC-01.4). A header that is there twice or is no text answers 400 with
/// `-32020` (MC-01.4). A body over the route's limit answers 413 `diagram_too_large`, and
/// one without a token over [`LARGEST_MESSAGE_WITHOUT_A_TOKEN`] too.
pub async fn refuse_other_revisions(
    mut request: Request,
    next: Next,
) -> Result<Response, AppError> {
    if request.method() != Method::POST {
        return Ok(next.run(request).await);
    }
    if request.extensions().get::<WithoutToken>().is_some() {
        DefaultBodyLimit::max(LARGEST_MESSAGE_WITHOUT_A_TOKEN).apply(&mut request);
    }
    let (request_parts, body) = request.into_parts();
    let body = Bytes::from_request(Request::from_parts(request_parts.clone(), body), &())
        .await
        .map_err(document_rejection_error)?;
    let message = MessageStart::read(&body);
    if let Some(refusal) = revision_refusal(&request_parts.headers, message.as_ref()) {
        let request_id = message.as_ref().and_then(MessageStart::request_id);
        let status = if refusal.code == ErrorCode::METHOD_NOT_FOUND {
            StatusCode::NOT_FOUND
        } else {
            StatusCode::BAD_REQUEST
        };
        let error = JsonRpcError::new(request_id, refusal);
        return Ok((status, Json(error)).into_response());
    }
    let request = Request::from_parts(request_parts, Body::from(body));
    Ok(next.run(request).await)
}

/// Why the message is refused for its revision, `None` when it is not. The header counts before `_meta`,
/// and `rmcp` refuses the two when they differ. It also refuses a body that is no JSON, which has no
/// message here. No text here repeats what was sent.
fn revision_refusal(headers: &HeaderMap, message: Option<&MessageStart<'_>>) -> Option<ErrorData> {
    let header = match revision_in_header(headers) {
        Ok(header) => header,
        Err(problem) => return Some(ErrorData::header_mismatch(problem, None)),
    };
    if let Some(opening) = message.filter(|message| message.is_initialize()) {
        // Only a request of the newest revision names it in `_meta` too, and there the method is gone.
        let newest_revision = ProtocolVersion::V_2026_07_28;
        if header == Some(newest_revision.as_str())
            && opening.revision_in_meta().as_deref() == header
        {
            return Some(unknown_method());
        }
        // `rmcp` would answer `-32600` here, and write both to the log.
        let differs = header
            .zip(opening.revision_to_open())
            .is_some_and(|(in_header, in_body)| in_header != in_body);
        return differs.then(|| {
            ErrorData::header_mismatch(
                "The header MCP-Protocol-Version and params.protocolVersion differ. Send the same revision in both.",
                None,
            )
        });
    }
    let named_revision = match header {
        Some(revision) => Some(revision.to_owned()),
        None => message.and_then(MessageStart::revision_in_meta),
    };
    let is_request = message.is_some_and(MessageStart::is_request);
    match named_revision {
        Some(revision) if !is_spoken(&revision) => {
            let requested = serde_json::from_value(Value::from(revision)).ok()?;
            Some(ErrorData::unsupported_protocol_version(
                requested,
                SPOKEN_REVISIONS,
            ))
        }
        _ if header.is_none() && is_request => Some(ErrorData::header_mismatch(
            "The header MCP-Protocol-Version is missing. Send the revision of the protocol in it.",
            None,
        )),
        _ => None,
    }
}

/// The revision in the header, `None` without one, or what is wrong with the header.
fn revision_in_header(headers: &HeaderMap) -> Result<Option<&str>, &'static str> {
    let mut values = headers.get_all(HEADER_MCP_PROTOCOL_VERSION).iter();
    let Some(value) = values.next() else {
        return Ok(None);
    };
    if values.next().is_some() {
        return Err("The header MCP-Protocol-Version is there more than once. Send it once.");
    }
    value.to_str().map(Some).map_err(
        |_| "The header MCP-Protocol-Version is no text. Send the revision of the protocol in it.",
    )
}

fn is_spoken(revision: &str) -> bool {
    SPOKEN_REVISIONS
        .iter()
        .any(|spoken| spoken.as_str() == revision)
}
