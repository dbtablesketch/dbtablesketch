//! An assistant's provider without a network: its model reads all of a test request and calls the tool
//! with the word (AI-11.1). Without that tool it answers any question with a sentence.

use async_trait::async_trait;
use dbtablesketch_server::features::assistant::provider::{
    AnswerEnd, AnswerEvent, AnswerStream, AskedProvider, AssistantProvider, AssistantRequest,
    ProviderFailure, ToolCall,
};
use dbtablesketch_server::features::assistant::test_request::{TEST_TOOL, WORD_SENTENCE};
use futures_util::stream::iter;
use serde_json::json;

pub struct WordReadingProvider;

#[async_trait]
impl AssistantProvider for WordReadingProvider {
    async fn ask(
        &self,
        _provider: &AskedProvider,
        request: &AssistantRequest,
    ) -> Result<AnswerStream, ProviderFailure> {
        if request.tools.iter().all(|tool| tool.name != TEST_TOOL) {
            return Ok(Box::pin(iter([
                Ok::<_, ProviderFailure>(AnswerEvent::Text("There are seven tables.".to_owned())),
                Ok(AnswerEvent::Ended(AnswerEnd::Finished)),
            ])));
        }
        let call = ToolCall {
            id: "call_1".to_owned(),
            name: TEST_TOOL.to_owned(),
            arguments: json!({"word": word_in(&request.instructions)}).to_string(),
        };
        Ok(Box::pin(iter([
            Ok::<_, ProviderFailure>(AnswerEvent::ToolCall(call)),
            Ok(AnswerEvent::Ended(AnswerEnd::ToolsCalled)),
        ])))
    }
}

/// The word of the test in this text, empty when the text has none.
pub fn word_in(text: &str) -> String {
    text.split_once(WORD_SENTENCE)
        .and_then(|(_, rest)| rest.split_once('.'))
        .map(|(word, _)| word.to_owned())
        .unwrap_or_default()
}
