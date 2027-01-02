//! The one error type handlers answer with, and how it becomes an HTTP response (SV-01.11).
//!
//! Every API error answers `{"error":{"code":...,"message":...}}`. The codes are a closed list the
//! API promises to keep:
//!
//! - `not_found` (404): no such endpoint or resource.
//! - `method_not_allowed` (405): the path of `/v1` takes other methods, which `Allow` names (AP-09.2).
//! - `invalid_json` (400): the body is not the JSON object the endpoint takes.
//! - `invalid_fields` (422): some fields break their rules; the answer adds `fields`, one entry
//!   per failing field with its own code (`name_required`, `name_too_long`, `email_invalid`,
//!   `email_required`, `password_length`, `password_required`, `unknown_setting`,
//!   `setting_boolean_required`, `update_check_invalid`, `audit_days_invalid`,
//!   `api_requests_per_minute_invalid`, an API token's
//!   `team_id_invalid`, `scope_invalid` and `expiry_invalid` (AP-01.1), `unknown_field` in `/v1`
//!   (AP-09.3), a new diagram's `one_input_required`, `ddl_invalid`, `dbml_invalid`, `patch_invalid`,
//!   `patch_too_deep`, `patch_version_unknown`, `name_invalid`, `dialect_invalid`, `dialect_required`
//!   and `dialect_not_allowed` and a header's `idempotency_key_invalid` there (AP-06), a proposal's
//!   `title_required`, `title_too_long`, `title_invalid`, `message_too_long` and `message_invalid`
//!   (PR-01.4), `reason_too_long` and `reason_invalid` when it is declined (PR-04.5), `state_unknown` and
//!   `after_invalid` of their list, a message's
//!   `text_required`, `text_too_long`, `text_invalid` and `id_invalid` (DS-10.4), `count_invalid`
//!   (DS-03.6), those of the audit log's filter in `features/audit/filter.rs`) and message.
//! - `invalid_credentials` (401): sign-in with a wrong password or an unknown email, the same
//!   answer for both (SV-04.3).
//! - `account_suspended` (403): sign-in with the right password, or through the provider, to a suspended
//!   account (SV-10.3, TM-08.7).
//! - `sign_in_failed` (401): signing in at the provider came to nothing, whichever check refused it
//!   (TM-08.3).
//! - `no_account` (403): the provider vouched for somebody who has no account here, or may not have one,
//!   the same answer for both (TM-08.4).
//! - `identity_in_use` (409): the identity somebody connects at the provider is connected to another
//!   account (TM-08.6).
//! - `already_connected` (409): the account has an identity at the provider already (TM-08.6).
//! - `last_sign_in_method` (409): disconnecting would leave no way to sign in (TM-08.6).
//! - `sign_in_again` (403): an account without a password needs a sign-in at the provider from the last
//!   minutes in this session, of the identity it is connected to (TM-08.9).
//!   A route of `/v1` answers it while the API token rests, until its person signs in (AP-01.6).
//! - `unauthenticated` (401): the endpoint needs a session and the request has no working one
//!   (SV-04.2).
//!   A route of `/v1` answers it to a request without an API token (AP-01.3).
//! - `invalid_token` (401): the API token of a request to `/v1` is malformed, unknown, expired or
//!   revoked, the same answer for all (AP-01.3).
//! - `insufficient_scope` (403): the API token may not do this, whatever its person may; the
//!   `WWW-Authenticate` header names the scope it needs (AP-01.4).
//! - `rate_limited` (429): more requests to `/v1` within a minute than the instance admin allows; the
//!   answer has `Retry-After` in seconds and the `X-RateLimit-` headers (AP-10.4).
//! - `api_closed` (403): a request to a route of `/v1` while the instance admin has the API turned
//!   off, whatever its token (AP-10.8).
//! - `last_admin` (409): the last instance admin who is not suspended would be demoted, suspended or
//!   deleted (SV-10.4, AC-02.5).
//! - `own_account` (409): an instance admin deletes their own account among those of the others, or asks
//!   what that would do; it goes through the account page, with the password (SV-10.5).
//! - `forbidden` (403): the signed-in user may not do this, such as a user who is not the
//!   instance admin changing the instance settings (SV-05.2), or a level on the diagram that is too
//!   low (TM-03.1), or a role in the team (TM-02.1).
//! - `cross_origin` (403): an unsafe API request (`POST`, `PUT`, `PATCH`, `DELETE`) came from
//!   another site (SV-04.13), or a live connection was not asked for by a page of this instance
//!   (RT-04.1).
//! - `sign_up_closed` (403): sign-up while the instance admin has it off (SV-05.6).
//! - `setup_token_invalid` (403): setup without the server's setup token (SV-03.6).
//! - `email_taken` (409): an account with this email exists, compared without case (AC-01.3,
//!   AC-01.5).
//! - `wrong_password` (422): the account page's `current_password` is missing or wrong; the
//!   answer adds `fields` with `current_password` under the same code (AC-01.5, AC-01.6).
//! - `setup_required` (409): no user exists yet, so every API path but health and setup waits for
//!   setup (SV-03.1).
//! - `already_set_up` (409): the instance already has its first user (SV-03.4, SV-03.5).
//! - `too_many_sign_ins` (429): too many failed sign-ins from this client address, or for this
//!   email from it; the answer has `Retry-After` in seconds (SV-04.11).
//! - `diagram_exists` (409): a new diagram's id is taken by a stored diagram (SV-06.1).
//! - `revision_conflict` (409): a save started from an older revision than the stored one, or a
//!   version is tagged from another one; the answer adds `revision`, the stored revision (SV-06.4,
//!   VH-01.3).
//! - `invalid_document` (422): the document is not one of a DBTableSketch diagram (SV-06.7).
//! - `format_too_new` (422): the document's `format_version` is newer than this server reads
//!   (SV-06.7).
//! - `invalid_schema` (422): SQL, DBML or a patch sent to `/v1` cannot be read or holds no table, or a
//!   proposal's patch does not run on its diagram; the answer adds `line` and `column` when they are
//!   known, or `op_index` for a patch (AP-06.5, PR-01.2).
//! - `no_changes` (422): a proposal's patch changes nothing in the diagram (PR-01.2).
//! - `schema_too_large` (413): SQL, DBML or a patch sent to `/v1` is over the import's limit, or the
//!   patch copies so much that the diagram would be far too large (AP-10.5).
//! - `link_too_long` (413): the link a tool of `/mcp` would make of a schema is too long to be used (MC-02.3).
//! - `busy` (503): so many imports run that this one found no place in time (AP-10.6), or the assistant
//!   answers as many people as it can (AI-11.7); the answer has `Retry-After` in seconds.
//! - `still_creating` (409): the first request with this `Idempotency-Key` still runs; the answer has
//!   `Retry-After` in seconds (AP-06.6).
//! - `idempotency_key_reused` (422): the first request with this `Idempotency-Key` had another body, or
//!   went to another address (AP-06.6, AP-07.3).
//! - `too_many_proposals` (409): the diagram has as many open proposals as it may have (PR-01.4).
//! - `proposal_closed` (409): somebody has decided about the proposal already, or it is expired; the answer
//!   adds `state`, and `closed_at` and `closed_by`, both null for an expired one (PR-04.7).
//! - `review_outdated` (409): the changes of a proposal are not the ones any more that the person saw, since
//!   the diagram was changed; nothing is applied (PR-05.4).
//! - `proposal_does_not_fit` (409): an operation of a proposal does not run on the diagram as it is now; the
//!   answer adds `op_index` when one is at fault (PR-05.2).
//! - `no_changes` (409): applying a proposal would change nothing in the diagram as it is now (PR-04.6).
//! - `invalid_version` (422): a version's name or note breaks its rule; the answer adds `fields`,
//!   as `invalid_fields` does (`name_required`, `name_too_long`, `note_too_long`) (VH-01.3).
//! - `anchor_not_found` (422): a discussion is started about an object that the diagram does not have,
//!   or that is of another kind (DS-01.1), or attached to one (DS-05.3).
//! - `mention_not_allowed` (422): a message newly mentions somebody whom its writer cannot mention there,
//!   with the same answer whether that account exists or not (DS-09.3).
//! - `invalid_status` (422): a discussion's status is neither `open` nor `resolved` (DS-04.1).
//! - `id_taken` (409): the id a browser made for a discussion or a message is another one's (DS-01.2).
//! - `invalid_visibility` (422): a diagram's visibility is neither `private` nor `public`
//!   (SH-01.1).
//! - `diagram_private` (409): a new link or a share image for a diagram that is private, so has
//!   neither (SH-02.4, SH-04.2).
//! - `invalid_role` (422): a role in a team is none of `owner`, `admin` and `member` (TM-02.3), or an
//!   invitation's or one on the instance is neither `admin` nor `member` (TM-01.2, SV-10.4).
//! - `managed_by_provider` (409): the membership follows the sign-in provider, so nobody changes it by hand
//!   (TM-10.4).
//! - `last_owner` (409): the only owner of a team leaves it, is removed or gets a lower role
//!   (TM-02.4), or an account is deleted that is the only owner of teams with other members; the answer
//!   then adds `teams`, their names (TM-01.9, SV-10.5).
//! - `invalid_level` (422): a level on a diagram, or a group's default level, is none of `view`,
//!   `comment`, `edit` and `admin` (TM-04.1, TM-05.4).
//! - `not_in_team` (422): a grant on a diagram, or a place in a user group, for somebody who is not
//!   in the team, whether or not they have an account, or for a group of another team (TM-04.2,
//!   TM-05.3), or a new owner who is not in the team now (SV-10.5).
//! - `guest_level` (422): a guest of a diagram, who is not in its team, would get edit or admin
//!   (TM-06.5).
//! - `group_name_taken` (409): the team has a user group with this name, compared without case
//!   (TM-05.2).
//! - `built_in_group` (409): the group Everyone is renamed, deleted or given other members
//!   (TM-05.1).
//! - `invitation_not_found` (404): no invitation that works has this token, whether it was used,
//!   replaced or revoked, has expired, lost its maker's right to invite or never was (TM-01.6).
//! - `invitation_email_mismatch` (403): the signed-in user's email is not the invited one (TM-01.4).
//! - `body_too_large` (413): the body is larger than the endpoint takes.
//! - `diagram_too_large` (413): a diagram document, or a body sent to `/v1`, larger than
//!   `DBTABLESKETCH_MAX_DIAGRAM_BYTES` (SV-05.8, AP-10.5).
//! - `upgrade_required` (426): a live connection asked for by a request that is no WebSocket
//!   handshake (RT-04.1).
//! - `too_many_connections` (429): one more live connection of somebody who has as many as one may
//!   have (RT-04.10).
//! - `unsupported_media_type` (415): a thumbnail upload whose body is not a WebP or PNG image
//!   (SV-06.13), a share image upload whose body is not a PNG image (SH-04.2), or a body sent to `/v1`
//!   that is not said to be JSON (AP-09.3).
//! - `thumbnail_outdated` (409): a thumbnail upload for an older revision than the stored
//!   thumbnail's; the answer adds `revision`, the stored thumbnail's revision (SV-06.13).
//! - `share_image_outdated` (409): a share image upload for an older revision than the stored share
//!   image's; the answer adds `revision`, the stored share image's revision (SH-04.2).
//! - `playground_closed` (403): a snapshot while the instance admin has the playground closed
//!   (PG-01.5).
//! - `table_cap` (422): a snapshot of a diagram with more tables than the playground's cap
//!   (PG-02.3).
//! - `too_many_snapshots` (429): too many snapshots from this client address within an hour; the
//!   answer has `Retry-After` in seconds (PG-07.3).
//! - `snapshot_expired` (410): the snapshot was there and is past its date (PG-05.3).
//! - `set_by_environment` (409): the settings of email, single sign-on or the assistant change a field
//!   that the environment sets; the answer adds `fields`, one entry per such field under the same code
//!   (SV-11.3, AI-01.3).
//! - `password_required` (422): the email settings have a username and no password for this mail
//!   server, or name another server than the stored password's (SV-11.2). The answer adds `fields`
//!   with `password` under the same code.
//! - `key_required` (422): the assistant's settings name another provider than the stored key's, or
//!   that key cannot be read any more (AI-01.2, AI-01.3). The answer adds `fields` with `key` under the
//!   same code.
//! - `insecure_sign_in` (422): the email settings have a username and no security; the answer adds
//!   `fields` with `security` under the same code (SV-11.5).
//! - `public_url_required` (422): email is turned on without `DBTABLESKETCH_PUBLIC_URL` (SV-11.1).
//! - `email_not_configured` (409): a request for a password reset link while the server sends no email
//!   (AC-05.1).
//! - `too_many_password_resets` (429): too many of these requests from this client address; the answer
//!   has `Retry-After` in seconds (AC-05.6).
//! - `reset_link_not_found` (404): no reset link that works has this token, whether it was used or
//!   replaced, has expired or never was (AC-05.4).
//! - `too_many_avatar_changes` (429): too many changes of this account's photo; the answer has
//!   `Retry-After` in seconds (AC-07.4).
//! - `email_off` (409): a test mail while email is turned off (SV-11.4).
//! - `email_failed` (502): the test mail was not sent; the answer adds `step` (`connect`, `tls`,
//!   `sign_in` or `send`) and `reply`, the mail server's reply or null (SV-11.4).
//! - `assistant_failed` (502): a test request failed; the answer adds `step` (`connect`, `tls`,
//!   `sign_in`, `model`, `tools` or `context`), `status` and `provider_code`, the provider's HTTP status
//!   and error code or null (AI-11.1).
//! - `assistant_key_refused`, `assistant_out_of_credit`, `assistant_busy`, `assistant_model_missing`,
//!   `assistant_request_refused`, `assistant_declined`, `assistant_timeout` and `assistant_unreachable`
//!   (502): the assistant's provider gave no answer; the list with what each means is in
//!   `features/assistant/failure.rs` (AI-11.3).
//! - `provider_changed` (409): a question to the assistant names another host than the one it would go to
//!   now, or another owner of the key, so the person is asked again (AI-01.6, AI-13.4).
//! - `assistant_answering` (409): the assistant still answers another question of this person, or tests
//!   their own key (AI-11.7, AI-13.8).
//! - `internal` (500): an unexpected failure, whose cause only the log holds.
//!
//! Later features add theirs here.

use std::borrow::Cow;

use axum::Json;
use axum::http::header::{CONNECTION, RETRY_AFTER, UPGRADE, WWW_AUTHENTICATE};
use axum::http::{HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use serde_json::{Map, Value, json};

use crate::features::api::idempotency::STILL_CREATING_RETRY_SECONDS;
use crate::features::api::request_limit::RequestCount;
use crate::features::api_tokens::api_token::ApiTokenScope;
use crate::features::assistant::failure::AssistantFailure;
use crate::features::discussions::dto::ParticipantBody;
use crate::features::proposals::proposal::ProposalState;

/// The message an unexpected failure answers with; its cause goes to the log only.
pub const INTERNAL_ERROR_MESSAGE: &str = "Something went wrong on the server.";

/// The code of a change that a locked diagram does not take, of a request and of a live batch
/// (DM-12.6).
pub const DIAGRAM_LOCKED_CODE: &str = "diagram_locked";

/// The code of a missing or wrong current password on the account page (AC-01.5, AC-01.6).
pub const WRONG_PASSWORD_CODE: &str = "wrong_password";

/// What a missing or wrong current password answers.
const WRONG_PASSWORD_MESSAGE: &str = "Your current password is missing or wrong.";

const SET_BY_ENVIRONMENT_CODE: &str = "set_by_environment";
const SET_BY_ENVIRONMENT_MESSAGE: &str =
    "This is set by the server's environment and can only be changed there.";

const EMAIL_PASSWORD_REQUIRED_CODE: &str = "password_required";
const EMAIL_PASSWORD_REQUIRED_MESSAGE: &str = "Enter the password for this mail server.";

const ASSISTANT_KEY_REQUIRED_CODE: &str = "key_required";
const ASSISTANT_KEY_REQUIRED_MESSAGE: &str = "Enter the key for this provider.";

const CLIENT_SECRET_REQUIRED_CODE: &str = "client_secret_required";
const CLIENT_SECRET_REQUIRED_MESSAGE: &str = "Enter the client secret for this provider.";

const ISSUER_UNREACHABLE_CODE: &str = "issuer_unreachable";
const ISSUER_UNREACHABLE_MESSAGE: &str =
    "The server found no provider it can use at this address. Check the address and try again.";

const ISSUER_MISMATCH_CODE: &str = "issuer_mismatch";
const ISSUER_MISMATCH_MESSAGE: &str = "The provider at this address calls itself by another one. \
     Enter its issuer exactly as it writes it, also a slash at the end.";

const INSECURE_SIGN_IN_CODE: &str = "insecure_sign_in";
const INSECURE_SIGN_IN_MESSAGE: &str =
    "A username needs STARTTLS or TLS: without them anybody on the way could read the password.";

/// One field that breaks its rule, in an `invalid_fields` or `invalid_version` answer.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FieldError {
    /// The field's name in the request body: owned when the request chose it, such as an unknown
    /// instance setting's key (SV-05.3).
    pub field: Cow<'static, str>,
    /// The rule's stable code, such as `password_length`.
    pub code: &'static str,
    /// What to change, for the person filling in the form.
    pub message: &'static str,
}

/// An error a handler answers with, each variant with a stable code and status.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    /// No such endpoint or resource: 404, code `not_found`.
    #[error("not found: {message}")]
    NotFound {
        /// What was not found, for the person reading the answer.
        message: String,
    },
    /// The body is not the JSON object the endpoint takes: 400, code `invalid_json`. The parser's
    /// own message is never sent, since it can quote the body.
    #[error("the request body is not valid JSON")]
    InvalidJson,
    /// Some fields break their rules: 422, code `invalid_fields`, with one entry per field.
    #[error("invalid fields")]
    InvalidFields(Vec<FieldError>),
    /// Sign-in with a wrong password or an unknown email: 401, code `invalid_credentials`.
    #[error("invalid credentials")]
    InvalidCredentials,
    /// Sign-in with the right password to a suspended account: 403, code `account_suspended`
    /// (SV-10.3).
    #[error("account suspended")]
    AccountSuspended,
    /// Signing in at the provider came to nothing: 401, code `sign_in_failed` (TM-08.3). Which check
    /// refused it is in the log at most.
    #[error("sign-in at the provider failed")]
    SignInFailed,
    /// The provider vouched for somebody without an account here: 403, code `no_account` (TM-08.4).
    #[error("no account for this sign-in")]
    NoAccount {
        /// What to do about it, with the provider's name.
        message: String,
    },
    /// The identity at the provider is another account's: 409, code `identity_in_use` (TM-08.6).
    #[error("identity in use")]
    IdentityInUse,
    /// The account has an identity at the provider already: 409, code `already_connected` (TM-08.6).
    #[error("already connected")]
    AlreadyConnected,
    /// Disconnecting the only way to sign in: 409, code `last_sign_in_method` (TM-08.6).
    #[error("last sign-in method")]
    LastSignInMethod,
    /// Something that asks for the password, by an account that has none and did not just sign in at the
    /// provider again: 403, code `sign_in_again` (TM-08.9).
    #[error("sign in again")]
    SignInAgain,
    /// No working session: 401, code `unauthenticated`.
    #[error("unauthenticated")]
    Unauthenticated,
    /// A request to `/v1` without an API token: 401, code `unauthenticated` (AP-01.3).
    #[error("no API token")]
    MissingApiToken,
    /// The API token of a request to `/v1` does not work: 401, code `invalid_token` (AP-01.3). It never
    /// says why.
    #[error("invalid API token")]
    InvalidApiToken,
    /// The API token of a request to `/v1` rests until its person signs in: 403, code `sign_in_again`
    /// (AP-01.6).
    #[error("resting API token")]
    RestingApiToken,
    /// The API token's scope is too low for the route: 403, code `insufficient_scope` (AP-01.4).
    #[error("insufficient scope")]
    InsufficientScope {
        /// The scope the route needs.
        needed_scope: ApiTokenScope,
    },
    /// A route of `/v1` while the instance admin has the API turned off: 403, code `api_closed`
    /// (AP-10.8).
    #[error("API closed")]
    ApiClosed,
    /// More requests to `/v1` than the admin's limit allows: 429, code `rate_limited`, with
    /// `Retry-After` and where the count stands (AP-10.4).
    #[error("rate limited")]
    RateLimited {
        /// The count that is at its limit.
        count: RequestCount,
        /// Whole seconds until it begins anew, at least 1.
        retry_after_seconds: u64,
    },
    /// A path of `/v1` with a method it does not take: 405, code `method_not_allowed` (AP-09.2). The
    /// router adds `Allow`.
    #[error("method not allowed")]
    MethodNotAllowed,
    /// The signed-in user may not do this: 403, code `forbidden`.
    #[error("forbidden: {message}")]
    Forbidden {
        /// What the user lacks, for the person reading the answer.
        message: &'static str,
    },
    /// An unsafe API request from another site: 403, code `cross_origin`.
    #[error("cross-origin request")]
    CrossOrigin,
    /// Sign-up while the instance admin has it off: 403, code `sign_up_closed` (SV-05.6).
    #[error("sign-up closed")]
    SignUpClosed,
    /// Sign-up, or an account's new email, with the email of another account, compared without
    /// case: 409, code `email_taken` (AC-01.3, AC-01.5).
    #[error("email taken")]
    EmailTaken,
    /// The account page's current password is missing or wrong: 422, code `wrong_password`, with
    /// the field `current_password` (AC-01.5, AC-01.6).
    #[error("wrong password")]
    WrongPassword,
    /// Deleting something with a confirmation other than the text to type out, an account's email
    /// (AC-02.2) or a team's name (TM-01.8): 422, code `confirmation_mismatch`.
    #[error("confirmation mismatch")]
    ConfirmationMismatch {
        /// What to type.
        message: &'static str,
    },
    /// The last instance admin who is not suspended would be demoted, suspended or deleted: 409, code
    /// `last_admin` (SV-10.4, AC-02.5).
    #[error("last admin")]
    LastAdmin,
    /// The instance admin's own account among those they delete: 409, code `own_account` (SV-10.5).
    #[error("own account")]
    OwnAccount,
    /// Setup without the server's setup token, or with a wrong one: 403, code
    /// `setup_token_invalid`.
    #[error("setup token invalid")]
    SetupTokenInvalid,
    /// No user exists yet: 409, code `setup_required`.
    #[error("setup required")]
    SetupRequired,
    /// The instance already has its first user: 409, code `already_set_up`.
    #[error("already set up")]
    AlreadySetUp,
    /// Too many failed sign-ins: 429, code `too_many_sign_ins`, with `Retry-After`.
    #[error("too many sign-ins")]
    TooManySignIns {
        /// Whole seconds until sign-in opens again, at least 1.
        retry_after_seconds: u64,
    },
    /// A new diagram's id is taken by a stored diagram, this user's or another's: 409, code
    /// `diagram_exists`.
    #[error("diagram exists")]
    DiagramExists,
    /// A save started from an older revision than the stored one, or a version is tagged from
    /// another one: 409, code `revision_conflict`, with the stored revision.
    #[error("revision conflict")]
    RevisionConflict {
        /// The revision stored now.
        stored_revision: i64,
    },
    /// The document is not one of a DBTableSketch diagram: 422, code `invalid_document`. The core's
    /// own problem is never sent, since it can quote the body.
    #[error("invalid document")]
    InvalidDocument,
    /// The document's `format_version` is newer than this server's core reads: 422, code
    /// `format_too_new`.
    #[error("format too new")]
    FormatTooNew,
    /// SQL, DBML or a patch sent to `/v1` makes no diagram, or a proposal's patch does not run on its
    /// diagram: 422, code `invalid_schema`, with the line and the column, or the operation of the patch,
    /// when they are known (AP-06.5, PR-01.2).
    #[error("invalid schema")]
    InvalidSchema {
        /// What is wrong with it. The core's own words can quote the input, so they are sent for a
        /// proposal alone, cut to a length.
        message: Cow<'static, str>,
        /// The line of the input, from 1.
        line: Option<u64>,
        /// The column, from 1.
        column: Option<u64>,
        /// The operation of a patch, from 0: `op_index`.
        operation_index: Option<u64>,
    },
    /// A proposal's patch leaves the diagram as it is: 422, code `no_changes` (PR-01.2).
    #[error("no changes")]
    NoChanges,
    /// SQL, DBML or a patch sent to `/v1` over the import's limit: 413, code `schema_too_large` (AP-10.5).
    #[error("schema too large")]
    SchemaTooLarge,
    /// The link with a schema in it would be too long to be used: 413, code `link_too_long`, which only the
    /// tool `visualize_schema` of `/mcp` answers (MC-02.3).
    #[error("link too long")]
    LinkTooLong,
    /// No place for an import got free in time: 503, code `busy` (AP-10.6).
    #[error("imports busy")]
    ImportsBusy {
        /// How long until it makes sense to ask again.
        retry_after_seconds: u64,
    },
    /// The first request with this `Idempotency-Key` still runs: 409, code `still_creating` (AP-06.6).
    #[error("still creating")]
    StillCreating {
        /// How long until it makes sense to ask again.
        retry_after_seconds: u64,
    },
    /// The first request with this `Idempotency-Key` had another body: 422, code
    /// `idempotency_key_reused` (AP-06.6).
    #[error("idempotency key reused")]
    IdempotencyKeyReused,
    /// The diagram has as many open proposals as it may have: 409, code `too_many_proposals` (PR-01.4).
    #[error("too many proposals")]
    TooManyProposals,
    /// The proposal is not open any more: 409, code `proposal_closed`, with the state, who and when
    /// (PR-04.7).
    #[error("proposal closed")]
    ProposalClosed {
        /// Applied, declined or expired.
        state: ProposalState,
        /// When somebody decided, as RFC 3339 text, `None` for an expired one.
        closed_at: Option<String>,
        /// Who decided, `None` for an expired one and when the account is deleted.
        closed_by: Option<Box<ParticipantBody>>,
    },
    /// The diagram is locked, and the request would change more than that: 409, code `diagram_locked`
    /// (DM-12.6, DM-12.7).
    #[error("diagram locked")]
    DiagramLocked,
    /// Applying the proposal would do something else than the person saw: 409, code `review_outdated`
    /// (PR-05.4).
    #[error("review outdated")]
    ReviewOutdated,
    /// The proposal's patch does not run on the diagram as it is now: 409, code `proposal_does_not_fit`,
    /// with the operation when one is at fault (PR-05.2).
    #[error("proposal does not fit")]
    ProposalDoesNotFit {
        /// Why, in the core's words, cut to a length.
        message: Cow<'static, str>,
        /// The operation of the patch, from 0: `op_index`.
        operation_index: Option<u64>,
    },
    /// Applying the proposal would leave the diagram as it is now: 409, code `no_changes` (PR-04.6).
    #[error("nothing to apply")]
    NothingToApply,
    /// A version's name or note breaks its rule: 422, code `invalid_version`, with one entry per
    /// field (VH-01.3).
    #[error("invalid version")]
    InvalidVersion(Vec<FieldError>),
    /// A discussion is started about an object the diagram does not have, or that is of another kind,
    /// or attached to one: 422, code `anchor_not_found` (DS-01.1, DS-05.3).
    #[error("anchor not found")]
    AnchorNotFound,
    /// A message mentions somebody whom its writer cannot mention there: 422, code
    /// `mention_not_allowed` (DS-09.3). It never says whom or why.
    #[error("mention not allowed")]
    MentionNotAllowed,
    /// A discussion's status is neither `open` nor `resolved`: 422, code `invalid_status` (DS-04.1).
    #[error("invalid status")]
    InvalidStatus,
    /// The id of a new discussion or message is another one's: 409, code `id_taken` (DS-01.2).
    #[error("id taken")]
    IdTaken,
    /// A diagram's visibility is neither `private` nor `public`: 422, code `invalid_visibility`
    /// (SH-01.1).
    #[error("invalid visibility")]
    InvalidVisibility,
    /// A new link or a share image for a private diagram: 409, code `diagram_private` (SH-02.4,
    /// SH-04.2).
    #[error("diagram private")]
    DiagramPrivate,
    /// A role in a team that is none of those the endpoint takes: 422, code `invalid_role` (TM-01.2,
    /// TM-02.3).
    #[error("invalid role")]
    InvalidRole {
        /// Which roles the endpoint takes.
        message: &'static str,
    },
    /// Another role for a member from the provider, or removing one: 409, code `managed_by_provider`
    /// (TM-10.4).
    #[error("managed by the provider")]
    ManagedByProvider,
    /// A change that would leave a team without an owner: 409, code `last_owner` (TM-02.4).
    #[error("last owner")]
    LastOwner,
    /// Deleting the account of the only owner of teams with other members: 409, code `last_owner`
    /// with the teams' names as `teams` (TM-01.9).
    #[error("last owner of teams")]
    LastOwnerOfTeams {
        /// The names of the teams.
        team_names: Vec<String>,
    },
    /// A level that is none of the four: 422, code `invalid_level` (TM-04.1, TM-05.4).
    #[error("invalid level")]
    InvalidLevel,
    /// A grant or a place in a user group for a person or a group that is not in the team: 422, code
    /// `not_in_team`, the same whether or not they exist (TM-04.2, TM-05.3).
    #[error("not in the team")]
    NotInTeam,
    /// Edit or admin for a guest of a diagram, by a grant or an invitation: 422, code `guest_level`
    /// (TM-06.1, TM-06.5).
    #[error("guest level")]
    GuestLevel,
    /// Another user group of the team has this name: 409, code `group_name_taken` (TM-05.2).
    #[error("group name taken")]
    GroupNameTaken,
    /// Another folder of the place has this name: 409, code `folder_name_taken` (DM-02.1).
    #[error("folder name taken")]
    FolderNameTaken,
    /// A diagram put into a folder that is not in its place: 422, code `folder_not_found`, the same
    /// whether or not the folder exists (DM-02.3).
    #[error("folder not found")]
    FolderNotFound,
    /// The group Everyone keeps its name and its members and stays: 409, code `built_in_group`
    /// (TM-05.1).
    #[error("built-in group")]
    BuiltInGroup,
    /// No invitation that works has this token: 404, code `invitation_not_found`, the same whatever
    /// became of it (TM-01.6).
    #[error("invitation not found")]
    InvitationNotFound,
    /// An invitation for another email than the signed-in user's: 403, code
    /// `invitation_email_mismatch` (TM-01.4).
    #[error("invitation email mismatch")]
    InvitationEmailMismatch,
    /// The body is larger than the endpoint takes: 413, code `body_too_large`.
    #[error("body too large")]
    BodyTooLarge,
    /// A diagram document, or a body sent to `/v1`, larger than `DBTABLESKETCH_MAX_DIAGRAM_BYTES`: 413,
    /// code `diagram_too_large` (SV-05.8, AP-10.5).
    #[error("diagram too large")]
    DiagramTooLarge,
    /// A live connection asked for by a request that is no WebSocket handshake: 426, code
    /// `upgrade_required`.
    #[error("upgrade required")]
    UpgradeRequired,

    /// One more live connection of somebody who has as many as one may have: 429, code
    /// `too_many_connections`.
    #[error("too many connections")]
    TooManyConnections,

    /// A body whose content type is not the one the endpoint takes: 415, code
    /// `unsupported_media_type`.
    #[error("unsupported media type")]
    UnsupportedMediaType {
        /// What the endpoint takes, for the person reading the answer.
        message: &'static str,
    },
    /// A thumbnail upload for an older revision than the stored thumbnail's: 409, code
    /// `thumbnail_outdated`, with the stored thumbnail's revision.
    #[error("thumbnail outdated")]
    ThumbnailOutdated {
        /// The revision the stored thumbnail was made from.
        stored_revision: i64,
    },
    /// A share image upload for an older revision than the stored share image's: 409, code
    /// `share_image_outdated`, with the stored share image's revision (SH-04.2).
    #[error("share image outdated")]
    ShareImageOutdated {
        /// The revision the stored share image was drawn from.
        stored_revision: i64,
    },
    /// A snapshot while the instance admin has the playground closed: 403, code
    /// `playground_closed` (PG-01.5).
    #[error("playground closed")]
    PlaygroundClosed,
    /// A snapshot of a diagram with more tables than the instance setting `playground_table_cap`:
    /// 422, code `table_cap` (PG-02.3).
    #[error("table cap")]
    TableCap,
    /// Too many snapshots from one client address: 429, code `too_many_snapshots`, with
    /// `Retry-After` (PG-07.3).
    #[error("too many snapshots")]
    TooManySnapshots {
        /// Whole seconds until this address may make another, at least 1.
        retry_after_seconds: u64,
    },
    /// The snapshot is past its date and its document is deleted: 410, code `snapshot_expired`
    /// (PG-05.3).
    #[error("snapshot expired")]
    SnapshotExpired,
    /// The email settings change fields that the environment sets: 409, code `set_by_environment`,
    /// with one entry per field (SV-11.3).
    #[error("set by the environment")]
    SetByEnvironment {
        /// The fields.
        field_names: Vec<&'static str>,
    },
    /// The email settings need the mail server's password: 422, code `password_required`, with the
    /// field `password` (SV-11.2).
    #[error("email password required")]
    EmailPasswordRequired,
    /// The assistant's settings need the provider's key: 422, code `key_required`, with the field `key`
    /// (AI-01.2).
    #[error("assistant key required")]
    AssistantKeyRequired,
    /// The admin lets nobody use an AI key of their own: 409, code `own_keys_off` (AI-13.5).
    #[error("own AI keys are off")]
    OwnKeysOff,
    /// The email settings would send a username without protection: 422, code `insecure_sign_in`,
    /// with the field `security` (SV-11.5).
    #[error("insecure sign-in")]
    InsecureSignIn,
    /// The single sign-on settings need the client secret: 422, code `client_secret_required`, with the
    /// field `client_secret` (TM-08.1).
    #[error("client secret required")]
    ClientSecretRequired,
    /// The provider's discovery document cannot be read or used: 422, code `issuer_unreachable`, with
    /// the field `issuer` (TM-08.1).
    #[error("issuer unreachable")]
    IssuerUnreachable,
    /// The provider's discovery document names another issuer: 422, code `issuer_mismatch`, with the
    /// field `issuer` (TM-08.1).
    #[error("issuer mismatch")]
    IssuerMismatch,
    /// Email is turned on, or a provider set, without a public URL: 422, code `public_url_required`
    /// (SV-11.1, TM-08.1).
    #[error("public URL required")]
    PublicUrlRequired,
    /// A request for a mail, such as a reset link, while the server sends no email: 409, code `email_not_configured`
    /// (AC-05.1).
    #[error("email not configured")]
    EmailNotConfigured,
    /// Too many requests for a reset link from one client address: 429, code
    /// `too_many_password_resets`, with `Retry-After` (AC-05.6).
    #[error("too many password resets")]
    TooManyPasswordResets {
        /// Whole seconds until this address may ask again, at least 1.
        retry_after_seconds: u64,
    },
    /// No reset link that works has this token: 404, code `reset_link_not_found`, the same whatever
    /// became of it (AC-05.4).
    #[error("reset link not found")]
    ResetLinkNotFound,
    /// A request for a confirmation of an address that is confirmed: 409, code
    /// `email_already_confirmed` (AC-06.1).
    #[error("email already confirmed")]
    EmailAlreadyConfirmed,
    /// Too many confirmation mails for one account: 429, code `too_many_email_confirmations`, with
    /// `Retry-After` (AC-06.1).
    #[error("too many email confirmations")]
    TooManyEmailConfirmations {
        /// Whole seconds until this account may ask again, at least 1.
        retry_after_seconds: u64,
    },
    /// Too many changes of one account's photo: 429, code `too_many_avatar_changes`, with `Retry-After`
    /// (AC-07.4).
    #[error("too many avatar changes")]
    TooManyAvatarChanges {
        /// Whole seconds until this account may change it again, at least 1.
        retry_after_seconds: u64,
    },
    /// No confirmation that works for this account has this token: 404, code
    /// `confirmation_not_found`, the same whatever became of it and whoever it is for (AC-06.1).
    #[error("confirmation not found")]
    ConfirmationNotFound,
    /// The token of a link to turn a kind of notification off that this server did not sign, or whose
    /// account is gone: 404, code `unsubscribe_link_not_found` (AC-06.6).
    #[error("unsubscribe link not found")]
    UnsubscribeLinkNotFound,
    /// A test mail while email is turned off: 409, code `email_off` (SV-11.4).
    #[error("email off")]
    EmailOff,
    /// The test mail was not sent: 502, code `email_failed`, with the step and the mail server's
    /// reply (SV-11.4).
    #[error("email failed")]
    EmailFailed {
        /// The step that failed.
        step: &'static str,
        /// What went wrong, for the admin.
        message: &'static str,
        /// The mail server's reply, which never holds the password.
        reply: Option<String>,
    },
    /// The assistant's provider gave no answer: 502 with the failure's code and sentence, and nothing
    /// that the provider said (AI-11.3).
    #[error("the assistant failed: {}", .0.code())]
    Assistant(AssistantFailure),
    /// The question names another host than the provider's or another owner of its key: 409, code
    /// `provider_changed` (AI-01.6, AI-13.4).
    #[error("the assistant's provider changed")]
    ProviderChanged,
    /// The person's last question is still being answered: 409, code `assistant_answering` (AI-11.7).
    #[error("the assistant is answering this person")]
    AssistantAnswering,
    /// The person has sent as many messages today as the admin allows: 429, code
    /// `assistant_limit_reached`, with `Retry-After` (AI-11.6).
    #[error("no messages to the assistant left today")]
    AssistantLimitReached {
        /// Whole seconds until the next day begins in UTC, at least 1.
        retry_after_seconds: u64,
    },
    /// As many questions are being answered as the server takes: 503, code `busy`, with `Retry-After`
    /// (AI-11.7).
    #[error("too many answers of the assistant are open")]
    AnswersBusy {
        /// Whole seconds until it is worth asking again.
        retry_after_seconds: u64,
    },
    /// The admin's test request failed: 502, code `assistant_failed`, with the step and the provider's
    /// status and error code, and nothing else that the provider said (AI-11.1).
    #[error("the assistant's test request failed at {step}")]
    AssistantTestFailed {
        /// The step that failed.
        step: &'static str,
        /// What went wrong, for the admin.
        message: &'static str,
        /// The provider's HTTP status, when it gave one.
        status: Option<u16>,
        /// The provider's error code, when it gave one.
        provider_code: Option<String>,
    },
    /// An unexpected failure: 500, code `internal`. The cause is logged and never sent.
    #[error("internal error: {0}")]
    Internal(Box<dyn std::error::Error + Send + Sync>),
}

impl AppError {
    /// An unexpected failure with its cause, which only the log will hold.
    pub fn internal(cause: impl Into<Box<dyn std::error::Error + Send + Sync>>) -> Self {
        Self::Internal(cause.into())
    }

    /// The answer while the first request with the same `Idempotency-Key` still runs (AP-06.6).
    pub fn still_creating() -> Self {
        Self::StillCreating {
            retry_after_seconds: STILL_CREATING_RETRY_SECONDS,
        }
    }

    /// The stable code the API answers with.
    pub fn code(&self) -> &'static str {
        match self {
            Self::NotFound { .. } => "not_found",
            Self::InvalidJson => "invalid_json",
            Self::InvalidFields(_) => "invalid_fields",
            Self::InvalidCredentials => "invalid_credentials",
            Self::AccountSuspended => "account_suspended",
            Self::SignInFailed => "sign_in_failed",
            Self::NoAccount { .. } => "no_account",
            Self::IdentityInUse => "identity_in_use",
            Self::AlreadyConnected => "already_connected",
            Self::LastSignInMethod => "last_sign_in_method",
            Self::SignInAgain | Self::RestingApiToken => "sign_in_again",
            Self::Unauthenticated | Self::MissingApiToken => "unauthenticated",
            Self::InvalidApiToken => "invalid_token",
            Self::InsufficientScope { .. } => "insufficient_scope",
            Self::ApiClosed => "api_closed",
            Self::RateLimited { .. } => "rate_limited",
            Self::MethodNotAllowed => "method_not_allowed",
            Self::Forbidden { .. } => "forbidden",
            Self::CrossOrigin => "cross_origin",
            Self::SignUpClosed => "sign_up_closed",
            Self::EmailTaken => "email_taken",
            Self::WrongPassword => WRONG_PASSWORD_CODE,
            Self::ConfirmationMismatch { .. } => "confirmation_mismatch",
            Self::LastAdmin => "last_admin",
            Self::OwnAccount => "own_account",
            Self::SetupTokenInvalid => "setup_token_invalid",
            Self::SetupRequired => "setup_required",
            Self::AlreadySetUp => "already_set_up",
            Self::TooManySignIns { .. } => "too_many_sign_ins",
            Self::DiagramExists => "diagram_exists",
            Self::RevisionConflict { .. } => "revision_conflict",
            Self::InvalidDocument => "invalid_document",
            Self::FormatTooNew => "format_too_new",
            Self::InvalidSchema { .. } => "invalid_schema",
            Self::NoChanges | Self::NothingToApply => "no_changes",
            Self::SchemaTooLarge => "schema_too_large",
            Self::LinkTooLong => "link_too_long",
            Self::ImportsBusy { .. } => "busy",
            Self::StillCreating { .. } => "still_creating",
            Self::IdempotencyKeyReused => "idempotency_key_reused",
            Self::TooManyProposals => "too_many_proposals",
            Self::ProposalClosed { .. } => "proposal_closed",
            Self::DiagramLocked => DIAGRAM_LOCKED_CODE,
            Self::ReviewOutdated => "review_outdated",
            Self::ProposalDoesNotFit { .. } => "proposal_does_not_fit",
            Self::InvalidVersion(_) => "invalid_version",
            Self::AnchorNotFound => "anchor_not_found",
            Self::MentionNotAllowed => "mention_not_allowed",
            Self::InvalidStatus => "invalid_status",
            Self::IdTaken => "id_taken",
            Self::InvalidVisibility => "invalid_visibility",
            Self::DiagramPrivate => "diagram_private",
            Self::InvalidRole { .. } => "invalid_role",
            Self::ManagedByProvider => "managed_by_provider",
            Self::LastOwner | Self::LastOwnerOfTeams { .. } => "last_owner",
            Self::InvalidLevel => "invalid_level",
            Self::NotInTeam => "not_in_team",
            Self::GuestLevel => "guest_level",
            Self::GroupNameTaken => "group_name_taken",
            Self::FolderNameTaken => "folder_name_taken",
            Self::FolderNotFound => "folder_not_found",
            Self::BuiltInGroup => "built_in_group",
            Self::InvitationNotFound => "invitation_not_found",
            Self::InvitationEmailMismatch => "invitation_email_mismatch",
            Self::BodyTooLarge => "body_too_large",
            Self::DiagramTooLarge => "diagram_too_large",
            Self::UpgradeRequired => "upgrade_required",
            Self::TooManyConnections => "too_many_connections",
            Self::UnsupportedMediaType { .. } => "unsupported_media_type",
            Self::ThumbnailOutdated { .. } => "thumbnail_outdated",
            Self::ShareImageOutdated { .. } => "share_image_outdated",
            Self::PlaygroundClosed => "playground_closed",
            Self::TableCap => "table_cap",
            Self::TooManySnapshots { .. } => "too_many_snapshots",
            Self::SnapshotExpired => "snapshot_expired",
            Self::SetByEnvironment { .. } => SET_BY_ENVIRONMENT_CODE,
            Self::EmailPasswordRequired => EMAIL_PASSWORD_REQUIRED_CODE,
            Self::AssistantKeyRequired => ASSISTANT_KEY_REQUIRED_CODE,
            Self::OwnKeysOff => "own_keys_off",
            Self::InsecureSignIn => INSECURE_SIGN_IN_CODE,
            Self::ClientSecretRequired => CLIENT_SECRET_REQUIRED_CODE,
            Self::IssuerUnreachable => ISSUER_UNREACHABLE_CODE,
            Self::IssuerMismatch => ISSUER_MISMATCH_CODE,
            Self::PublicUrlRequired => "public_url_required",
            Self::EmailNotConfigured => "email_not_configured",
            Self::TooManyPasswordResets { .. } => "too_many_password_resets",
            Self::ResetLinkNotFound => "reset_link_not_found",
            Self::EmailAlreadyConfirmed => "email_already_confirmed",
            Self::TooManyEmailConfirmations { .. } => "too_many_email_confirmations",
            Self::TooManyAvatarChanges { .. } => "too_many_avatar_changes",
            Self::ConfirmationNotFound => "confirmation_not_found",
            Self::UnsubscribeLinkNotFound => "unsubscribe_link_not_found",
            Self::EmailOff => "email_off",
            Self::EmailFailed { .. } => "email_failed",
            Self::Assistant(failure) => failure.code(),
            Self::ProviderChanged => "provider_changed",
            Self::AssistantAnswering => "assistant_answering",
            Self::AssistantLimitReached { .. } => "assistant_limit_reached",
            Self::AnswersBusy { .. } => "busy",
            Self::AssistantTestFailed { .. } => "assistant_failed",
            Self::Internal(_) => "internal",
        }
    }

    /// The HTTP status the API answers with.
    pub fn status(&self) -> StatusCode {
        match self {
            Self::NotFound { .. }
            | Self::InvitationNotFound
            | Self::ResetLinkNotFound
            | Self::ConfirmationNotFound
            | Self::UnsubscribeLinkNotFound => StatusCode::NOT_FOUND,
            Self::InvalidJson => StatusCode::BAD_REQUEST,
            Self::InvalidFields(_)
            | Self::WrongPassword
            | Self::ConfirmationMismatch { .. }
            | Self::InvalidDocument
            | Self::FormatTooNew
            | Self::InvalidSchema { .. }
            | Self::NoChanges
            | Self::IdempotencyKeyReused
            | Self::InvalidVersion(_)
            | Self::AnchorNotFound
            | Self::MentionNotAllowed
            | Self::InvalidStatus
            | Self::InvalidVisibility
            | Self::InvalidRole { .. }
            | Self::InvalidLevel
            | Self::NotInTeam
            | Self::FolderNotFound
            | Self::GuestLevel
            | Self::EmailPasswordRequired
            | Self::AssistantKeyRequired
            | Self::InsecureSignIn
            | Self::ClientSecretRequired
            | Self::IssuerUnreachable
            | Self::IssuerMismatch
            | Self::PublicUrlRequired
            | Self::TableCap => StatusCode::UNPROCESSABLE_ENTITY,
            Self::InvalidCredentials
            | Self::SignInFailed
            | Self::Unauthenticated
            | Self::MissingApiToken
            | Self::InvalidApiToken => StatusCode::UNAUTHORIZED,
            Self::MethodNotAllowed => StatusCode::METHOD_NOT_ALLOWED,
            Self::Forbidden { .. }
            | Self::InsufficientScope { .. }
            | Self::ApiClosed
            | Self::AccountSuspended
            | Self::NoAccount { .. }
            | Self::SignInAgain
            | Self::RestingApiToken
            | Self::CrossOrigin
            | Self::SignUpClosed
            | Self::InvitationEmailMismatch
            | Self::SetupTokenInvalid
            | Self::PlaygroundClosed => StatusCode::FORBIDDEN,
            Self::SetupRequired
            | Self::IdentityInUse
            | Self::AlreadyConnected
            | Self::LastSignInMethod
            | Self::ManagedByProvider
            | Self::EmailTaken
            | Self::AlreadySetUp
            | Self::LastAdmin
            | Self::OwnAccount
            | Self::LastOwner
            | Self::LastOwnerOfTeams { .. }
            | Self::GroupNameTaken
            | Self::FolderNameTaken
            | Self::BuiltInGroup
            | Self::DiagramExists
            | Self::StillCreating { .. }
            | Self::IdTaken
            | Self::TooManyProposals
            | Self::ProposalClosed { .. }
            | Self::DiagramLocked
            | Self::ReviewOutdated
            | Self::ProposalDoesNotFit { .. }
            | Self::NothingToApply
            | Self::DiagramPrivate
            | Self::RevisionConflict { .. }
            | Self::SetByEnvironment { .. }
            | Self::OwnKeysOff
            | Self::EmailNotConfigured
            | Self::EmailAlreadyConfirmed
            | Self::EmailOff
            | Self::ProviderChanged
            | Self::AssistantAnswering
            | Self::ThumbnailOutdated { .. }
            | Self::ShareImageOutdated { .. } => StatusCode::CONFLICT,
            Self::BodyTooLarge
            | Self::DiagramTooLarge
            | Self::SchemaTooLarge
            | Self::LinkTooLong => StatusCode::PAYLOAD_TOO_LARGE,
            Self::UpgradeRequired => StatusCode::UPGRADE_REQUIRED,
            Self::UnsupportedMediaType { .. } => StatusCode::UNSUPPORTED_MEDIA_TYPE,
            Self::TooManyConnections
            | Self::RateLimited { .. }
            | Self::TooManySignIns { .. }
            | Self::TooManySnapshots { .. }
            | Self::TooManyPasswordResets { .. }
            | Self::TooManyEmailConfirmations { .. }
            | Self::TooManyAvatarChanges { .. }
            | Self::AssistantLimitReached { .. } => StatusCode::TOO_MANY_REQUESTS,
            Self::ImportsBusy { .. } | Self::AnswersBusy { .. } => StatusCode::SERVICE_UNAVAILABLE,
            Self::SnapshotExpired => StatusCode::GONE,
            Self::EmailFailed { .. } | Self::Assistant(_) | Self::AssistantTestFailed { .. } => {
                StatusCode::BAD_GATEWAY
            }
            Self::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    /// What `WWW-Authenticate` says about the API token of a request (RFC 6750): no error code when it
    /// had none.
    fn token_challenge(&self) -> Option<HeaderValue> {
        let challenge = match self {
            Self::MissingApiToken => "Bearer",
            Self::InvalidApiToken => r#"Bearer error="invalid_token""#,
            Self::InsufficientScope { needed_scope } => match needed_scope {
                ApiTokenScope::Read => r#"Bearer error="insufficient_scope", scope="read""#,
                ApiTokenScope::ReadWrite => {
                    r#"Bearer error="insufficient_scope", scope="read_write""#
                }
            },
            _ => return None,
        };
        Some(HeaderValue::from_static(challenge))
    }

    /// The fields the answer lists, empty for an error that is about no field.
    fn field_errors(&self) -> Cow<'_, [FieldError]> {
        let same_error = |field: &'static str, code, message| FieldError {
            field: Cow::Borrowed(field),
            code,
            message,
        };
        match self {
            Self::InvalidFields(field_errors) | Self::InvalidVersion(field_errors) => {
                Cow::Borrowed(field_errors)
            }
            Self::WrongPassword => Cow::Owned(vec![same_error(
                "current_password",
                WRONG_PASSWORD_CODE,
                WRONG_PASSWORD_MESSAGE,
            )]),
            Self::SetByEnvironment { field_names } => field_names
                .iter()
                .map(|field| same_error(field, SET_BY_ENVIRONMENT_CODE, SET_BY_ENVIRONMENT_MESSAGE))
                .collect(),
            Self::EmailPasswordRequired => Cow::Owned(vec![same_error(
                "password",
                EMAIL_PASSWORD_REQUIRED_CODE,
                EMAIL_PASSWORD_REQUIRED_MESSAGE,
            )]),
            Self::AssistantKeyRequired => Cow::Owned(vec![same_error(
                "key",
                ASSISTANT_KEY_REQUIRED_CODE,
                ASSISTANT_KEY_REQUIRED_MESSAGE,
            )]),
            Self::ClientSecretRequired => Cow::Owned(vec![same_error(
                "client_secret",
                CLIENT_SECRET_REQUIRED_CODE,
                CLIENT_SECRET_REQUIRED_MESSAGE,
            )]),
            Self::IssuerUnreachable => Cow::Owned(vec![same_error(
                "issuer",
                ISSUER_UNREACHABLE_CODE,
                ISSUER_UNREACHABLE_MESSAGE,
            )]),
            Self::IssuerMismatch => Cow::Owned(vec![same_error(
                "issuer",
                ISSUER_MISMATCH_CODE,
                ISSUER_MISMATCH_MESSAGE,
            )]),
            Self::InsecureSignIn => Cow::Owned(vec![same_error(
                "security",
                INSECURE_SIGN_IN_CODE,
                INSECURE_SIGN_IN_MESSAGE,
            )]),
            _ => Cow::Borrowed(&[]),
        }
    }

    /// The message the API answers with: never the cause of an unexpected failure.
    pub(crate) fn public_message(&self) -> &str {
        match self {
            Self::NotFound { message } => message,
            Self::InvalidJson => "The request body must be a JSON object.",
            Self::InvalidFields(_) => "Some fields need changes.",
            Self::InvalidCredentials => "Email or password is incorrect.",
            Self::AccountSuspended => "This account is suspended. Ask the admin of this instance.",
            Self::SignInFailed => "Signing in did not work. Try again.",
            Self::NoAccount { message } => message,
            Self::IdentityInUse => "This sign-in is connected to another account here.",
            Self::AlreadyConnected => "Your account is connected already. Disconnect it first.",
            Self::LastSignInMethod => {
                "This is the only way you can sign in, so it stays connected."
            }
            Self::SignInAgain => "Sign in at the provider again to do this.",
            Self::Unauthenticated => "Sign in to continue.",
            Self::MissingApiToken => {
                "Send an API token in the Authorization header: Bearer, a space and the token."
            }
            Self::InvalidApiToken => "This API token does not work. It may have expired.",
            Self::RestingApiToken => {
                "Sign in to this server in a browser, then this API token works again."
            }
            Self::InsufficientScope { .. } => "The scope of this API token does not allow this.",
            Self::ApiClosed => "The admin of this instance has turned the API off.",
            Self::RateLimited { .. } => "Too many requests in this minute. Try again later.",
            Self::MethodNotAllowed => "This address does not take this method.",
            Self::Forbidden { message } => message,
            Self::CrossOrigin => "This request came from another site.",
            Self::SignUpClosed => {
                "Sign-up is closed on this instance. Ask its admin for an account."
            }
            Self::EmailTaken => "An account with this email already exists.",
            Self::WrongPassword => WRONG_PASSWORD_MESSAGE,
            Self::ConfirmationMismatch { message } => message,
            Self::LastAdmin => {
                "This is the last instance admin. Make somebody else an admin first."
            }
            Self::OwnAccount => "Delete your own account on your account page.",
            Self::SetupTokenInvalid => "The setup token is missing or wrong.",
            Self::SetupRequired => "Set up this server first.",
            Self::AlreadySetUp => "This server is already set up.",
            Self::TooManySignIns { .. } => "Too many failed sign-ins. Try again later.",
            Self::DiagramExists => "A diagram with this id already exists.",
            Self::RevisionConflict { .. } => "This diagram was changed since you opened it.",
            Self::InvalidDocument => "The document is not one of a DBTableSketch diagram.",
            Self::FormatTooNew => "This diagram was saved by a newer version of DBTableSketch.",
            Self::InvalidSchema { message, .. } | Self::ProposalDoesNotFit { message, .. } => {
                message
            }
            Self::NoChanges => "This patch changes nothing in the diagram.",
            Self::SchemaTooLarge => "This input is larger than an import takes.",
            Self::LinkTooLong => "This schema is too long for a link.",
            Self::ImportsBusy { .. } => "Too many imports are running. Try again later.",
            Self::StillCreating { .. } => {
                "The first request with this Idempotency-Key is still running. Try again later."
            }
            Self::IdempotencyKeyReused => {
                "This Idempotency-Key was sent with another request before. Use a new key for a new one."
            }
            Self::TooManyProposals => {
                "This diagram has 100 open proposals, and no room for another until one of them is closed."
            }
            Self::ProposalClosed { .. } => "This proposal is not open any more.",
            Self::DiagramLocked => "This diagram is locked.",
            Self::ReviewOutdated => {
                "The diagram was changed since you looked, and this proposal would change something else now. Look at it again."
            }
            Self::NothingToApply => "This proposal has nothing left to change in the diagram.",
            Self::InvalidVersion(_) => "The version's name or note needs changes.",
            Self::AnchorNotFound => "The diagram has no such object any more.",
            Self::MentionNotAllowed => "Somebody in this message cannot be mentioned here.",
            Self::InvalidStatus => "A discussion is either open or resolved.",
            Self::IdTaken => "This id is already in use.",
            Self::InvalidVisibility => "A diagram is either private or public.",
            Self::DiagramPrivate => "Make the diagram public to share it.",
            Self::InvalidRole { message } => message,
            Self::ManagedByProvider => {
                "This membership follows the sign-in provider, which decides about it at every sign-in."
            }
            Self::LastOwner => "A team needs an owner. Make somebody else an owner first.",
            Self::LastOwnerOfTeams { .. } => {
                "A team with other members would have no owner. Make somebody else an owner first."
            }
            Self::InvalidLevel => "A level is view, comment, edit or admin.",
            Self::NotInTeam => "Only the team's own members and groups can be chosen.",
            Self::GuestLevel => "Guests can view or comment. To edit together, use a team.",
            Self::GroupNameTaken => "The team has a group with this name already.",
            Self::FolderNameTaken => "There is a folder with this name already.",
            Self::FolderNotFound => "The diagram's place has no such folder.",
            Self::BuiltInGroup => {
                "Everyone always holds the whole team: only its default level can be changed."
            }
            Self::InvitationNotFound => {
                "This invitation does not work any more. Ask for a new one."
            }
            Self::InvitationEmailMismatch => "This invitation is for another email address.",
            Self::BodyTooLarge => "The request body is too large.",
            Self::TooManyConnections => {
                "This diagram is open in too many places. Close some of them."
            }
            Self::DiagramTooLarge => "This diagram is larger than this server takes.",
            Self::UpgradeRequired => "This address answers only a WebSocket.",
            Self::UnsupportedMediaType { message } => message,
            Self::ThumbnailOutdated { .. } => "A thumbnail of a newer revision is already stored.",
            Self::ShareImageOutdated { .. } => {
                "A share image of a newer revision is already stored."
            }
            Self::PlaygroundClosed => "Drawing without an account is closed on this instance.",
            Self::TableCap => "This diagram has more tables than this server's playground takes.",
            Self::TooManySnapshots { .. } => "Too many snapshot links. Try again later.",
            Self::SnapshotExpired => "This snapshot link has expired.",
            Self::SetByEnvironment { .. } => SET_BY_ENVIRONMENT_MESSAGE,
            Self::EmailPasswordRequired => EMAIL_PASSWORD_REQUIRED_MESSAGE,
            Self::AssistantKeyRequired => ASSISTANT_KEY_REQUIRED_MESSAGE,
            Self::OwnKeysOff => {
                "The admin of this server has turned people's own AI keys off. You can still delete \
                 yours."
            }
            Self::InsecureSignIn => INSECURE_SIGN_IN_MESSAGE,
            Self::ClientSecretRequired => CLIENT_SECRET_REQUIRED_MESSAGE,
            Self::IssuerUnreachable => ISSUER_UNREACHABLE_MESSAGE,
            Self::IssuerMismatch => ISSUER_MISMATCH_MESSAGE,
            Self::PublicUrlRequired => {
                "Set DBTABLESKETCH_PUBLIC_URL first: links in mails and the way back from a sign-in \
                 provider start with it."
            }
            Self::EmailNotConfigured => "This instance does not send email.",
            Self::TooManyPasswordResets { .. } => "Too many password resets. Try again later.",
            Self::ResetLinkNotFound | Self::ConfirmationNotFound => {
                "This link does not work any more. Ask for a new one."
            }
            Self::UnsubscribeLinkNotFound => {
                "This link does not work. Sign in and choose your emails in the settings."
            }
            Self::EmailAlreadyConfirmed => "This email address is confirmed already.",
            Self::TooManyEmailConfirmations { .. } => {
                "Too many confirmation emails. Try again later."
            }
            Self::TooManyAvatarChanges { .. } => {
                "You changed your photo too often. Try again later."
            }
            Self::EmailOff => "Turn email on first.",
            Self::EmailFailed { message, .. } => message,
            Self::Assistant(failure) => failure.message(),
            Self::ProviderChanged => {
                "Where the assistant's messages go, or whose key pays for them, has changed. Read the \
                 notice again before you ask."
            }
            Self::AssistantAnswering => "The assistant is still answering your last message.",
            Self::AssistantLimitReached { .. } => {
                "You have no messages to the assistant left today. You can ask again after midnight \
                 UTC."
            }
            Self::AnswersBusy { .. } => {
                "The assistant is answering as many people as this server takes. Try again later."
            }
            Self::AssistantTestFailed { message, .. } => message,
            Self::Internal(_) => INTERNAL_ERROR_MESSAGE,
        }
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        if let Self::Internal(cause) = &self {
            tracing::error!(cause = %cause, "unexpected failure");
        }
        let mut error = Map::new();
        error.insert("code".to_owned(), json!(self.code()));
        error.insert("message".to_owned(), json!(self.public_message()));
        let field_errors = self.field_errors();
        if !field_errors.is_empty() {
            let fields: Map<String, Value> = field_errors
                .iter()
                .map(|field_error| {
                    (
                        field_error.field.to_string(),
                        json!({ "code": field_error.code, "message": field_error.message }),
                    )
                })
                .collect();
            error.insert("fields".to_owned(), Value::Object(fields));
        }
        if let Self::RevisionConflict { stored_revision }
        | Self::ThumbnailOutdated { stored_revision }
        | Self::ShareImageOutdated { stored_revision } = &self
        {
            error.insert("revision".to_owned(), json!(stored_revision));
        }
        if let Self::InvalidSchema {
            line,
            column,
            operation_index,
            ..
        } = &self
        {
            let places = [
                ("line", line),
                ("column", column),
                ("op_index", operation_index),
            ];
            for (name, place) in places {
                if let Some(place) = place {
                    error.insert(name.to_owned(), json!(place));
                }
            }
        }
        if let Self::ProposalDoesNotFit {
            operation_index: Some(operation_index),
            ..
        } = &self
        {
            error.insert("op_index".to_owned(), json!(operation_index));
        }
        if let Self::ProposalClosed {
            state,
            closed_at,
            closed_by,
        } = &self
        {
            error.insert("state".to_owned(), json!(state));
            error.insert("closed_at".to_owned(), json!(closed_at));
            error.insert("closed_by".to_owned(), json!(closed_by));
        }
        if let Self::LastOwnerOfTeams { team_names } = &self {
            error.insert("teams".to_owned(), json!(team_names));
        }
        if let Self::EmailFailed { step, reply, .. } = &self {
            error.insert("step".to_owned(), json!(step));
            error.insert("reply".to_owned(), json!(reply));
        }
        if let Self::AssistantTestFailed {
            step,
            status,
            provider_code,
            ..
        } = &self
        {
            error.insert("step".to_owned(), json!(step));
            error.insert("status".to_owned(), json!(status));
            error.insert("provider_code".to_owned(), json!(provider_code));
        }
        let mut response = (self.status(), Json(json!({ "error": error }))).into_response();
        if let Some(challenge) = self.token_challenge() {
            response.headers_mut().insert(WWW_AUTHENTICATE, challenge);
        }
        if matches!(self, Self::UpgradeRequired) {
            let headers = response.headers_mut();
            headers.insert(CONNECTION, HeaderValue::from_static("upgrade"));
            headers.insert(UPGRADE, HeaderValue::from_static("websocket"));
        }
        if let Self::RateLimited { count, .. } = &self {
            count.add_headers(response.headers_mut());
        }
        if let Self::RateLimited {
            retry_after_seconds,
            ..
        }
        | Self::ImportsBusy {
            retry_after_seconds,
        }
        | Self::AssistantLimitReached {
            retry_after_seconds,
        }
        | Self::AnswersBusy {
            retry_after_seconds,
        }
        | Self::StillCreating {
            retry_after_seconds,
        }
        | Self::TooManySignIns {
            retry_after_seconds,
        }
        | Self::TooManySnapshots {
            retry_after_seconds,
        }
        | Self::TooManyPasswordResets {
            retry_after_seconds,
        }
        | Self::TooManyEmailConfirmations {
            retry_after_seconds,
        }
        | Self::TooManyAvatarChanges {
            retry_after_seconds,
        } = self
        {
            response
                .headers_mut()
                .insert(RETRY_AFTER, retry_after_seconds.into());
        }
        response
    }
}
