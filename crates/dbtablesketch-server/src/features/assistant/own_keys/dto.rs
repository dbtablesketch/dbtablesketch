//! The bodies of the endpoints of a person's own AI key.

use std::borrow::Cow;

use serde::Serialize;
use serde_json::{Map, Value};

use super::provider_list::ListedProvider;
use crate::config::SecretSetting;
use crate::error::FieldError;
use crate::features::assistant::dto::{LastFailureBody, trimmed_text};
use crate::features::assistant::settings::{is_model, is_provider_key};

/// The body of `PUT /api/account/assistant-key`: `provider`, `model`, and optionally `key` and
/// `uses_instance`. It can hold the key, so it is never logged.
pub type OwnKeyRequest = Map<String, Value>;

/// The answer of `GET` and `PUT /api/account/assistant-key`. It never holds the key (AI-13.2) or a whole
/// address.
#[derive(Debug, Serialize)]
pub struct OwnKeyBody {
    /// Everything the person can choose.
    pub providers: Vec<ListedProviderBody>,
    /// The id of the chosen provider, which the list may not have any more; null without a key.
    pub provider: Option<String>,
    /// The model, empty without a key.
    pub model: String,
    /// Whether a key is stored, also one that rests.
    pub key_set: bool,
    /// Whether the person's questions go to the instance's provider although they have a key.
    pub uses_instance: bool,
    /// The instance's provider, null when there is none that works.
    pub instance_provider: Option<InstanceProviderBody>,
    /// Why no own key is used: `own_keys_off`, also without a key, `address_gone` or `key_required`.
    pub rest_reason: Option<&'static str>,
    /// The last failure with this key, which nobody else sees (AI-13.8).
    pub last_failure: Option<LastFailureBody>,
}

/// A provider of the list, as a person sees it.
#[derive(Debug, Serialize)]
pub struct ListedProviderBody {
    /// What `PUT` names it by.
    pub id: String,
    /// Its name.
    pub name: String,
    /// Its host, with its port when it has one.
    pub host: String,
    /// Whether the key and the questions are encrypted on their way there.
    pub is_encrypted: bool,
}

impl From<ListedProvider> for ListedProviderBody {
    fn from(provider: ListedProvider) -> Self {
        Self {
            host: provider.server.host().to_owned(),
            is_encrypted: provider.is_encrypted(),
            id: provider.id,
            name: provider.name,
        }
    }
}

/// The instance's provider, as everybody who may ask is told about it.
#[derive(Debug, Serialize)]
pub struct InstanceProviderBody {
    /// Its host.
    pub host: String,
    /// Its model.
    pub model: String,
}

/// The checked fields of a `PUT`.
#[derive(Debug)]
pub struct OwnKeyFields {
    /// The provider, one of the list.
    pub provider: ListedProvider,
    /// The model.
    pub model: String,
    /// The key, `None` to keep the stored one.
    pub provider_key: Option<SecretSetting>,
    /// Whether questions go to the instance's provider, `None` to leave it as it is.
    pub uses_instance: Option<bool>,
}

impl OwnKeyFields {
    /// Checks every field of the body and answers every refused one at once. No message repeats a value.
    pub fn from_request(
        request: &OwnKeyRequest,
        providers: &[ListedProvider],
    ) -> Result<Self, Vec<FieldError>> {
        let mut field_errors: Vec<_> = request
            .keys()
            .filter(|name| !["provider", "model", "key", "uses_instance"].contains(&name.as_str()))
            .map(|name| FieldError {
                field: Cow::Owned(name.clone()),
                code: "unknown_field",
                message: "There is no field with this name here.",
            })
            .collect();
        let provider = providers.iter().find(|provider| {
            request.get("provider").and_then(Value::as_str) == Some(provider.id.as_str())
        });
        if provider.is_none() {
            field_errors.push(provider_not_listed_error());
        }
        let model = request
            .get("model")
            .and_then(|value| trimmed_text(value, is_model))
            .filter(|model| !model.is_empty());
        if model.is_none() {
            field_errors.push(field_error(
                "model",
                "model_invalid",
                "Enter the name of a model, at most 200 characters without line breaks.",
            ));
        }
        let provider_key = request.get("key").map(|value| {
            value
                .as_str()
                .filter(|key_text| is_provider_key(key_text))
                .map(SecretSetting::new)
        });
        if provider_key == Some(None) {
            field_errors.push(field_error(
                "key",
                "key_invalid",
                "Enter a key without spaces or line breaks, or leave the field out.",
            ));
        }
        let uses_instance = request.get("uses_instance").map(Value::as_bool);
        if uses_instance == Some(None) {
            field_errors.push(field_error(
                "uses_instance",
                "setting_boolean_required",
                "This is either true or false.",
            ));
        }
        match (provider, model) {
            (Some(provider), Some(model)) if field_errors.is_empty() => Ok(Self {
                provider: provider.clone(),
                model,
                provider_key: provider_key.flatten(),
                uses_instance: uses_instance.flatten(),
            }),
            _ => Err(field_errors),
        }
    }
}

/// The refusal of a provider that is not in the list, or not any more.
pub fn provider_not_listed_error() -> FieldError {
    field_error(
        "provider",
        "provider_invalid",
        "Choose a provider from the list.",
    )
}

fn field_error(field: &'static str, code: &'static str, message: &'static str) -> FieldError {
    FieldError {
        field: Cow::Borrowed(field),
        code,
        message,
    }
}
