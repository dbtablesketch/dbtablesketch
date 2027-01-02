//! The assistant's settings (AI-01.1 to AI-01.3): what the admin's page stored, what the environment
//! gave, the two put together, and what keeps the assistant from working.

use std::borrow::Cow;

use openidconnect::url::Url;

use crate::config::SecretSetting;
use crate::error::FieldError;
use crate::features::assistant::own_keys::provider_list::ListedProvider;
use crate::features::audit::event::AuditDetails;
use crate::features::instance::repository::SettingChange;
use crate::infrastructure::instance_key::{EncryptionError, InstanceKey};

/// What the audit log puts before the name of a field: `assistant.model`.
const AUDIT_KEY_PREFIX: &str = "assistant";

/// What a provider's key is encrypted for, the first part of the cipher's associated data.
const KEY_PURPOSE: &str = "assistant.key";
const OWN_KEY_PURPOSE: &str = "assistant.own_key";

/// The longest answer on a new instance, in tokens.
pub const DEFAULT_MAX_ANSWER_TOKENS: u32 = 16_000;

const ADDRESS_MAX_CHARACTERS: usize = 2000;
const MODEL_MAX_CHARACTERS: usize = 200;
const KEY_MAX_CHARACTERS: usize = 1000;
const REASONING_EFFORT_MAX_CHARACTERS: usize = 50;

/// The API a provider speaks.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum ProviderKind {
    /// Chat Completions, which most providers and local servers speak.
    #[default]
    OpenaiCompatible,
    /// The Messages API.
    Anthropic,
}

impl ProviderKind {
    /// Every kind, in the order the settings page lists them.
    pub const ALL: [Self; 2] = [Self::OpenaiCompatible, Self::Anthropic];

    /// The name in the API, the settings and the database.
    pub fn name(self) -> &'static str {
        match self {
            Self::OpenaiCompatible => "openai_compatible",
            Self::Anthropic => "anthropic",
        }
    }

    /// The kind with this name, `None` for a name none has.
    pub fn from_name(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|kind| kind.name() == name)
    }
}

/// The text as a provider's address, written the one way it is stored and compared: `http` or `https`,
/// a host, a port when it is not the scheme's own, and a path without a `/` at its end. `None` for any
/// other text, also for one with a sign-in, a query or a fragment.
pub fn provider_address_of(text: &str) -> Option<String> {
    let is_plain_text = text.chars().count() <= ADDRESS_MAX_CHARACTERS
        && !text.chars().any(|character| {
            character.is_control() || character.is_whitespace() || character == '\\'
        });
    if !is_plain_text {
        return None;
    }
    let address = Url::parse(text).ok()?;
    let is_provider_address = matches!(address.scheme(), "http" | "https")
        && address.has_host()
        && address.username().is_empty()
        && address.password().is_none()
        && address.query().is_none()
        && address.fragment().is_none();
    is_provider_address.then(|| address.as_str().trim_end_matches('/').to_owned())
}

/// Whether the text can be the name of a model.
pub fn is_model(text: &str) -> bool {
    is_line_of(text, MODEL_MAX_CHARACTERS)
}

/// Whether the text can be a key. It goes into a header, so it is visible ASCII without spaces.
pub fn is_provider_key(text: &str) -> bool {
    !text.is_empty()
        && text.len() <= KEY_MAX_CHARACTERS
        && text.chars().all(|character| character.is_ascii_graphic())
}

/// Whether the text can be a reasoning effort. Which words a provider knows is not known here.
pub fn is_reasoning_effort(text: &str) -> bool {
    is_line_of(text, REASONING_EFFORT_MAX_CHARACTERS)
}

fn is_line_of(text: &str, max_characters: usize) -> bool {
    text.chars().count() <= max_characters && !text.chars().any(char::is_control)
}

/// The number as the longest answer in tokens, `None` when it is out of range (AI-01.1).
pub fn max_answer_tokens_of(number: u64) -> Option<u32> {
    u32::try_from(number)
        .ok()
        .filter(|tokens| (1_000..=128_000).contains(tokens))
}

/// The number as the messages a person has in a day, `None` when it is out of range (AI-11.6).
pub fn messages_per_day_of(number: u64) -> Option<u32> {
    u32::try_from(number)
        .ok()
        .filter(|messages| (1..=10_000).contains(messages))
}

/// Whose key it is. One holder's key decrypts for no other.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum KeyHolder<'a> {
    /// The instance's, which its admin entered.
    Instance,
    /// The own key of the person with this id (AI-13).
    Person(&'a str),
}

/// Where requests go and which API is spoken there. A key belongs to one of these.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ProviderServer {
    /// The API it speaks.
    pub kind: ProviderKind,
    /// Its address as [`provider_address_of`] writes it, empty when there is none.
    pub address: String,
}

impl ProviderServer {
    /// The cipher's associated data for the holder's key for this server, so that a stored key decrypts
    /// for no other server and no other person, wherever the change came from.
    fn key_purpose(&self, holder: KeyHolder<'_>) -> String {
        let server = format!("{}\n{}", self.kind.name(), self.address);
        match holder {
            KeyHolder::Instance => format!("{KEY_PURPOSE}\n{server}"),
            KeyHolder::Person(user_id) => format!("{OWN_KEY_PURPOSE}\n{user_id}\n{server}"),
        }
    }

    /// The host of the address, with its port when it has one, as a person is told where a question goes
    /// (AI-01.6).
    pub fn host(&self) -> &str {
        let (_, without_scheme) = self.address.split_once("://").unwrap_or_default();
        without_scheme.split('/').next().unwrap_or_default()
    }

    /// The holder's key encrypted for this server.
    pub fn encrypt_key(
        &self,
        holder: KeyHolder<'_>,
        provider_key: &SecretSetting,
        instance_key: &InstanceKey,
    ) -> Result<String, EncryptionError> {
        instance_key.encrypt(provider_key.value(), &self.key_purpose(holder))
    }

    /// The holder's key for this server, `None` when it was encrypted for anything else.
    pub fn decrypt_key(
        &self,
        holder: KeyHolder<'_>,
        encrypted_key: &str,
        instance_key: &InstanceKey,
    ) -> Option<SecretSetting> {
        let key_text = instance_key.decrypt(encrypted_key, &self.key_purpose(holder))?;
        Some(SecretSetting::new(key_text))
    }
}

/// The settings from outside the page: `DBTABLESKETCH_ASSISTANT_*`, their flags or the settings file.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct GivenAssistantSettings {
    /// The API the provider speaks.
    pub kind: Option<ProviderKind>,
    /// The provider's address. Giving it turns the assistant on.
    pub address: Option<String>,
    /// The model.
    pub model: Option<String>,
    /// The provider's key.
    pub provider_key: Option<SecretSetting>,
    /// The longest answer in tokens.
    pub max_answer_tokens: Option<u32>,
    /// The reasoning effort.
    pub reasoning_effort: Option<String>,
    /// The messages a person has in a day.
    pub messages_per_day: Option<u32>,
    /// Whether people can use a key of their own.
    pub own_keys_allowed: Option<bool>,
    /// The addresses they can choose beside the public providers.
    pub own_key_addresses: Option<Vec<ListedProvider>>,
}

impl GivenAssistantSettings {
    /// The fields of `PUT /api/instance/assistant` that the page cannot change (AI-01.3). A key from
    /// here takes its whole server from here too: the admin of the page could otherwise have it sent to
    /// a server of their own.
    pub fn field_names(&self) -> Vec<&'static str> {
        let has_key = self.provider_key.is_some();
        [
            ("enabled", self.address.is_some()),
            ("kind", self.kind.is_some() || has_key),
            ("address", self.address.is_some() || has_key),
            ("model", self.model.is_some()),
            ("key", has_key),
            ("max_answer_tokens", self.max_answer_tokens.is_some()),
            ("reasoning_effort", self.reasoning_effort.is_some()),
            ("messages_per_day", self.messages_per_day.is_some()),
            ("own_keys_allowed", self.own_keys_allowed.is_some()),
            ("own_key_addresses", self.own_key_addresses.is_some()),
        ]
        .into_iter()
        .filter_map(|(name, is_given)| is_given.then_some(name))
        .collect()
    }
}

/// The settings the page saved, as the `assistant_settings` row holds them. Not `Debug`: nothing needs
/// to print the encrypted key.
#[derive(Clone)]
pub struct StoredAssistantSettings {
    /// Whether the admin turned the assistant on.
    pub is_on: bool,
    /// The provider.
    pub server: ProviderServer,
    /// The model, empty when not set.
    pub model: String,
    /// The key, encrypted for its server; `None` for a provider that needs none.
    pub encrypted_key: Option<String>,
    /// The longest answer in tokens.
    pub max_answer_tokens: u32,
    /// The reasoning effort, empty to send none.
    pub reasoning_effort: String,
    /// The messages a person has in a day, `None` for no limit.
    pub messages_per_day: Option<u32>,
    /// Whether people can use a key of their own (AI-13.5).
    pub own_keys_allowed: bool,
    /// The addresses they can choose beside the public providers.
    pub own_key_addresses: Vec<ListedProvider>,
}

impl Default for StoredAssistantSettings {
    fn default() -> Self {
        Self {
            is_on: false,
            server: ProviderServer::default(),
            model: String::new(),
            encrypted_key: None,
            max_answer_tokens: DEFAULT_MAX_ANSWER_TOKENS,
            reasoning_effort: String::new(),
            messages_per_day: None,
            own_keys_allowed: true,
            own_key_addresses: Vec::new(),
        }
    }
}

/// The key requests are sent with.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ProviderKey {
    /// There is none, as for most local servers.
    NotSet,
    /// The key of the provider.
    Set(SecretSetting),
    /// One was entered and does not decrypt: the instance key or the provider is another one now.
    EnterAgain,
}

/// What keeps an assistant that is turned on from working.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AssistantProblem {
    /// No address.
    AddressRequired,
    /// No model.
    ModelRequired,
    /// The key must be entered again ([`ProviderKey::EnterAgain`]).
    KeyRequired,
}

impl AssistantProblem {
    /// The stable code the API answers with.
    pub fn code(self) -> &'static str {
        match self {
            Self::AddressRequired => "address_required",
            Self::ModelRequired => "model_required",
            Self::KeyRequired => "key_required",
        }
    }

    /// The field error of a problem that is one field left empty, `None` for the key, which has an error
    /// code of its own.
    pub fn field_error(self) -> Option<FieldError> {
        let (field, message) = match self {
            Self::AddressRequired => ("address", "Enter the provider's address."),
            Self::ModelRequired => ("model", "Enter the name of a model of this provider."),
            Self::KeyRequired => return None,
        };
        Some(FieldError {
            field: Cow::Borrowed(field),
            code: self.code(),
            message,
        })
    }
}

/// The settings in use: the given ones, then the stored ones, then the defaults.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AssistantSettings {
    /// Whether the assistant is turned on. It works only without a [`Self::problems`] entry.
    pub is_on: bool,
    /// The provider.
    pub server: ProviderServer,
    /// The model, empty when not set.
    pub model: String,
    /// The key.
    pub provider_key: ProviderKey,
    /// The longest answer in tokens.
    pub max_answer_tokens: u32,
    /// The reasoning effort, empty to send none. Only [`ProviderKind::OpenaiCompatible`] has it.
    pub reasoning_effort: String,
    /// The messages a person has in a day, `None` for no limit.
    pub messages_per_day: Option<u32>,
    /// Whether people can use a key of their own (AI-13.5).
    pub own_keys_allowed: bool,
    /// The addresses they can choose beside the public providers.
    pub own_key_addresses: Vec<ListedProvider>,
}

impl AssistantSettings {
    /// Puts the settings together.
    pub fn new(
        given: &GivenAssistantSettings,
        stored: &StoredAssistantSettings,
        instance_key: &InstanceKey,
    ) -> Self {
        let server = server_in_use(given, stored);
        let provider_key = match (&given.provider_key, &stored.encrypted_key) {
            (Some(given_key), _) => ProviderKey::Set(given_key.clone()),
            (None, None) => ProviderKey::NotSet,
            (None, Some(encrypted_key)) => server
                .decrypt_key(KeyHolder::Instance, encrypted_key, instance_key)
                .map_or(ProviderKey::EnterAgain, ProviderKey::Set),
        };
        let text_in_use = |given_text: &Option<String>, stored_text: &str| {
            given_text.clone().unwrap_or_else(|| stored_text.to_owned())
        };
        Self {
            is_on: given.address.is_some() || stored.is_on,
            server,
            model: text_in_use(&given.model, &stored.model),
            provider_key,
            max_answer_tokens: given.max_answer_tokens.unwrap_or(stored.max_answer_tokens),
            reasoning_effort: text_in_use(&given.reasoning_effort, &stored.reasoning_effort),
            messages_per_day: given.messages_per_day.or(stored.messages_per_day),
            own_keys_allowed: given.own_keys_allowed.unwrap_or(stored.own_keys_allowed),
            own_key_addresses: given
                .own_key_addresses
                .clone()
                .unwrap_or_else(|| stored.own_key_addresses.clone()),
        }
    }

    /// Every setting that is another one in `after`, for the audit log, which gets the names and no
    /// value (AI-01.1).
    pub fn changes_to(&self, after: &Self) -> Vec<SettingChange> {
        [
            ("enabled", self.is_on != after.is_on),
            ("kind", self.server.kind != after.server.kind),
            ("address", self.server.address != after.server.address),
            ("model", self.model != after.model),
            ("key", self.provider_key != after.provider_key),
            (
                "max_answer_tokens",
                self.max_answer_tokens != after.max_answer_tokens,
            ),
            (
                "reasoning_effort",
                self.reasoning_effort != after.reasoning_effort,
            ),
            (
                "messages_per_day",
                self.messages_per_day != after.messages_per_day,
            ),
            (
                "own_keys_allowed",
                self.own_keys_allowed != after.own_keys_allowed,
            ),
            (
                "own_key_addresses",
                self.own_key_addresses != after.own_key_addresses,
            ),
        ]
        .into_iter()
        .filter(|(_, is_changed)| *is_changed)
        .map(|(name, _)| SettingChange {
            key: format!("{AUDIT_KEY_PREFIX}.{name}"),
            details: AuditDetails::none(),
        })
        .collect()
    }

    /// Whether the instance's provider can be asked. Off, or with a problem, it is as if there were none.
    pub fn is_working(&self) -> bool {
        self.is_on && self.problems().is_empty()
    }

    /// Everything that would keep the assistant from working, the first to solve first.
    pub fn problems(&self) -> Vec<AssistantProblem> {
        [
            (
                AssistantProblem::AddressRequired,
                self.server.address.is_empty(),
            ),
            (AssistantProblem::ModelRequired, self.model.is_empty()),
            (
                AssistantProblem::KeyRequired,
                self.provider_key == ProviderKey::EnterAgain,
            ),
        ]
        .into_iter()
        .filter_map(|(problem, is_there)| is_there.then_some(problem))
        .collect()
    }

    /// What keeps the assistant from working although it is turned on.
    pub fn problem_while_on(&self) -> Option<AssistantProblem> {
        if !self.is_on {
            return None;
        }
        self.problems().into_iter().next()
    }
}

/// The server in use. With a given key no part of it comes from the page.
fn server_in_use(
    given: &GivenAssistantSettings,
    stored: &StoredAssistantSettings,
) -> ProviderServer {
    let stored_server = if given.provider_key.is_some() {
        ProviderServer::default()
    } else {
        stored.server.clone()
    };
    ProviderServer {
        kind: given.kind.unwrap_or(stored_server.kind),
        address: given.address.clone().unwrap_or(stored_server.address),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: AI-01.1
    #[test]
    fn ai_01_1_an_address_is_written_one_way() {
        for (text, address) in [
            ("https://api.example.com/v1", "https://api.example.com/v1"),
            ("https://api.example.com/v1/", "https://api.example.com/v1"),
            ("HTTPS://API.Example.com:443", "https://api.example.com"),
            ("http://localhost:11434/v1", "http://localhost:11434/v1"),
            ("http://192.168.1.20:8000", "http://192.168.1.20:8000"),
            ("http://[::1]:8080/", "http://[::1]:8080"),
        ] {
            assert_eq!(provider_address_of(text).as_deref(), Some(address));
            assert_eq!(provider_address_of(address).as_deref(), Some(address));
        }
    }

    // AC: AI-01.1
    #[test]
    fn ai_01_1_an_address_has_no_sign_in_query_or_fragment() {
        for text in [
            "",
            "api.example.com",
            "localhost:11434",
            "ftp://api.example.com",
            "https://",
            "https://ada@api.example.com",
            "https://ada:word@api.example.com",
            "https://api.example.com?version=1",
            "https://api.example.com/v1?",
            "https://api.example.com/v1#part",
            "https://api.example.com/a b",
            "https://api.example.com\\@example.net",
            "https://api.example.com/v1\r\nHost: example.net",
        ] {
            assert_eq!(provider_address_of(text), None, "{text:?}");
        }
        let long_path = "a".repeat(ADDRESS_MAX_CHARACTERS);
        assert!(provider_address_of(&format!("https://api.example.com/{long_path}")).is_none());
    }

    // AC: AI-01.1
    #[test]
    fn ai_01_1_a_key_can_stand_in_a_header() {
        assert!(is_provider_key("a-key_1.2~3+4/5="));
        for text in ["", "two words", "two\nlines", "clé", "nul\0"] {
            assert!(!is_provider_key(text), "{text:?}");
        }
        assert!(!is_provider_key(&"a".repeat(KEY_MAX_CHARACTERS + 1)));
    }

    // AC: AI-01.1
    #[test]
    fn ai_01_1_the_numbers_have_bounds() {
        for (number, expected) in [
            (999, None),
            (1_000, Some(1_000)),
            (128_000, Some(128_000)),
            (128_001, None),
            (u64::MAX, None),
        ] {
            assert_eq!(max_answer_tokens_of(number), expected, "{number}");
        }
        for (number, expected) in [
            (0, None),
            (1, Some(1)),
            (10_000, Some(10_000)),
            (10_001, None),
            (u64::MAX, None),
        ] {
            assert_eq!(messages_per_day_of(number), expected, "{number}");
        }
    }

    // AC: AI-01.2
    #[test]
    fn ai_01_2_the_settings_print_no_key() {
        let key_text = "not-a-real-key-".repeat(2);
        let given = GivenAssistantSettings {
            provider_key: Some(SecretSetting::new(&*key_text)),
            ..GivenAssistantSettings::default()
        };
        let settings = AssistantSettings::new(
            &given,
            &StoredAssistantSettings::default(),
            &InstanceKey::of_this_process(),
        );
        assert!(settings.provider_key == ProviderKey::Set(SecretSetting::new(&*key_text)));
        assert!(!format!("{given:?} {settings:?}").contains(&key_text));
    }
}
