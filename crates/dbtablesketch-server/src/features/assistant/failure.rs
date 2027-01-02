//! The failures of a question (AI-11.3): whatever goes wrong at the provider has one code and one
//! sentence, which says what to do and who can. Nothing here holds a text of the provider.
//!
//! The providers' codes were read on 2026-12-30:
//! - <https://developers.openai.com/api/docs/guides/error-codes> and
//!   <https://developers.openai.com/api/docs/guides/rate-limits>, Handle a 429 after SDK retries
//! - <https://platform.claude.com/docs/en/api/errors> and `ErrorDetails` in
//!   <https://platform.claude.com/docs/en/api/$shared>

use time::OffsetDateTime;

use super::own_keys::key_choice::KeyOwner;
use super::provider::{FailureKind, ProviderFailure};

/// Codes that say there is no credit, or that a limit on spending or on a month's use is reached, which
/// waiting a minute does not solve. The first ones are of Chat Completions, the last three of the
/// Messages API.
const BILLING_CODES: [&str; 10] = [
    "insufficient_quota",
    "credit_balance_exhausted",
    "billing_not_active",
    "organization_spend_limit_exceeded",
    "organization_usage_limit_exceeded",
    "project_spend_limit_exceeded",
    "api_key_spend_limit_exceeded",
    "billing_error",
    "enforced_spend_limit_reached",
    "contract_spend_limit_reached",
];

/// The Messages API gives it with 504 and with other statuses.
const TIMEOUT_CODE: &str = "timeout_error";

/// What went wrong with a question, as the person and the admin are told.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AssistantFailure {
    /// The provider does not take the key.
    KeyRefused,
    /// The provider wants money, or a limit on spending is reached.
    OutOfCredit,
    /// The provider has too much to do or an error of its own. The only failure tried again by itself
    /// (AI-11.4).
    Busy,
    /// The provider has no such model, or nothing at this address.
    ModelMissing,
    /// The provider does not take the request, for example because it is too long.
    RequestRefused,
    /// The model or the provider refused to answer.
    Declined,
    /// The answer took too long.
    Timeout,
    /// There is no connection, it broke, or what answers is no provider of this kind.
    Unreachable,
}

impl AssistantFailure {
    /// Every failure.
    pub const ALL: [Self; 8] = [
        Self::KeyRefused,
        Self::OutOfCredit,
        Self::Busy,
        Self::ModelMissing,
        Self::RequestRefused,
        Self::Declined,
        Self::Timeout,
        Self::Unreachable,
    ];

    /// What a failed request is.
    pub fn of(failure: &ProviderFailure) -> Self {
        match failure.kind {
            FailureKind::NotConnected
            | FailureKind::TlsRefused
            | FailureKind::Redirected
            | FailureKind::BrokenOff
            | FailureKind::NotUnderstood => Self::Unreachable,
            FailureKind::TimedOut => Self::Timeout,
            FailureKind::Refused => Self::of_refusal(failure.status, failure.code.as_deref()),
        }
    }

    /// What an error of the provider is. A code that says more than its status goes first; an error
    /// inside a stream often has no status, so there the code is all there is.
    fn of_refusal(status: Option<u16>, code: Option<&str>) -> Self {
        let code = code.unwrap_or_default();
        if BILLING_CODES.contains(&code) {
            return Self::OutOfCredit;
        }
        if code == TIMEOUT_CODE {
            return Self::Timeout;
        }
        match status {
            Some(401 | 403) => Self::KeyRefused,
            Some(402) => Self::OutOfCredit,
            Some(404) => Self::ModelMissing,
            Some(408 | 504) => Self::Timeout,
            Some(429) => Self::Busy,
            Some(status) if status < 500 => Self::RequestRefused,
            Some(_) => Self::Busy,
            None => Self::of_code(code),
        }
    }

    /// What an error without a status is.
    fn of_code(code: &str) -> Self {
        match code {
            "authentication_error" | "permission_error" | "invalid_api_key" => Self::KeyRefused,
            "not_found_error" | "model_not_found" => Self::ModelMissing,
            "invalid_request_error" | "request_too_large" | "context_length_exceeded" => {
                Self::RequestRefused
            }
            // `overloaded_error`, `rate_limit_error`, `api_error` and what nobody knows: the request was
            // good enough for an answer to begin.
            _ => Self::Busy,
        }
    }

    /// The stable code the API answers with and the database keeps.
    pub fn code(self) -> &'static str {
        match self {
            Self::KeyRefused => "assistant_key_refused",
            Self::OutOfCredit => "assistant_out_of_credit",
            Self::Busy => "assistant_busy",
            Self::ModelMissing => "assistant_model_missing",
            Self::RequestRefused => "assistant_request_refused",
            Self::Declined => "assistant_declined",
            Self::Timeout => "assistant_timeout",
            Self::Unreachable => "assistant_unreachable",
        }
    }

    /// The failure with this code, `None` for a code none has.
    pub fn from_code(code: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|failure| failure.code() == code)
    }

    /// The sentence for the person who asked, which says whose key it was where that matters. It names
    /// no address, no model and no key.
    pub fn message_for(self, key_owner: KeyOwner) -> &'static str {
        match key_owner {
            KeyOwner::Own => self.message_with_own_key(),
            KeyOwner::Instance => self.message(),
        }
    }

    /// The sentence for somebody who asked with their own key, which no admin can help with (AI-13.4).
    fn message_with_own_key(self) -> &'static str {
        match self {
            Self::KeyRefused => {
                "The provider refused your own key. Check it, or enter a new one, in your settings."
            }
            Self::OutOfCredit => {
                "Your account at the provider is out of credit or at its limit. Add credit there, or \
                 change what is used in your settings."
            }
            Self::ModelMissing => {
                "The provider does not have the model you chose, or not for your key. Change it in your \
                 settings."
            }
            Self::RequestRefused => {
                "The provider did not take this request. Start a new chat and ask for less at once. If \
                 that does not help, choose another model in your settings."
            }
            Self::Busy | Self::Declined | Self::Timeout | Self::Unreachable => self.message(),
        }
    }

    /// The sentence for somebody who asked with the instance's key.
    pub fn message(self) -> &'static str {
        match self {
            Self::KeyRefused => {
                "The assistant's provider refused the key of this instance. Tell the admin of this \
                 instance."
            }
            Self::OutOfCredit => {
                "The assistant's account at its provider is out of credit or at its limit. Tell the \
                 admin of this instance."
            }
            Self::Busy => "The assistant's provider is busy. Try again in a few minutes.",
            Self::ModelMissing => {
                "The assistant's provider does not have the model that is set. Tell the admin of this \
                 instance."
            }
            Self::RequestRefused => {
                "The assistant's provider did not take this request. Start a new chat and ask for less \
                 at once. If that does not help, tell the admin of this instance."
            }
            Self::Declined => "The assistant declined to answer this. Ask in another way.",
            Self::Timeout => {
                "The assistant took too long to answer. Try again, or ask for less at once."
            }
            Self::Unreachable => {
                "This server got no answer from the assistant's provider. Try again later. If that does \
                 not help, tell the admin of this instance."
            }
        }
    }
}

/// The last failure, for the admin's section.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct LastFailure {
    /// When it happened.
    pub at: OffsetDateTime,
    /// The provider's HTTP status, `None` when it gave none.
    pub status: Option<u16>,
    /// What went wrong.
    pub failure: AssistantFailure,
}
