//! The bodies of the assistant's settings endpoints.

use std::borrow::Cow;
use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::failure::LastFailure;
use super::own_keys::key_choice::KeyOwner;
use super::own_keys::provider_list::{ListedProvider, is_address_name};
use super::provider::AskedProvider;
use super::question::ChatMessage;
use super::settings::{
    AssistantProblem, AssistantSettings, ProviderKey, ProviderKind, ProviderServer,
    StoredAssistantSettings, is_model, is_provider_key, is_reasoning_effort, max_answer_tokens_of,
    messages_per_day_of, provider_address_of,
};
use super::usage::UsageNumbers;
use crate::config::SecretSetting;
use crate::error::{AppError, FieldError};
use crate::features::diagrams::dto::wire_time;
use crate::features::instance::settings::unknown_setting_error;

/// The body of `PUT /api/instance/assistant`: any of the fields; one left out keeps its value. It can
/// hold the key, so it is never logged.
pub type AssistantSettingsRequest = Map<String, Value>;

/// The body of `POST /api/diagrams/{diagram_id}/assistant/answers`. It names no address, model or key:
/// those are the admin's or in the person's settings. Not
/// `Debug`: it holds what the person wrote.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct QuestionRequest {
    /// The host the person agreed to send their messages to (AI-01.6).
    pub provider_host: String,
    /// Whose key they agreed to use (AI-13.4). Left out by an app from before own keys, whose person
    /// agreed to the instance's.
    #[serde(default)]
    pub key_owner: KeyOwner,
    /// The last revision the editor has confirmed.
    pub revision: i64,
    /// The chat, oldest first. The last message is the question.
    pub messages: Vec<ChatMessage>,
    /// The ids of the tables selected in the editor.
    #[serde(default)]
    pub selected_table_ids: Vec<String>,
    /// Whether the question asks for a review, which gets the counts and the issues (AI-04.1).
    #[serde(default)]
    pub is_review: bool,
    /// The operations of the suggestion to go on with, after an answer that was cut off (AI-03.5).
    #[serde(default)]
    pub suggested_ops: Vec<Value>,
}

/// What a person who may ask is told about the provider, whoever's it is: never its whole address, its
/// key or another setting.
#[derive(Debug, Serialize)]
pub struct ShownProviderBody {
    /// The host that questions go to, with its port when it has one, as a question names it.
    pub host: String,
    /// The model that answers.
    pub model: String,
    /// Whose key pays for them, as a question names it.
    pub key_owner: KeyOwner,
    /// How many messages the person has left today (AI-11.6). Left out when there is no limit.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub messages_left: Option<u32>,
}

impl ShownProviderBody {
    /// What is told about this provider to somebody who has so many messages left today.
    pub fn of(provider: &AskedProvider, key_owner: KeyOwner, messages_left: Option<u32>) -> Self {
        Self {
            host: provider.server.host().to_owned(),
            model: provider.model.clone(),
            key_owner,
            messages_left,
        }
    }
}

/// The answer of `GET` and `PUT /api/instance/assistant`. It never holds the key (AI-01.2).
#[derive(Debug, Serialize)]
pub struct AssistantSettingsBody {
    /// Whether the assistant is turned on.
    pub enabled: bool,
    /// The code of what keeps the assistant from working although it is on, null when it works or is
    /// off. With `key_required` the key must be entered again.
    pub problem: Option<&'static str>,
    /// `openai_compatible` or `anthropic`.
    pub kind: &'static str,
    /// The provider's address, empty when not set.
    pub address: String,
    /// The model, empty when not set.
    pub model: String,
    /// Whether there is a key that can be used.
    pub key_set: bool,
    /// The longest answer in tokens.
    pub max_answer_tokens: u32,
    /// The reasoning effort, empty when none is sent.
    pub reasoning_effort: String,
    /// The messages a person has in a day, null for no limit.
    pub messages_per_day: Option<u32>,
    /// Whether people can use a key of their own (AI-13.5).
    pub own_keys_allowed: bool,
    /// The addresses they can choose beside the public providers.
    pub own_key_addresses: Vec<OwnKeyAddressBody>,
    /// The fields the environment sets, which `PUT` refuses (AI-01.3).
    pub set_by_environment: Vec<&'static str>,
    /// The last failure of a question, null before the first (AI-11.3).
    pub last_failure: Option<LastFailureBody>,
    /// What everybody together used in the last 30 days, today among them (AI-11.8).
    pub last_30_days: UsageBody,
}

/// An address people can choose for their own key.
#[derive(Debug, Serialize)]
pub struct OwnKeyAddressBody {
    /// Its id, which a `PUT` of the list gives back for an address that stays.
    pub id: String,
    /// What people see.
    pub name: String,
    /// `openai_compatible` or `anthropic`.
    pub kind: &'static str,
    /// The address.
    pub address: String,
    /// How many people have a key for it, and never who.
    pub people_count: u64,
}

impl OwnKeyAddressBody {
    fn new(address: ListedProvider, people_by_provider: &HashMap<String, u64>) -> Self {
        Self {
            people_count: people_by_provider
                .get(&address.id)
                .copied()
                .unwrap_or_default(),
            id: address.id,
            name: address.name,
            kind: address.server.kind.name(),
            address: address.server.address,
        }
    }
}

/// The numbers of some days. They are never by person.
#[derive(Debug, Serialize)]
pub struct UsageBody {
    /// The messages that got something of an answer.
    pub messages: u64,
    /// The tokens the models read, as far as the provider told.
    pub input_tokens: u64,
    /// The tokens they wrote.
    pub output_tokens: u64,
}

impl From<UsageNumbers> for UsageBody {
    fn from(numbers: UsageNumbers) -> Self {
        Self {
            messages: numbers.messages,
            input_tokens: numbers.input_tokens,
            output_tokens: numbers.output_tokens,
        }
    }
}

/// The answer of `POST /api/instance/assistant/test`.
#[derive(Debug, Serialize)]
pub struct TestRequestBody {
    /// The model that passed.
    pub model: String,
}

/// A failure as the admin sees it.
#[derive(Debug, Serialize)]
pub struct LastFailureBody {
    /// When it happened, in UTC.
    pub at: String,
    /// The provider's HTTP status, null when it gave none.
    pub status: Option<u16>,
    /// One of the `assistant_` codes.
    pub code: &'static str,
}

impl LastFailureBody {
    /// The failure with its time as the API writes it.
    pub fn new(last_failure: LastFailure) -> Result<Self, AppError> {
        Ok(Self {
            at: wire_time(last_failure.at)?,
            status: last_failure.status,
            code: last_failure.failure.code(),
        })
    }
}

impl AssistantSettingsBody {
    /// The answer for the settings in use.
    pub fn new(
        settings: AssistantSettings,
        set_by_environment: Vec<&'static str>,
        last_failure: Option<LastFailure>,
        recent_numbers: UsageNumbers,
        people_by_provider: &HashMap<String, u64>,
    ) -> Result<Self, AppError> {
        Ok(Self {
            enabled: settings.is_on,
            problem: settings.problem_while_on().map(AssistantProblem::code),
            kind: settings.server.kind.name(),
            address: settings.server.address,
            model: settings.model,
            key_set: matches!(settings.provider_key, ProviderKey::Set(_)),
            max_answer_tokens: settings.max_answer_tokens,
            reasoning_effort: settings.reasoning_effort,
            messages_per_day: settings.messages_per_day,
            own_keys_allowed: settings.own_keys_allowed,
            own_key_addresses: settings
                .own_key_addresses
                .into_iter()
                .map(|address| OwnKeyAddressBody::new(address, people_by_provider))
                .collect(),
            set_by_environment,
            last_failure: last_failure.map(LastFailureBody::new).transpose()?,
            last_30_days: recent_numbers.into(),
        })
    }
}

/// The checked fields of a `PUT`, `None` for one left out.
#[derive(Debug, Default)]
pub struct AssistantSettingsChanges {
    /// Whether the assistant is on.
    pub is_on: Option<bool>,
    /// The API the provider speaks.
    pub kind: Option<ProviderKind>,
    /// The provider's address, empty for none.
    pub address: Option<String>,
    /// The model, empty for none.
    pub model: Option<String>,
    /// The key, `Some(None)` to forget the stored one.
    pub provider_key: Option<Option<SecretSetting>>,
    /// The longest answer in tokens.
    pub max_answer_tokens: Option<u32>,
    /// The reasoning effort, empty for none.
    pub reasoning_effort: Option<String>,
    /// The messages a person has in a day, `Some(None)` for no limit.
    pub messages_per_day: Option<Option<u32>>,
    /// Whether people can use a key of their own.
    pub own_keys_allowed: Option<bool>,
    /// The whole list of addresses they can choose.
    pub own_key_addresses: Option<Vec<SavedAddress>>,
}

/// An address of the list as a `PUT` gives it, checked by itself.
#[derive(Debug)]
pub struct SavedAddress {
    /// The id it has, `None` for a new one.
    pub id: Option<String>,
    /// What people see.
    pub name: String,
    /// The API and the address.
    pub server: ProviderServer,
}

/// An address of the list as it is sent.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SentAddress {
    #[serde(default)]
    id: Option<String>,
    name: String,
    kind: String,
    address: String,
}

impl AssistantSettingsChanges {
    /// Checks every field of the body and answers every refused one at once (AI-01.1).
    pub fn from_request(request: &AssistantSettingsRequest) -> Result<Self, Vec<FieldError>> {
        let mut changes = Self::default();
        let mut field_errors = Vec::new();
        for (name, value) in request {
            if let Err(field_error) = changes.read_field(name, value) {
                field_errors.push(field_error);
            }
        }
        if field_errors.is_empty() {
            Ok(changes)
        } else {
            Err(field_errors)
        }
    }

    fn read_field(&mut self, name: &str, value: &Value) -> Result<(), FieldError> {
        match name {
            "enabled" => self.is_on = Some(boolean_of("enabled", value)?),
            "own_keys_allowed" => {
                self.own_keys_allowed = Some(boolean_of("own_keys_allowed", value)?);
            }
            "own_key_addresses" => {
                let addresses = saved_addresses_of(value).ok_or_else(own_key_addresses_error)?;
                self.own_key_addresses = Some(addresses);
            }
            "kind" => {
                let kind = value.as_str().and_then(ProviderKind::from_name);
                self.kind = Some(kind.ok_or(FieldError {
                    field: Cow::Borrowed("kind"),
                    code: "kind_invalid",
                    message: "The kind is openai_compatible or anthropic.",
                })?);
            }
            "address" => {
                self.address = Some(address_of(value).ok_or(FieldError {
                    field: Cow::Borrowed("address"),
                    code: "address_invalid",
                    message: "Enter an address like https://api.example.com/v1, without a \
                              sign-in, a ? or a #.",
                })?);
            }
            "model" => {
                self.model = Some(trimmed_text(value, is_model).ok_or(FieldError {
                    field: Cow::Borrowed("model"),
                    code: "model_invalid",
                    message: "Enter a name of at most 200 characters without line breaks.",
                })?);
            }
            "key" => {
                self.provider_key = Some(provider_key_of(value).ok_or(FieldError {
                    field: Cow::Borrowed("key"),
                    code: "key_invalid",
                    message: "Enter a key without spaces or line breaks, or leave the field out.",
                })?);
            }
            "max_answer_tokens" => {
                let max_answer_tokens = value.as_u64().and_then(max_answer_tokens_of);
                self.max_answer_tokens = Some(max_answer_tokens.ok_or(FieldError {
                    field: Cow::Borrowed("max_answer_tokens"),
                    code: "max_answer_tokens_invalid",
                    message: "Enter a whole number from 1,000 to 128,000.",
                })?);
            }
            "reasoning_effort" => {
                let reasoning_effort = trimmed_text(value, is_reasoning_effort);
                self.reasoning_effort = Some(reasoning_effort.ok_or(FieldError {
                    field: Cow::Borrowed("reasoning_effort"),
                    code: "reasoning_effort_invalid",
                    message: "Enter at most 50 characters without line breaks.",
                })?);
            }
            "messages_per_day" => {
                self.messages_per_day = Some(message_limit_of(value).ok_or(FieldError {
                    field: Cow::Borrowed("messages_per_day"),
                    code: "messages_per_day_invalid",
                    message: "Enter a whole number from 1 to 10,000, or nothing for no limit.",
                })?);
            }
            unknown_name => return Err(unknown_setting_error(unknown_name)),
        }
        Ok(())
    }

    /// Writes every field but the key, which is encrypted for the server the others name, and the list
    /// of addresses, whose ids are looked up.
    pub fn apply_without_key(&self, stored: &mut StoredAssistantSettings) {
        if let Some(is_on) = self.is_on {
            stored.is_on = is_on;
        }
        if let Some(own_keys_allowed) = self.own_keys_allowed {
            stored.own_keys_allowed = own_keys_allowed;
        }
        if let Some(kind) = self.kind {
            stored.server.kind = kind;
        }
        if let Some(max_answer_tokens) = self.max_answer_tokens {
            stored.max_answer_tokens = max_answer_tokens;
        }
        if let Some(messages_per_day) = self.messages_per_day {
            stored.messages_per_day = messages_per_day;
        }
        for (new_text, stored_text) in [
            (&self.address, &mut stored.server.address),
            (&self.model, &mut stored.model),
            (&self.reasoning_effort, &mut stored.reasoning_effort),
        ] {
            if let Some(new_text) = new_text {
                stored_text.clone_from(new_text);
            }
        }
    }
}

fn boolean_of(field: &'static str, value: &Value) -> Result<bool, FieldError> {
    value.as_bool().ok_or(FieldError {
        field: Cow::Borrowed(field),
        code: "setting_boolean_required",
        message: "This is either true or false.",
    })
}

/// The refusal of a list of addresses with anything wrong in it. It names no part of the list.
pub fn own_key_addresses_error() -> FieldError {
    FieldError {
        field: Cow::Borrowed("own_key_addresses"),
        code: "own_key_addresses_invalid",
        message: "Give each address a name of its own of at most 100 characters, a kind, and an \
                  address like https://api.example.com/v1, without a sign-in, a ? or a #. There can \
                  be 50 of them.",
    }
}

fn saved_addresses_of(value: &Value) -> Option<Vec<SavedAddress>> {
    let addresses = value.as_array()?.iter().map(|address| {
        let sent = SentAddress::deserialize(address).ok()?;
        is_address_name(&sent.name).then_some(())?;
        Some(SavedAddress {
            id: sent.id,
            name: sent.name.trim().to_owned(),
            server: ProviderServer {
                kind: ProviderKind::from_name(&sent.kind)?,
                address: provider_address_of(sent.address.trim())?,
            },
        })
    });
    addresses.collect()
}

/// An address as it is stored, or an empty text for none.
fn address_of(value: &Value) -> Option<String> {
    let text = value.as_str()?.trim();
    if text.is_empty() {
        return Some(String::new());
    }
    provider_address_of(text)
}

/// A text without the white space around it, when it passes its check.
pub(super) fn trimmed_text(value: &Value, is_valid: fn(&str) -> bool) -> Option<String> {
    let text = value.as_str()?.trim();
    is_valid(text).then(|| text.to_owned())
}

/// A key as it was typed, or `Some(None)` for null. An empty text is refused, since it could mean
/// either "keep it" or "forget it".
fn provider_key_of(value: &Value) -> Option<Option<SecretSetting>> {
    if value.is_null() {
        return Some(None);
    }
    let key_text = value.as_str()?;
    is_provider_key(key_text).then(|| Some(SecretSetting::new(key_text)))
}

/// The messages of a day, or `Some(None)` for null.
fn message_limit_of(value: &Value) -> Option<Option<u32>> {
    if value.is_null() {
        return Some(None);
    }
    messages_per_day_of(value.as_u64()?).map(Some)
}
