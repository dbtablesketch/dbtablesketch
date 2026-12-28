//! The single sign-on settings (TM-08.1): what the admin's page stored, what the environment gave,
//! the two put together, and what keeps signing in at the provider from working.

use std::borrow::Cow;

use openidconnect::url::{Host, Url};
use serde::{Deserialize, Serialize};

use crate::config::SecretSetting;
use crate::error::FieldError;
use crate::features::accounts::repository::ADMIN_ROLE;
use crate::features::audit::event::AuditDetails;
use crate::features::instance::repository::SettingChange;
use crate::infrastructure::instance_key::{EncryptionError, InstanceKey};

/// The key of the one `instance_settings` row that holds these settings. The registry of instance
/// settings does not have it, so `GET /api/instance/settings` never shows it.
pub const SINGLE_SIGN_ON_SETTINGS_KEY: &str = "single_sign_on";

/// What the client secret is encrypted for, the first part of the cipher's associated data.
const CLIENT_SECRET_PURPOSE: &str = "single_sign_on.client_secret";

/// What the button calls the provider when nobody named it: "Continue with single sign-on".
pub const DEFAULT_BUTTON_NAME: &str = "single sign-on";

/// How long a session from the provider lasts when nobody says otherwise (TM-08.7).
pub const DEFAULT_SESSION_HOURS: u16 = 24;

const SESSION_HOURS_MAX: u16 = 720;
const ISSUER_MAX_CHARACTERS: usize = 2000;
const CLIENT_TEXT_MAX_CHARACTERS: usize = 1000;
const BUTTON_NAME_MAX_CHARACTERS: usize = 50;
const CLAIM_MAX_CHARACTERS: usize = 500;

/// Whether the address is on this machine, the only place a provider may be without `https`.
pub fn is_loopback(address: &Url) -> bool {
    match address.host() {
        Some(Host::Domain(name)) => name.eq_ignore_ascii_case("localhost"),
        Some(Host::Ipv4(ip_address)) => ip_address.is_loopback(),
        Some(Host::Ipv6(ip_address)) => ip_address.is_loopback(),
        None => false,
    }
}

/// Whether the text can be an issuer: an `https` address, or an `http` one of this machine, without a
/// sign-in, a query or a fragment.
pub fn is_issuer(text: &str) -> bool {
    if text.chars().count() > ISSUER_MAX_CHARACTERS
        || text
            .chars()
            .any(|character| character.is_control() || character.is_whitespace())
    {
        return false;
    }
    let Ok(address) = Url::parse(text) else {
        return false;
    };
    let is_protected = match address.scheme() {
        "https" => address.has_host(),
        "http" => is_loopback(&address),
        _ => false,
    };
    is_protected
        && address.username().is_empty()
        && address.password().is_none()
        && address.query().is_none()
        && address.fragment().is_none()
}

/// Whether the text can be the client id or the client secret.
pub fn is_client_text(text: &str) -> bool {
    is_line_of(text, CLIENT_TEXT_MAX_CHARACTERS)
}

/// Whether the text can be the provider's name on the button.
pub fn is_button_name(text: &str) -> bool {
    is_line_of(text, BUTTON_NAME_MAX_CHARACTERS)
}

/// Whether the text can be the name of a claim or a value of one.
pub fn is_claim_text(text: &str) -> bool {
    is_line_of(text, CLAIM_MAX_CHARACTERS)
}

fn is_line_of(text: &str, max_characters: usize) -> bool {
    text.chars().count() <= max_characters && !text.chars().any(char::is_control)
}

/// The number as the hours a session from the provider may last, `None` when it is out of range.
pub fn session_hours_of(number: u64) -> Option<u16> {
    u16::try_from(number)
        .ok()
        .filter(|hours| (1..=SESSION_HOURS_MAX).contains(hours))
}

/// This server at the provider. A client secret belongs to one of these.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ProviderClient {
    /// The provider's issuer, empty when there is no provider.
    pub issuer: String,
    /// The client id the provider gave this server.
    pub client_id: String,
}

impl ProviderClient {
    /// The cipher's associated data for this client's secret, so that a stored secret decrypts for no
    /// other provider, wherever the change came from.
    fn secret_purpose(&self) -> String {
        format!(
            "{CLIENT_SECRET_PURPOSE}\n{}\n{}",
            self.issuer, self.client_id
        )
    }

    /// The secret encrypted for this client.
    pub fn encrypt_secret(
        &self,
        client_secret: &SecretSetting,
        instance_key: &InstanceKey,
    ) -> Result<String, EncryptionError> {
        instance_key.encrypt(client_secret.value(), &self.secret_purpose())
    }
}

/// The settings from outside the page: `DBTABLESKETCH_SSO_*`, their flags or the settings file.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct GivenSingleSignOnSettings {
    /// The provider's issuer. Giving it turns single sign-on on.
    pub issuer: Option<String>,
    /// The client id.
    pub client_id: Option<String>,
    /// The client secret.
    pub client_secret: Option<SecretSetting>,
    /// The provider's name on the button.
    pub button_name: Option<String>,
    /// Whether a sign-in makes an account.
    pub creates_accounts: Option<bool>,
    /// The claim everybody needs.
    pub required_claim: Option<String>,
    /// The value it needs.
    pub required_claim_value: Option<String>,
    /// The claim that names the teams.
    pub groups_claim: Option<String>,
    /// The hours a session from the provider lasts.
    pub session_hours: Option<u16>,
    /// Whether people can sign in with a password.
    pub password_sign_in: Option<bool>,
}

impl GivenSingleSignOnSettings {
    /// The fields of `PUT /api/instance/single-sign-on` that the page cannot change. A secret from here
    /// takes its provider from here too: the admin of the page could otherwise have it sent to a
    /// provider of their own. The required claim and its value only mean something together.
    pub fn field_names(&self) -> Vec<&'static str> {
        let has_secret = self.client_secret.is_some();
        let has_required_claim =
            self.required_claim.is_some() || self.required_claim_value.is_some();
        [
            ("issuer", self.issuer.is_some() || has_secret),
            ("client_id", self.client_id.is_some() || has_secret),
            ("client_secret", has_secret),
            ("button_name", self.button_name.is_some()),
            ("sso_creates_accounts", self.creates_accounts.is_some()),
            ("required_claim", has_required_claim),
            ("required_claim_value", has_required_claim),
            ("sso_groups_claim", self.groups_claim.is_some()),
            ("sso_session_hours", self.session_hours.is_some()),
            ("password_sign_in", self.password_sign_in.is_some()),
        ]
        .into_iter()
        .filter_map(|(name, is_given)| is_given.then_some(name))
        .collect()
    }
}

/// The settings the page saved, as the `instance_settings` row holds them. Not `Debug`: nothing needs
/// to print the encrypted secret.
#[derive(Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct StoredSingleSignOnSettings {
    /// The provider's issuer, empty for no provider.
    pub issuer: String,
    /// The client id, empty when not set.
    pub client_id: String,
    /// The client secret, encrypted for its issuer and client id.
    pub encrypted_client_secret: Option<String>,
    /// The provider's name on the button, empty for the default.
    pub button_name: String,
    /// Whether a sign-in makes an account.
    pub sso_creates_accounts: bool,
    /// The claim everybody needs, empty for none.
    pub required_claim: String,
    /// The value it needs.
    pub required_claim_value: String,
    /// The claim that names the teams, empty for none.
    pub sso_groups_claim: String,
    /// The hours a session from the provider lasts.
    pub sso_session_hours: u16,
    /// Whether people can sign in with a password.
    pub password_sign_in: bool,
}

impl Default for StoredSingleSignOnSettings {
    fn default() -> Self {
        Self {
            issuer: String::new(),
            client_id: String::new(),
            encrypted_client_secret: None,
            button_name: String::new(),
            sso_creates_accounts: false,
            required_claim: String::new(),
            required_claim_value: String::new(),
            sso_groups_claim: String::new(),
            sso_session_hours: DEFAULT_SESSION_HOURS,
            password_sign_in: true,
        }
    }
}

/// What keeps signing in at a provider that is set from working.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SingleSignOnProblem {
    /// No client id.
    ClientIdRequired,
    /// A value everybody needs without the claim it is in.
    RequiredClaimRequired,
    /// A claim everybody needs without its value.
    RequiredClaimValueRequired,
    /// No client secret, also when the stored one was encrypted with another key or for another
    /// provider.
    ClientSecretRequired,
    /// No `DBTABLESKETCH_PUBLIC_URL`, which the way back from the provider starts with.
    PublicUrlRequired,
}

impl SingleSignOnProblem {
    /// The stable code the API answers with.
    pub fn code(self) -> &'static str {
        match self {
            Self::ClientIdRequired => "client_id_required",
            Self::RequiredClaimRequired => "required_claim_required",
            Self::RequiredClaimValueRequired => "required_claim_value_required",
            Self::ClientSecretRequired => "client_secret_required",
            Self::PublicUrlRequired => "public_url_required",
        }
    }

    /// The field error of a problem that is one field left empty, `None` for the others, which have
    /// error codes of their own.
    pub fn field_error(self) -> Option<FieldError> {
        let (field, message) = match self {
            Self::ClientIdRequired => ("client_id", "Enter the client id the provider gave you."),
            Self::RequiredClaimRequired => {
                ("required_claim", "Enter the claim that has this value.")
            }
            Self::RequiredClaimValueRequired => (
                "required_claim_value",
                "Enter the value this claim must have.",
            ),
            Self::ClientSecretRequired | Self::PublicUrlRequired => return None,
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
pub struct SingleSignOnSettings {
    /// The provider and this server's client there.
    pub client: ProviderClient,
    /// The client secret, when there is one that belongs to the client.
    pub client_secret: Option<SecretSetting>,
    /// The provider's name on the button, empty for [`DEFAULT_BUTTON_NAME`].
    pub button_name: String,
    /// Whether a sign-in makes an account (TM-08.5).
    pub creates_accounts: bool,
    /// The claim everybody needs at every sign-in, empty for none.
    pub required_claim: String,
    /// The value it needs.
    pub required_claim_value: String,
    /// The claim that names the teams, empty for none (TM-10).
    pub groups_claim: String,
    /// The hours a session from the provider lasts (TM-08.7).
    pub session_hours: u16,
    /// Whether people can sign in with a password (TM-08.8). Without a provider they always can: nobody
    /// but the instance admins could sign in otherwise.
    pub password_sign_in: bool,
}

impl SingleSignOnSettings {
    /// Puts the settings together. A stored secret that does not decrypt counts as not entered.
    pub fn new(
        given: &GivenSingleSignOnSettings,
        stored: &StoredSingleSignOnSettings,
        instance_key: &InstanceKey,
    ) -> Self {
        let client = client_in_use(given, stored);
        let client_secret = given.client_secret.clone().or_else(|| {
            let encrypted_secret = stored.encrypted_client_secret.as_deref()?;
            instance_key
                .decrypt(encrypted_secret, &client.secret_purpose())
                .map(SecretSetting::new)
        });
        let text_in_use = |given_text: &Option<String>, stored_text: &str| {
            given_text.clone().unwrap_or_else(|| stored_text.to_owned())
        };
        let (required_claim, required_claim_value) =
            match (&given.required_claim, &given.required_claim_value) {
                (None, None) => (
                    stored.required_claim.clone(),
                    stored.required_claim_value.clone(),
                ),
                (claim, value) => (
                    claim.clone().unwrap_or_default(),
                    value.clone().unwrap_or_default(),
                ),
            };
        let has_provider = !client.issuer.is_empty();
        Self {
            client,
            client_secret,
            button_name: text_in_use(&given.button_name, &stored.button_name),
            creates_accounts: given
                .creates_accounts
                .unwrap_or(stored.sso_creates_accounts),
            required_claim,
            required_claim_value,
            groups_claim: text_in_use(&given.groups_claim, &stored.sso_groups_claim),
            session_hours: given.session_hours.unwrap_or(stored.sso_session_hours),
            password_sign_in: given.password_sign_in.unwrap_or(stored.password_sign_in)
                || !has_provider,
        }
    }

    /// Whether a provider is set. Signing in there works only without a [`Self::problems`] entry.
    pub fn has_provider(&self) -> bool {
        !self.client.issuer.is_empty()
    }

    /// Whether teams take members from the provider (TM-10), which then decides about those it made.
    pub fn fills_teams(&self) -> bool {
        self.has_provider() && !self.groups_claim.is_empty()
    }

    /// Whether somebody with this role on the instance can sign in with a password (TM-08.8). An instance
    /// admin always can, also while the provider is down.
    pub fn takes_password_of(&self, instance_role: &str) -> bool {
        self.password_sign_in || instance_role == ADMIN_ROLE
    }

    /// The provider's name for people: "Continue with <name>".
    pub fn provider_name(&self) -> &str {
        if self.button_name.is_empty() {
            DEFAULT_BUTTON_NAME
        } else {
            &self.button_name
        }
    }

    /// Every setting that is another one in `after`, for the audit log, which gets no value of them.
    pub fn changes_to(&self, after: &Self) -> Vec<SettingChange> {
        [
            ("issuer", self.client.issuer != after.client.issuer),
            ("client_id", self.client.client_id != after.client.client_id),
            ("client_secret", self.client_secret != after.client_secret),
            ("button_name", self.button_name != after.button_name),
            (
                "sso_creates_accounts",
                self.creates_accounts != after.creates_accounts,
            ),
            (
                "required_claim",
                self.required_claim != after.required_claim,
            ),
            (
                "required_claim_value",
                self.required_claim_value != after.required_claim_value,
            ),
            ("sso_groups_claim", self.groups_claim != after.groups_claim),
            (
                "sso_session_hours",
                self.session_hours != after.session_hours,
            ),
            (
                "password_sign_in",
                self.password_sign_in != after.password_sign_in,
            ),
        ]
        .into_iter()
        .filter(|(_, is_changed)| *is_changed)
        .map(|(name, _)| SettingChange {
            key: format!("{SINGLE_SIGN_ON_SETTINGS_KEY}.{name}"),
            details: AuditDetails::none(),
        })
        .collect()
    }

    /// Everything that would keep signing in at the provider from working, the first to solve first;
    /// nothing without a provider.
    pub fn problems(&self, has_public_url: bool) -> Vec<SingleSignOnProblem> {
        if !self.has_provider() {
            return Vec::new();
        }
        let has_claim = !self.required_claim.is_empty();
        let has_claim_value = !self.required_claim_value.is_empty();
        [
            (
                SingleSignOnProblem::ClientIdRequired,
                self.client.client_id.is_empty(),
            ),
            (
                SingleSignOnProblem::RequiredClaimRequired,
                has_claim_value && !has_claim,
            ),
            (
                SingleSignOnProblem::RequiredClaimValueRequired,
                has_claim && !has_claim_value,
            ),
            (
                SingleSignOnProblem::ClientSecretRequired,
                self.client_secret.is_none(),
            ),
            (SingleSignOnProblem::PublicUrlRequired, !has_public_url),
        ]
        .into_iter()
        .filter_map(|(problem, is_there)| is_there.then_some(problem))
        .collect()
    }
}

/// The client in use. With a given secret no part of it comes from the page.
fn client_in_use(
    given: &GivenSingleSignOnSettings,
    stored: &StoredSingleSignOnSettings,
) -> ProviderClient {
    let not_stored = StoredSingleSignOnSettings::default();
    let stored = if given.client_secret.is_some() {
        &not_stored
    } else {
        stored
    };
    ProviderClient {
        issuer: given
            .issuer
            .clone()
            .unwrap_or_else(|| stored.issuer.clone()),
        client_id: given
            .client_id
            .clone()
            .unwrap_or_else(|| stored.client_id.clone()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: TM-08.1
    #[test]
    fn tm_08_1_an_issuer_has_https_or_is_on_this_machine() {
        for issuer in [
            "https://id.example.com",
            "https://id.example.com/realms/shop",
            "https://id.example.com:8443/",
            "http://localhost:8080/realms/shop",
            "http://127.0.0.1:8080",
            "http://127.9.0.1",
            "http://[::1]:8080",
        ] {
            assert!(is_issuer(issuer), "{issuer}");
        }
        for text in [
            "",
            "id.example.com",
            "http://id.example.com",
            "http://localhost.example.com",
            "http://127.0.0.1.example.com",
            "http://10.0.0.1",
            "http://0.0.0.0",
            "ftp://localhost",
            "https://",
            "https://admin@id.example.com",
            "https://admin:word@id.example.com",
            "https://id.example.com?realm=shop",
            "https://id.example.com#shop",
            "https://id.example.com/a b",
            "https://id.example.com\n",
        ] {
            assert!(!is_issuer(text), "{text:?}");
        }
        let long_path = "a".repeat(ISSUER_MAX_CHARACTERS);
        assert!(!is_issuer(&format!("https://id.example.com/{long_path}")));
    }

    // AC: TM-08.7
    #[test]
    fn tm_08_7_a_session_lasts_from_1_to_720_hours() {
        assert_eq!(session_hours_of(1), Some(1));
        assert_eq!(session_hours_of(720), Some(720));
        for number in [0, 721, 65_537, u64::MAX] {
            assert_eq!(session_hours_of(number), None, "{number}");
        }
    }
}
