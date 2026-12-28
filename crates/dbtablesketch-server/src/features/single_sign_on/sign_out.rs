//! Signing out at the provider too (TM-08.9). The session here has ended by then, and nobody is sent
//! there unasked: that session belongs to the person's other apps as well.

use std::sync::Arc;
use std::time::Duration;

use axum::extract::FromRef;
use serde::Serialize;

use super::provider::OpenIdProvider;
use super::settings_service::SingleSignOnSettingsService;
use crate::features::auth::clock::Clock;
use crate::state::AppState;

/// How long signing out here waits for a provider whose discovery document has to be read again.
const SIGN_OUT_PATIENCE: Duration = Duration::from_secs(2);

/// Where somebody can sign out of the provider.
#[derive(Debug, Serialize)]
pub struct ProviderSignOut {
    /// The provider's name for people.
    pub provider_name: String,
    /// The address to open. It names this server's client id and no page to come back to: an admin who
    /// did not register one there would have the provider refuse the whole sign-out.
    pub address: String,
}

/// Finds that address, with the ports it needs.
#[derive(Clone)]
pub struct ProviderSignOutService {
    settings: SingleSignOnSettingsService,
    openid_provider: Arc<dyn OpenIdProvider>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for ProviderSignOutService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            settings: SingleSignOnSettingsService::from_ref(state),
            openid_provider: state.openid_provider.clone(),
            clock: state.clock.clone(),
        }
    }
}

impl ProviderSignOutService {
    /// The address, `None` without a provider, for one that has none and for one that does not answer
    /// soon. Nothing that goes wrong here may fail a sign-out, which is done by now.
    pub async fn find(&self) -> Option<ProviderSignOut> {
        let settings = match self.settings.working_settings().await {
            Ok(settings) => settings?,
            Err(error) => {
                tracing::error!(%error, "the single sign-on settings could not be read");
                return None;
            }
        };
        let client = &settings.client;
        let address = self.openid_provider.sign_out_address(
            &client.issuer,
            &client.client_id,
            self.clock.now(),
        );
        let address = tokio::time::timeout(SIGN_OUT_PATIENCE, address)
            .await
            .ok()?
            .ok()??;
        Some(ProviderSignOut {
            provider_name: settings.provider_name().to_owned(),
            address,
        })
    }
}
