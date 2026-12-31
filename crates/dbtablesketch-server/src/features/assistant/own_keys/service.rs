//! The rules of a person's own AI key (AI-13.1, AI-13.2, AI-13.5): it belongs to the session's account
//! alone, is stored encrypted for that account and the provider it was entered for, and rests while the
//! admin allows none or has taken its address away. Only here is it decrypted for a question.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;

use super::dto::{
    InstanceProviderBody, ListedProviderBody, OwnKeyBody, OwnKeyFields, OwnKeyRequest,
    provider_not_listed_error,
};
use super::provider_list::{ListedProvider, providers_to_choose};
use super::repository::{OwnKeyRepository, StoredOwnKey};
use crate::config::SecretSetting;
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::assistant::dto::LastFailureBody;
use crate::features::assistant::failure::{AssistantFailure, LastFailure};
use crate::features::assistant::provider::AskedProvider;
use crate::features::assistant::service::AssistantSettingsService;
use crate::features::assistant::settings::{AssistantSettings, KeyHolder};
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::Clock;
use crate::infrastructure::instance_key::InstanceKey;
use crate::state::AppState;

/// Why a person's own key is not used. It is never deleted for one of these.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RestReason {
    /// The admin allows no own keys.
    OwnKeysOff,
    /// The admin took the key's provider off the list.
    AddressGone,
    /// The key does not decrypt: the provider has another address or kind, or the instance another key.
    KeyRequired,
}

impl RestReason {
    /// The stable code the API answers with.
    pub fn code(self) -> &'static str {
        match self {
            Self::OwnKeysOff => "own_keys_off",
            Self::AddressGone => "address_gone",
            Self::KeyRequired => "key_required",
        }
    }

    /// The answer to a request that needs the key, the same as a save of it gets.
    fn into_error(self) -> AppError {
        match self {
            Self::OwnKeysOff => AppError::OwnKeysOff,
            Self::AddressGone => AppError::InvalidFields(vec![provider_not_listed_error()]),
            Self::KeyRequired => AppError::AssistantKeyRequired,
        }
    }
}

/// A person's key when they ask.
pub struct OwnKeyNow {
    /// Where their questions would go with it, or why it rests.
    pub provider: Result<AskedProvider, RestReason>,
    /// Whether they chose the instance's provider in place of it.
    pub uses_instance: bool,
}

/// Reads, saves and deletes a person's own key, with the ports it needs.
#[derive(Clone)]
pub struct OwnKeyService {
    own_keys: Arc<dyn OwnKeyRepository>,
    assistant_settings: AssistantSettingsService,
    clock: Arc<dyn Clock>,
    instance_key: InstanceKey,
}

impl FromRef<AppState> for OwnKeyService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            own_keys: state.own_keys.clone(),
            assistant_settings: AssistantSettingsService::from_ref(state),
            clock: state.clock.clone(),
            instance_key: state.instance_key.clone(),
        }
    }
}

impl OwnKeyService {
    /// What the person can choose and what they have set (AI-13.1).
    pub async fn read(&self, user: &User) -> Result<OwnKeyBody, AppError> {
        let settings = self.assistant_settings.settings_now().await?;
        let providers = providers_to_choose(&settings.own_key_addresses);
        let (own_key, last_failure) = self.own_keys.find_own_key(&user.id).await?.unzip();
        let rest_reason = if settings.own_keys_allowed {
            own_key.as_ref().and_then(|own_key| {
                let provider = self.provider_in_list(&user.id, own_key, &providers);
                provider.err()
            })
        } else {
            Some(RestReason::OwnKeysOff)
        };
        Ok(OwnKeyBody {
            providers: providers
                .into_iter()
                .map(ListedProviderBody::from)
                .collect(),
            key_set: own_key.is_some(),
            uses_instance: own_key
                .as_ref()
                .is_some_and(|own_key| own_key.uses_instance),
            provider: own_key.as_ref().map(|own_key| own_key.provider_id.clone()),
            model: own_key.map(|own_key| own_key.model).unwrap_or_default(),
            instance_provider: settings.is_working().then(|| InstanceProviderBody {
                host: settings.server.host().to_owned(),
                model: settings.model.clone(),
            }),
            rest_reason: rest_reason.map(RestReason::code),
            last_failure: last_failure
                .flatten()
                .map(LastFailureBody::new)
                .transpose()?,
        })
    }

    /// Saves the person's provider, model and key, and answers as [`Self::read`]. A refused save stores
    /// nothing. Leaving the key out keeps the stored one, for the same provider alone (AI-13.2).
    pub async fn save(
        &self,
        user: &User,
        request: &OwnKeyRequest,
        client_address: IpAddr,
    ) -> Result<OwnKeyBody, AppError> {
        let settings = self.assistant_settings.settings_now().await?;
        if !settings.own_keys_allowed {
            return Err(AppError::OwnKeysOff);
        }
        let providers = providers_to_choose(&settings.own_key_addresses);
        let fields =
            OwnKeyFields::from_request(request, &providers).map_err(AppError::InvalidFields)?;
        let stored = self.own_keys.find_own_key(&user.id).await?;
        let stored = stored.map(|(own_key, _)| own_key);
        let encrypted_key = match (&fields.provider_key, &stored) {
            (Some(provider_key), _) => fields
                .provider
                .server
                .encrypt_key(
                    KeyHolder::Person(&user.id),
                    provider_key,
                    &self.instance_key,
                )
                .map_err(AppError::internal)?,
            (None, Some(own_key))
                if own_key.provider_id == fields.provider.id
                    && self
                        .decrypted_key(&user.id, own_key, &fields.provider)
                        .is_some() =>
            {
                own_key.encrypted_key.clone()
            }
            (None, _) => return Err(AppError::AssistantKeyRequired),
        };
        let is_key_kept = fields.provider_key.is_none();
        let uses_instance = fields
            .uses_instance
            .unwrap_or_else(|| stored.is_some_and(|own_key| own_key.uses_instance));
        let own_key = StoredOwnKey {
            provider_id: fields.provider.id,
            provider_name: fields.provider.name,
            model: fields.model,
            encrypted_key,
            uses_instance,
        };
        let is_saved = self
            .own_keys
            .save_own_key(
                &user.id,
                &own_key,
                is_key_kept,
                self.audit_source(user, client_address),
            )
            .await?;
        if !is_saved {
            return Err(AppError::AssistantKeyRequired);
        }
        self.read(user).await
    }

    /// Deletes the person's key, also while own keys are off.
    pub async fn delete(&self, user: &User, client_address: IpAddr) -> Result<(), AppError> {
        self.own_keys
            .delete_own_key(&user.id, self.audit_source(user, client_address))
            .await
    }

    /// The person's key with these settings of the admin, `None` without one.
    pub async fn key_now(
        &self,
        user_id: &str,
        settings: &AssistantSettings,
    ) -> Result<Option<OwnKeyNow>, AppError> {
        let Some((own_key, _)) = self.own_keys.find_own_key(user_id).await? else {
            return Ok(None);
        };
        let provider = if settings.own_keys_allowed {
            let providers = providers_to_choose(&settings.own_key_addresses);
            self.provider_in_list(user_id, &own_key, &providers)
        } else {
            Err(RestReason::OwnKeysOff)
        };
        Ok(Some(OwnKeyNow {
            provider,
            uses_instance: own_key.uses_instance,
        }))
    }

    /// Where the person's test request goes (AI-13.8), also while they use the instance's provider: 409
    /// `own_keys_off` and 422 `key_required` or `invalid_fields` for a key that is not there or rests.
    pub async fn provider_for_test(&self, user_id: &str) -> Result<AskedProvider, AppError> {
        let settings = self.assistant_settings.settings_now().await?;
        if !settings.own_keys_allowed {
            return Err(AppError::OwnKeysOff);
        }
        let own_key = self
            .key_now(user_id, &settings)
            .await?
            .ok_or(AppError::AssistantKeyRequired)?;
        own_key.provider.map_err(RestReason::into_error)
    }

    /// Keeps the failure of a question for the person alone (AI-13.8), as the instance's is kept for its
    /// admin.
    pub async fn keep_failure(
        &self,
        user_id: &str,
        failure: AssistantFailure,
        status: Option<u16>,
    ) -> Result<(), AppError> {
        let last_failure = LastFailure {
            at: self.clock.now(),
            status,
            failure,
        };
        self.own_keys
            .store_own_key_failure(user_id, last_failure)
            .await
    }

    /// Where the key's questions go, or why it rests although the admin allows own keys.
    fn provider_in_list(
        &self,
        user_id: &str,
        own_key: &StoredOwnKey,
        providers: &[ListedProvider],
    ) -> Result<AskedProvider, RestReason> {
        let provider = providers
            .iter()
            .find(|provider| provider.id == own_key.provider_id)
            .ok_or(RestReason::AddressGone)?;
        let provider_key = self
            .decrypted_key(user_id, own_key, provider)
            .ok_or(RestReason::KeyRequired)?;
        Ok(AskedProvider::of_person(
            provider.server.clone(),
            own_key.model.clone(),
            provider_key,
        ))
    }

    fn decrypted_key(
        &self,
        user_id: &str,
        own_key: &StoredOwnKey,
        provider: &ListedProvider,
    ) -> Option<SecretSetting> {
        provider.server.decrypt_key(
            KeyHolder::Person(user_id),
            &own_key.encrypted_key,
            &self.instance_key,
        )
    }

    fn audit_source<'a>(&self, user: &'a User, client_address: IpAddr) -> AuditSource<'a> {
        AuditSource::by_user(&user.id, self.clock.now()).from_address(client_address)
    }
}
