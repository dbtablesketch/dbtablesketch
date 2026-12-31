//! The rules of a person's own AI key (AI-13.1, AI-13.2, AI-13.5): it belongs to the session's account
//! alone, is stored encrypted for that account and the provider it was entered for, and rests while the
//! admin allows none or has taken its address away.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;

use super::dto::{
    InstanceProviderBody, ListedProviderBody, OwnKeyBody, OwnKeyFields, OwnKeyRequest,
};
use super::provider_list::{ListedProvider, providers_to_choose};
use super::repository::{OwnKeyRepository, StoredOwnKey};
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::assistant::dto::LastFailureBody;
use crate::features::assistant::service::AssistantSettingsService;
use crate::features::assistant::settings::KeyHolder;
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
            own_key
                .as_ref()
                .and_then(|own_key| self.rest_reason_in_list(user, own_key, &providers))
        } else {
            Some(RestReason::OwnKeysOff)
        };
        let is_instance_working = settings.is_on && settings.problems().is_empty();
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
            instance_provider: is_instance_working.then(|| InstanceProviderBody {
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
                    && self.can_decrypt(user, own_key, &fields.provider) =>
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

    /// Why the key rests although the admin allows own keys.
    fn rest_reason_in_list(
        &self,
        user: &User,
        own_key: &StoredOwnKey,
        providers: &[ListedProvider],
    ) -> Option<RestReason> {
        let provider = providers
            .iter()
            .find(|provider| provider.id == own_key.provider_id);
        match provider {
            None => Some(RestReason::AddressGone),
            Some(provider) if !self.can_decrypt(user, own_key, provider) => {
                Some(RestReason::KeyRequired)
            }
            Some(_) => None,
        }
    }

    fn can_decrypt(&self, user: &User, own_key: &StoredOwnKey, provider: &ListedProvider) -> bool {
        provider
            .server
            .decrypt_key(
                KeyHolder::Person(&user.id),
                &own_key.encrypted_key,
                &self.instance_key,
            )
            .is_some()
    }

    fn audit_source<'a>(&self, user: &'a User, client_address: IpAddr) -> AuditSource<'a> {
        AuditSource::by_user(&user.id, self.clock.now()).from_address(client_address)
    }
}
