//! The bodies of the notification endpoints.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/// The body of `PUT /api/account/notifications`: any of the kinds with `true` or `false`.
pub type NotificationChanges = Map<String, Value>;

/// The answer of `GET` and `PUT /api/account/notifications`: every kind with whether it is on.
pub type NotificationsBody = Map<String, Value>;

/// The body of `POST /api/unsubscribe`. Not `Debug`, so the token never reaches a log line.
#[derive(Deserialize)]
pub struct UnsubscribeRequest {
    /// The token of the link.
    #[serde(default)]
    pub token: String,
}

/// The answer to it.
#[derive(Debug, Serialize)]
pub struct UnsubscribedBody {
    /// The kind that is off now.
    pub kind: &'static str,
}
