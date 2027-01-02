//! The bodies of the instance settings endpoints.

use serde::Serialize;
use serde_json::{Map, Value};

/// The body of `PUT /api/instance/settings`: any of the setting keys with their new values.
pub type InstanceSettingsChanges = Map<String, Value>;

/// The answer of `GET` and `PUT /api/instance/settings`: every instance setting with its value.
pub type InstanceSettingsBody = Map<String, Value>;

/// The answer of `GET /api/instance/public` (SV-05.7, D3): only what the signed-out pages need,
/// never another setting.
#[derive(Debug, Serialize)]
pub struct PublicInstanceBody {
    /// Whether `/login` links to `/sign-up` and sign-up works (SV-05.6).
    pub sign_up_open: bool,
    /// Whether this instance sends email, so `/login` links to `/forgot-password` (AC-05.1). Off,
    /// and on with settings that cannot work, both answer `false`; no other email setting is here.
    pub email_on: bool,
    /// The name of the sign-in provider, for "Continue with <name>" and the pages of the teams (TM-08.2,
    /// TM-10.1). Left out without a provider that people can sign in at.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub provider_name: Option<String>,
    /// `false` while only instance admins can sign in with a password, so `/login` keeps the form behind
    /// "Sign in as admin" (TM-08.8), also when nobody can sign in at the provider. Left out otherwise.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub password_sign_in: Option<bool>,
    /// Whether the admin lets programs at the diagrams (AP-10.8). The pages ask before they offer tools
    /// to an agent in the browser, on `/draw` without a session too (MC-08.7).
    pub api_open: bool,
    /// Where the running version's source code is, for the footer of every server page
    /// (SV-09.3): `DBTABLESKETCH_SOURCE_URL` when it is set, else the build's own source.
    pub source_url: String,
}
