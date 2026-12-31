//! The rules of the assistant's settings (AI-01.1 to AI-01.3): only the instance admin reads or changes
//! them, what the environment sets cannot be changed, the key is stored encrypted and is never used for
//! another provider than the one it was entered for.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;

use super::dto::{
    AssistantSettingsBody, AssistantSettingsChanges, AssistantSettingsRequest, SavedAddress,
    own_key_addresses_error,
};
use super::failure::{AssistantFailure, LastFailure};
use super::own_keys::provider_list::{ListedProvider, can_be_listed};
use super::own_keys::repository::OwnKeyRepository;
use super::provider::AskedProvider;
use super::repository::AssistantSettingsRepository;
use super::settings::{
    AssistantProblem, AssistantSettings, GivenAssistantSettings, KeyHolder, StoredAssistantSettings,
};
use super::usage::UsageService;
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::instance::service::require_admin;
use crate::infrastructure::instance_key::InstanceKey;
use crate::state::AppState;

/// Reads and saves the assistant's settings, with the ports it needs.
#[derive(Clone)]
pub struct AssistantSettingsService {
    assistant_settings: Arc<dyn AssistantSettingsRepository>,
    usage: UsageService,
    own_keys: Arc<dyn OwnKeyRepository>,
    clock: Arc<dyn Clock>,
    instance_key: InstanceKey,
    given: Arc<GivenAssistantSettings>,
}

impl FromRef<AppState> for AssistantSettingsService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            assistant_settings: state.assistant_settings.clone(),
            usage: UsageService::from_ref(state),
            own_keys: state.own_keys.clone(),
            clock: state.clock.clone(),
            instance_key: state.instance_key.clone(),
            given: state.given_assistant_settings.clone(),
        }
    }
}

impl AssistantSettingsService {
    /// The settings in use, whether or not they work.
    pub async fn settings_now(&self) -> Result<AssistantSettings, AppError> {
        Ok(self.settings_in_use(&self.assistant_settings.read_settings().await?))
    }

    /// The settings to ask the provider with, `None` while the assistant is off or something keeps it
    /// from working, which counts as off.
    pub async fn working_settings(&self) -> Result<Option<AssistantSettings>, AppError> {
        let settings = self.settings_in_use(&self.assistant_settings.read_settings().await?);
        let is_working = settings.is_on && settings.problems().is_empty();
        Ok(is_working.then_some(settings))
    }

    /// The provider of the saved settings for a test request, also while the assistant is off (AI-11.1),
    /// for the instance admin only. Settings that cannot work are refused as a save refuses them.
    pub async fn provider_for_test(&self, admin: &User) -> Result<AskedProvider, AppError> {
        require_admin(admin)?;
        let settings = self.settings_in_use(&self.assistant_settings.read_settings().await?);
        if let Some(refusal) = refusal_of(&settings.problems()) {
            return Err(refusal);
        }
        AskedProvider::of_instance(&settings).ok_or(AppError::AssistantKeyRequired)
    }

    /// What keeps the assistant from working although it is turned on.
    pub async fn problem(&self) -> Result<Option<AssistantProblem>, AppError> {
        let stored = self.assistant_settings.read_settings().await?;
        Ok(self.settings_in_use(&stored).problem_while_on())
    }

    /// The assistant's settings, for the instance admin only (AI-01.1).
    pub async fn read_for_admin(&self, user: &User) -> Result<AssistantSettingsBody, AppError> {
        require_admin(user)?;
        let stored = self.assistant_settings.read_settings().await?;
        self.settings_body(&stored).await
    }

    /// Saves the changed fields for the instance admin and answers the settings after the save. A
    /// refused change saves nothing.
    pub async fn save(
        &self,
        admin: &User,
        request: AssistantSettingsRequest,
        client_address: IpAddr,
    ) -> Result<AssistantSettingsBody, AppError> {
        require_admin(admin)?;
        let mut refused_names = self.given.field_names();
        refused_names.retain(|name| request.contains_key(*name));
        if !refused_names.is_empty() {
            return Err(AppError::SetByEnvironment {
                field_names: refused_names,
            });
        }
        let changes =
            AssistantSettingsChanges::from_request(&request).map_err(AppError::InvalidFields)?;
        let stored = self.assistant_settings.read_settings().await?;
        if request.is_empty() {
            return self.settings_body(&stored).await;
        }
        // People's own keys work without the instance's provider, so nothing it lacks refuses these.
        let is_about_provider = request.keys().any(|name| !name.starts_with("own_key"));
        let changed = self.changed_settings(&stored, &changes, is_about_provider)?;
        let settings_after = self.settings_in_use(&changed);
        let audit_source =
            AuditSource::by_user(&admin.id, self.clock.now()).from_address(client_address);
        self.assistant_settings
            .save_settings(
                &changed,
                &|stored| self.settings_in_use(stored).changes_to(&settings_after),
                audit_source,
            )
            .await?;
        self.settings_body(&changed).await
    }

    /// Keeps the failure of a question for the admin (AI-11.3), with the provider's status when it gave
    /// one and never with a text.
    pub async fn keep_failure(
        &self,
        failure: AssistantFailure,
        status: Option<u16>,
    ) -> Result<(), AppError> {
        let last_failure = LastFailure {
            at: self.clock.now(),
            status,
            failure,
        };
        self.assistant_settings
            .store_last_failure(last_failure)
            .await
    }

    /// The stored settings with the changes, or why they are refused.
    fn changed_settings(
        &self,
        stored: &StoredAssistantSettings,
        changes: &AssistantSettingsChanges,
        is_about_provider: bool,
    ) -> Result<StoredAssistantSettings, AppError> {
        let mut changed = stored.clone();
        changes.apply_without_key(&mut changed);
        if let Some(addresses) = &changes.own_key_addresses {
            changed.own_key_addresses = self.listed_addresses(addresses, stored)?;
        }
        let server = self.settings_in_use(&changed).server;
        match &changes.provider_key {
            Some(Some(provider_key)) => {
                let encrypted_key = server
                    .encrypt_key(KeyHolder::Instance, provider_key, &self.instance_key)
                    .map_err(AppError::internal)?;
                changed.encrypted_key = Some(encrypted_key);
            }
            Some(None) => changed.encrypted_key = None,
            None if changed.encrypted_key.is_some()
                && server != self.settings_in_use(stored).server =>
            {
                return Err(AppError::AssistantKeyRequired);
            }
            None => {}
        }

        let after = self.settings_in_use(&changed);
        // Settings that are not in use may be incomplete.
        if is_about_provider
            && after.is_on
            && let Some(refusal) = refusal_of(&after.problems())
        {
            return Err(refusal);
        }
        Ok(changed)
    }

    /// The saved list with the ids the addresses had, and new ones for those that are new. An id nobody
    /// gave out is refused, since people's keys are found by it.
    fn listed_addresses(
        &self,
        addresses: &[SavedAddress],
        stored: &StoredAssistantSettings,
    ) -> Result<Vec<ListedProvider>, AppError> {
        let listed: Vec<_> = addresses
            .iter()
            .map(|address| ListedProvider {
                id: address
                    .id
                    .clone()
                    .unwrap_or_else(|| uuid_v7_at(self.clock.now())),
                name: address.name.clone(),
                server: address.server.clone(),
            })
            .collect();
        let has_known_ids = addresses.iter().flat_map(|address| &address.id).all(|id| {
            stored
                .own_key_addresses
                .iter()
                .any(|stored_address| stored_address.id == *id)
        });
        let can_be_saved = has_known_ids
            && can_be_listed(listed.iter().map(|address| address.id.as_str()))
            && can_be_listed(listed.iter().map(|address| address.name.as_str()));
        if can_be_saved {
            Ok(listed)
        } else {
            Err(AppError::InvalidFields(vec![own_key_addresses_error()]))
        }
    }

    fn settings_in_use(&self, stored: &StoredAssistantSettings) -> AssistantSettings {
        AssistantSettings::new(&self.given, stored, &self.instance_key)
    }

    async fn settings_body(
        &self,
        stored: &StoredAssistantSettings,
    ) -> Result<AssistantSettingsBody, AppError> {
        let last_failure = self.assistant_settings.read_last_failure().await?;
        AssistantSettingsBody::new(
            self.settings_in_use(stored),
            self.given.field_names(),
            last_failure,
            self.usage.recent_numbers().await?,
            &self.own_keys.count_people_by_provider().await?,
        )
    }
}

/// The answer to settings with these problems, `None` without one: every field left empty at once, else
/// the key.
fn refusal_of(problems: &[AssistantProblem]) -> Option<AppError> {
    let field_errors: Vec<_> = problems
        .iter()
        .filter_map(|problem| problem.field_error())
        .collect();
    if !field_errors.is_empty() {
        return Some(AppError::InvalidFields(field_errors));
    }
    problems
        .contains(&AssistantProblem::KeyRequired)
        .then_some(AppError::AssistantKeyRequired)
}
