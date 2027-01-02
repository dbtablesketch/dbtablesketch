//! The requests of a live document (`09-core-interface.md`, Live editing): `live.start`,
//! `live.receive`, `live.stop`, `live.expect_own`, `live.read_waiting` and `live.read_code_edits`. They are
//! answered beside the registry of `core.rs` and `REQUEST_TYPES`, so a core without the feature `live` knows nothing of them. One with it names
//! them in `hello`.

use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};

use super::live_code_session::read_code_edits;
use super::live_session::{
    expect_own, no_live_document, read_unsent_code, read_waiting, receive_batch, receive_refusal,
    require_edit_access, start, stop,
};
use crate::core::{CoreEnvironment, RequestHandler};
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};
use crate::session::CoreState;

/// The request with a message of the server. The dispatcher does not look for issues that are due
/// before it: many can come in a row, and none of them needs the issues.
pub(crate) const RECEIVE_REQUEST: &str = "live.receive";

const LIVE_REQUESTS: [(&str, RequestHandler); 6] = [
    ("live.start", start_request),
    (RECEIVE_REQUEST, receive_request),
    ("live.stop", stop_request),
    ("live.expect_own", expect_own_request),
    ("live.read_waiting", read_waiting_request),
    ("live.read_code_edits", read_code_edits_request),
];

/// The names of the requests, for `hello`.
pub(crate) fn live_request_types() -> impl Iterator<Item = &'static str> {
    LIVE_REQUESTS.iter().map(|(request_type, _)| *request_type)
}

fn invalid(message: impl Into<String>) -> CoreFailure {
    CoreFailure::new(ErrorCode::InvalidRequest, message)
}

/// Answers a request about a live document, or one that a live document refuses; none for every
/// other.
pub(crate) fn answer_live_request(
    message: &Value,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Option<Result<Value, CoreFailure>> {
    let request_type = message["type"].as_str()?;
    if request_type == "dbml.edit" {
        if let Err(failure) = require_edit_access(state) {
            return Some(Err(failure));
        }
        // Typing goes on, so what the server refused is tried again with it.
        state.code.is_code_held = false;
    }
    let mut requests = LIVE_REQUESTS.iter();
    let (_, handler) = requests.find(|(name, _)| *name == request_type)?;
    let Some(payload) = message["payload"].as_object() else {
        return Some(Err(invalid(format!(
            "{request_type} needs a payload object"
        ))));
    };
    Some(handler(payload, state, environment))
}

fn start_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let Some(revision) = payload.get("revision").and_then(Value::as_u64) else {
        return Err(invalid("live.start needs the revision of the document"));
    };
    let access = payload.get("access");
    let can_edit = match access.and_then(Value::as_str) {
        Some("view" | "comment") => false,
        Some("edit" | "admin") => true,
        _ => {
            return Err(invalid(format!(
                "Unknown access {}",
                javascript_text(access)
            )));
        }
    };
    start(state, revision, can_edit)?;
    Ok(json!({}))
}

fn stop_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    stop(state);
    Ok(json!({}))
}

fn expect_own_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let batch_id = payload.get("batch_id").and_then(Value::as_str);
    let label = match payload.get("label") {
        Some(Value::String(label)) => Some(Some(label.as_str())),
        Some(Value::Null) => Some(None),
        _ => None,
    };
    let (Some(batch_id), Some(label)) = (batch_id, label) else {
        return Err(invalid(
            "live.expect_own needs the id of a batch, and a label or null",
        ));
    };
    expect_own(state, batch_id, label)?;
    Ok(json!({}))
}

fn read_waiting_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let mut answer = json!({ "changes": read_waiting(state) });
    if let Some(unsent_code) = read_unsent_code(state) {
        answer["unsent_code"] = unsent_code;
    }
    Ok(answer)
}

fn read_code_edits_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let changes = read_code_edits(state);
    let live = state.live.as_ref().ok_or_else(no_live_document)?;
    Ok(json!({
        "revision": live.revision,
        "text_revision": state.code.text_revision,
        "changes": changes,
    }))
}

fn receive_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let message = payload.get("message").unwrap_or(&Value::Null);
    let received = match message["type"].as_str() {
        Some("batch") => receive_batch(state, environment, read_message(message)?)?,
        Some("refused") => receive_refusal(state, environment, read_message(message)?)?,
        _ => return Err(invalid("live.receive takes a batch or refused message")),
    };
    Ok(json!(received))
}

fn read_message<Message: DeserializeOwned>(message: &Value) -> Result<Message, CoreFailure> {
    Message::deserialize(message)
        .map_err(|error| invalid(format!("live.receive cannot read the message: {error}")))
}
