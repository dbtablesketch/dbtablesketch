//! The requests of a live document (`09-core-interface.md`, Live editing): `live.start`,
//! `live.receive` and `live.stop`. They are answered beside the registry of `core.rs`, so a core
//! without the feature `live` does not list them, and `hello` names them only once the live editor
//! uses them.

use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};

use super::live_session::{receive_batch, receive_refusal, start, stop};
use crate::core::{CoreEnvironment, RequestHandler};
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};
use crate::session::CoreState;

/// The request with a message of the server. The dispatcher does not look for issues that are due
/// before it: many can come in a row, and none of them needs the issues.
pub(crate) const RECEIVE_REQUEST: &str = "live.receive";

const LIVE_REQUESTS: [(&str, RequestHandler); 3] = [
    ("live.start", start_request),
    (RECEIVE_REQUEST, receive_request),
    ("live.stop", stop_request),
];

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
    if let Err(failure) = refuse_code(request_type, state) {
        return Some(Err(failure));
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

/// The server cannot change the DBML text yet, so nothing changes it here: typed code does, and so
/// does the reader when a kept text does not say what the diagram has.
fn refuse_code(request_type: &str, state: &CoreState) -> Result<(), CoreFailure> {
    let Some(open) = state.open.as_ref().filter(|_| state.live.is_some()) else {
        return Ok(());
    };
    let has_text = open.diagram.dbml_text.is_some();
    if request_type == "dbml.edit" || (request_type == "dbml.get" && has_text) {
        return Err(CoreFailure::new(
            ErrorCode::Unsupported,
            "Live editing does not support changing the code yet",
        ));
    }
    Ok(())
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
