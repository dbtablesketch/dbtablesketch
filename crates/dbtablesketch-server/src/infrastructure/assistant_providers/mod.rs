//! The adapters of the assistant's provider port, one for each kind of API (AI-11, decision D32), on
//! one HTTP client, one reader of event streams and one way to put an answer together.

use async_trait::async_trait;

use self::anthropic::AnthropicProvider;
use self::http_client::ProviderHttpClient;
use self::openai_compatible::OpenaiCompatibleProvider;
use crate::features::assistant::provider::{
    AnswerStream, AskedProvider, AssistantProvider, AssistantRequest, ProviderFailure,
};
use crate::features::assistant::settings::ProviderKind;

pub mod anthropic;
mod coming_answer;
mod event_stream;
pub mod http_client;
pub mod openai_compatible;

/// Asks each provider in the API it speaks.
pub struct ProviderOfEachKind {
    openai_compatible: OpenaiCompatibleProvider,
    anthropic: AnthropicProvider,
}

impl ProviderOfEachKind {
    /// Every adapter on this client.
    pub fn new(http_client: ProviderHttpClient) -> Self {
        Self {
            openai_compatible: OpenaiCompatibleProvider::new(http_client.clone()),
            anthropic: AnthropicProvider::new(http_client),
        }
    }
}

#[async_trait]
impl AssistantProvider for ProviderOfEachKind {
    async fn ask(
        &self,
        provider: &AskedProvider,
        request: &AssistantRequest,
    ) -> Result<AnswerStream, ProviderFailure> {
        match provider.server.kind {
            ProviderKind::OpenaiCompatible => self.openai_compatible.ask(provider, request).await,
            ProviderKind::Anthropic => self.anthropic.ask(provider, request).await,
        }
    }
}
