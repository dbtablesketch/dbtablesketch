//! The rules of the email settings (SV-11.1 to SV-11.3): only the instance admin reads or changes
//! them, what the environment sets cannot be changed, the password is stored encrypted and is never
//! used for another server than the one it was entered for.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;

use super::dto::{EmailSettingsBody, EmailSettingsChanges, EmailSettingsRequest};
use super::settings::{
    EMAIL_SETTINGS_KEY, EmailProblem, EmailSettings, GivenEmailSettings, StoredEmailSettings,
};
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::Clock;
use crate::features::instance::repository::InstanceSettingsRepository;
use crate::features::instance::service::require_admin;
use crate::infrastructure::instance_key::InstanceKey;
use crate::state::AppState;

/// Reads and saves the email settings, with the ports it needs.
#[derive(Clone)]
pub struct EmailSettingsService {
    instance_settings: Arc<dyn InstanceSettingsRepository>,
    clock: Arc<dyn Clock>,
    instance_key: InstanceKey,
    given: Arc<GivenEmailSettings>,
    has_public_url: bool,
}

impl FromRef<AppState> for EmailSettingsService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            instance_settings: state.instance_settings.clone(),
            clock: state.clock.clone(),
            instance_key: state.instance_key.clone(),
            given: state.given_email_settings.clone(),
            has_public_url: state.public_url.is_some(),
        }
    }
}

impl EmailSettingsService {
    /// The settings to send with, `None` while email is off or something keeps it from working.
    pub async fn working_settings(&self) -> Result<Option<EmailSettings>, AppError> {
        let settings = self.settings_in_use(&self.stored_settings().await?);
        let is_working = settings.enabled && settings.problems(self.has_public_url).is_empty();
        Ok(is_working.then_some(settings))
    }

    /// The saved settings to send the test mail with, for the instance admin only, or why they
    /// cannot work (SV-11.4).
    pub async fn settings_for_test(&self, admin: &User) -> Result<EmailSettings, AppError> {
        require_admin(admin)?;
        let settings = self.settings_in_use(&self.stored_settings().await?);
        if !settings.enabled {
            return Err(AppError::EmailOff);
        }
        match refusal_of(&settings.problems(self.has_public_url)) {
            Some(refusal) => Err(refusal),
            None => Ok(settings),
        }
    }

    /// What keeps email from working although it is turned on.
    pub async fn problem(&self) -> Result<Option<EmailProblem>, AppError> {
        let settings = self.settings_in_use(&self.stored_settings().await?);
        Ok(self.problem_of(&settings))
    }

    /// The email settings, for the instance admin only (SV-11.1).
    pub async fn read_for_admin(&self, user: &User) -> Result<EmailSettingsBody, AppError> {
        require_admin(user)?;
        Ok(self.settings_body(&self.stored_settings().await?))
    }

    /// Saves the changed fields for the instance admin and answers the settings after the save. A
    /// refused change saves nothing.
    pub async fn save(
        &self,
        admin: &User,
        request: EmailSettingsRequest,
        client_address: IpAddr,
    ) -> Result<EmailSettingsBody, AppError> {
        require_admin(admin)?;
        let mut refused_names = self.given.field_names();
        refused_names.retain(|name| request.contains_key(*name));
        if !refused_names.is_empty() {
            return Err(AppError::SetByEnvironment {
                field_names: refused_names,
            });
        }
        let changes =
            EmailSettingsChanges::from_request(&request).map_err(AppError::InvalidFields)?;
        let stored = self.stored_settings().await?;
        if request.is_empty() {
            return Ok(self.settings_body(&stored));
        }
        let changed = self.changed_settings(&stored, &changes)?;
        let value_text = serde_json::to_string(&changed).map_err(AppError::internal)?;
        let settings_after = self.settings_in_use(&changed);
        let audit_source =
            AuditSource::by_user(&admin.id, self.clock.now()).from_address(client_address);
        self.instance_settings
            .save(
                vec![(EMAIL_SETTINGS_KEY.to_owned(), value_text)],
                &|stored_rows| {
                    self.settings_in_use(&stored_email_settings(stored_rows))
                        .changes_to(&settings_after)
                },
                audit_source,
            )
            .await?;
        Ok(self.settings_body(&changed))
    }

    /// The stored settings with the changes, or why they are refused.
    fn changed_settings(
        &self,
        stored: &StoredEmailSettings,
        changes: &EmailSettingsChanges,
    ) -> Result<StoredEmailSettings, AppError> {
        let mut changed = stored.clone();
        changes.apply_without_password(&mut changed);
        let before = self.settings_in_use(stored);
        let without_new_password = self.settings_in_use(&changed);
        let is_sign_in_checked = without_new_password.enabled || changes.changes_sign_in();
        if is_sign_in_checked && without_new_password.is_sign_in_insecure() {
            return Err(AppError::InsecureSignIn);
        }
        let server = &without_new_password.server;
        match &changes.password {
            Some(Some(password)) => {
                let encrypted_password = server
                    .encrypt_password(password, &self.instance_key)
                    .map_err(AppError::internal)?;
                changed.encrypted_password = Some(encrypted_password);
            }
            Some(None) => changed.encrypted_password = None,
            // Without a username there is no signing in, so nothing to keep a password for.
            None if without_new_password.username.is_empty() => changed.encrypted_password = None,
            None if changed.encrypted_password.is_some() && *server != before.server => {
                return Err(AppError::EmailPasswordRequired);
            }
            None => {}
        }

        let after = self.settings_in_use(&changed);
        let mut problems = after.problems(self.has_public_url);
        if !after.enabled {
            // Settings that are not in use may be incomplete, but a new password needs its username.
            problems.retain(|problem| *problem == EmailProblem::UsernameRequired);
        }
        match refusal_of(&problems) {
            Some(refusal) => Err(refusal),
            None => Ok(changed),
        }
    }

    /// The stored settings, or those of a new instance when there are none or this version cannot
    /// read them.
    async fn stored_settings(&self) -> Result<StoredEmailSettings, AppError> {
        Ok(stored_email_settings(
            &self.instance_settings.read_all().await?,
        ))
    }

    fn settings_in_use(&self, stored: &StoredEmailSettings) -> EmailSettings {
        EmailSettings::new(&self.given, stored, &self.instance_key)
    }

    fn problem_of(&self, settings: &EmailSettings) -> Option<EmailProblem> {
        if !settings.enabled {
            return None;
        }
        settings.problems(self.has_public_url).into_iter().next()
    }

    fn settings_body(&self, stored: &StoredEmailSettings) -> EmailSettingsBody {
        let settings = self.settings_in_use(stored);
        let problem = self.problem_of(&settings);
        EmailSettingsBody::new(
            settings,
            problem,
            self.has_public_url,
            self.given.field_names(),
        )
    }
}

/// The email settings among the stored rows, those of a new instance when there are none or this
/// version cannot read them.
fn stored_email_settings(stored_rows: &[(String, String)]) -> StoredEmailSettings {
    stored_rows
        .iter()
        .find(|(key, _)| key == EMAIL_SETTINGS_KEY)
        .and_then(|(_, value_text)| serde_json::from_str(value_text).ok())
        .unwrap_or_default()
}

/// The answer to settings with these problems, `None` without one: every field left empty at once,
/// else the first of the others.
fn refusal_of(problems: &[EmailProblem]) -> Option<AppError> {
    let field_errors: Vec<_> = problems
        .iter()
        .filter_map(|problem| problem.field_error())
        .collect();
    if !field_errors.is_empty() {
        return Some(AppError::InvalidFields(field_errors));
    }
    problems.iter().find_map(|problem| match problem {
        EmailProblem::InsecureSignIn => Some(AppError::InsecureSignIn),
        EmailProblem::PasswordRequired => Some(AppError::EmailPasswordRequired),
        EmailProblem::PublicUrlRequired => Some(AppError::PublicUrlRequired),
        EmailProblem::HostRequired
        | EmailProblem::SenderAddressRequired
        | EmailProblem::UsernameRequired => None,
    })
}
