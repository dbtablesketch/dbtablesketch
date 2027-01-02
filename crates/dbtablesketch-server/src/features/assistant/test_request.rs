//! The test request of the admin (AI-11.1) and of a person with their own key (AI-13.8): one request as
//! long as a real one, to find out before anybody else whether a provider will do. A random word stands
//! at its very beginning, and the model is asked to call a tool with it: a model that cannot call tools
//! fails, and so does one whose server drops the beginning of a request that is too long for it, which
//! it does without an error.

use std::sync::Arc;
use std::time::Duration;

use axum::extract::FromRef;
use dbtablesketch_core::export::LONGEST_AGENT_TEXT;
use futures_util::StreamExt;
use serde_json::{Value, json};
use tokio::time::timeout;

use super::failure::AssistantFailure;
use super::open_answers::OpenAnswers;
use super::own_keys::service::OwnKeyService;
use super::provider::{
    AnswerEnd, AnswerEvent, AskedProvider, AssistantMessage, AssistantProvider, AssistantRequest,
    AssistantTool, FailureKind, ProviderFailure, ToolCall,
};
use super::service::AssistantSettingsService;
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::api::reference::SCHEMA_PATCH_CONTRACT;
use crate::state::AppState;

/// How long the whole test may take.
const TEST_TIME_LIMIT: Duration = Duration::from_secs(120);

/// What stands before the word, at the very beginning of the request.
pub const WORD_SENTENCE: &str = "The word of this test is ";

/// The tool the model is asked to call.
pub const TEST_TOOL: &str = "confirm_word";

/// How many syllables the word has.
const WORD_SYLLABLES: usize = 5;

/// Where a test request failed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TestStep {
    /// No connection, or what answers there is no provider of this kind.
    Connect,
    /// The certificate or the handshake was refused.
    Tls,
    /// The key was refused, or the account behind it has no credit.
    SignIn,
    /// The provider or the model gave no answer.
    Model,
    /// The model did not call the tool.
    Tools,
    /// The model reads less than it is sent.
    Context,
}

impl TestStep {
    /// The name in the API.
    pub fn name(self) -> &'static str {
        match self {
            Self::Connect => "connect",
            Self::Tls => "tls",
            Self::SignIn => "sign_in",
            Self::Model => "model",
            Self::Tools => "tools",
            Self::Context => "context",
        }
    }
}

/// A test request that failed, with nothing of the provider's text.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FailedTest {
    /// Where it failed.
    pub step: TestStep,
    /// What went wrong and what the admin can do.
    pub message: &'static str,
    /// The provider's HTTP status, when it gave one.
    pub status: Option<u16>,
    /// The provider's error code, when it gave one.
    pub provider_code: Option<String>,
}

impl FailedTest {
    fn at(step: TestStep, message: &'static str) -> Self {
        Self {
            step,
            message,
            status: None,
            provider_code: None,
        }
    }

    /// The provider answered with an error or not at all. `has_begun` says whether its answer had begun.
    fn of_provider(failure: ProviderFailure, has_begun: bool) -> Self {
        let (step, message) = match failure.kind {
            FailureKind::NotConnected => (
                TestStep::Connect,
                "This server could not connect to the provider. Check the address, and whether this \
                 server may reach it.",
            ),
            FailureKind::Redirected => (
                TestStep::Connect,
                "The provider points to another address, which is not followed. Enter the address it \
                 moved to.",
            ),
            FailureKind::NotUnderstood => (
                TestStep::Connect,
                "What answers at this address does not speak this kind of API. Check the kind and the \
                 address.",
            ),
            FailureKind::BrokenOff if !has_begun => (
                TestStep::Connect,
                "The connection was closed without an answer. Check the address, and whether it begins \
                 with https.",
            ),
            FailureKind::BrokenOff => (
                TestStep::Model,
                "The connection ended in the middle of the answer. Try again.",
            ),
            FailureKind::TlsRefused => (
                TestStep::Tls,
                "There is no secure connection to the provider: its certificate is not trusted or is \
                 for another host, or the address needs http.",
            ),
            FailureKind::TimedOut => TIMED_OUT,
            FailureKind::Refused => refused(&failure),
        };
        Self {
            step,
            message,
            status: failure.status,
            provider_code: failure.code,
        }
    }

    // No `From`: a second one for `AppError` would make `?` ambiguous in closures elsewhere.
    fn into_error(self) -> AppError {
        AppError::AssistantTestFailed {
            step: self.step.name(),
            message: self.message,
            status: self.status,
            provider_code: self.provider_code,
        }
    }
}

const TIMED_OUT: (TestStep, &str) = (
    TestStep::Model,
    "The model did not finish within 120 seconds. It may still be loading: try again, or choose a \
     faster one.",
);

/// The step and the sentence of an error the provider answered with.
fn refused(failure: &ProviderFailure) -> (TestStep, &'static str) {
    match AssistantFailure::of(failure) {
        AssistantFailure::KeyRefused => (
            TestStep::SignIn,
            "The provider refused the key, or asks for one. Enter a key that may use this model.",
        ),
        AssistantFailure::OutOfCredit => (
            TestStep::SignIn,
            "The key works, but the account at the provider is out of credit or at its limit.",
        ),
        AssistantFailure::ModelMissing => (
            TestStep::Model,
            "The provider has no such model, or nothing at this address. Check the model, and whether \
             the address ends as the provider says, usually in /v1.",
        ),
        AssistantFailure::RequestRefused if is_too_long(failure) => (
            TestStep::Context,
            "The request is longer than this model reads. Choose a model with a longer context, or give \
             it one on your server.",
        ),
        AssistantFailure::RequestRefused => (
            TestStep::Model,
            "The provider did not take the request. The model may not know tools, or not take this \
             longest answer or reasoning effort.",
        ),
        AssistantFailure::Timeout => TIMED_OUT,
        // An error nobody knows is `Busy`, and the last two are no refusal.
        AssistantFailure::Busy | AssistantFailure::Declined | AssistantFailure::Unreachable => (
            TestStep::Model,
            "The provider is busy or has an error of its own. Try again in a few minutes.",
        ),
    }
}

/// Whether the provider says that it is the length it refuses.
fn is_too_long(failure: &ProviderFailure) -> bool {
    failure.status == Some(413)
        || matches!(
            failure.code.as_deref(),
            Some("context_length_exceeded" | "request_too_large")
        )
}

/// Sends the test request, with the settings and the port it needs.
#[derive(Clone)]
pub struct TestRequestService {
    assistant_settings: AssistantSettingsService,
    own_keys: OwnKeyService,
    assistant_provider: Arc<dyn AssistantProvider>,
    open_answers: Arc<OpenAnswers>,
}

impl FromRef<AppState> for TestRequestService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            assistant_settings: AssistantSettingsService::from_ref(state),
            own_keys: OwnKeyService::from_ref(state),
            assistant_provider: state.assistant_provider.clone(),
            open_answers: state.open_answers.clone(),
        }
    }
}

impl TestRequestService {
    /// Tests the saved settings for the instance admin and answers the model that passed.
    pub async fn send(&self, admin: &User) -> Result<String, AppError> {
        let provider = self.assistant_settings.provider_for_test(admin).await?;
        test_provider(self.assistant_provider.as_ref(), &provider, TEST_TIME_LIMIT).await?;
        Ok(provider.model)
    }

    /// Tests the person's own key and answers the model that passed (AI-13.8). It takes a place among
    /// the open answers, since everybody with an account can send one: one at a time for a person, and
    /// never more connections than answers.
    pub async fn send_with_own_key(&self, user: &User) -> Result<String, AppError> {
        let provider = self.own_keys.provider_for_test(&user.id).await?;
        let _place = self.open_answers.take_place(&user.id)?;
        test_provider(self.assistant_provider.as_ref(), &provider, TEST_TIME_LIMIT).await?;
        Ok(provider.model)
    }
}

/// Sends one test request to this provider, whoever's it is, and answers where it failed. It is given up
/// after the time limit.
pub async fn test_provider(
    assistant_provider: &dyn AssistantProvider,
    provider: &AskedProvider,
    time_limit: Duration,
) -> Result<(), AppError> {
    let word = random_word()?;
    let request = test_request(&word);
    let test = ask_for_word(assistant_provider, provider, &request, &word);
    let (step, message) = TIMED_OUT;
    timeout(time_limit, test)
        .await
        .unwrap_or_else(|_| Err(FailedTest::at(step, message)))
        .map_err(FailedTest::into_error)
}

async fn ask_for_word(
    assistant_provider: &dyn AssistantProvider,
    provider: &AskedProvider,
    request: &AssistantRequest,
    word: &str,
) -> Result<(), FailedTest> {
    let mut answer = assistant_provider
        .ask(provider, request)
        .await
        .map_err(|failure| FailedTest::of_provider(failure, false))?;
    while let Some(event) = answer.next().await {
        match event.map_err(|failure| FailedTest::of_provider(failure, true))? {
            // The rest of the answer says nothing more about the provider.
            AnswerEvent::ToolCall(call) => return check_call(&call, word),
            AnswerEvent::Ended(AnswerEnd::CutOff) => {
                return Err(FailedTest::at(
                    TestStep::Tools,
                    "The answer reached its longest length before the model called the tool. Allow \
                     longer answers, or choose another model.",
                ));
            }
            AnswerEvent::Ended(AnswerEnd::Declined) => {
                return Err(FailedTest::at(
                    TestStep::Model,
                    "The model refused to answer. Choose another one.",
                ));
            }
            AnswerEvent::Text(_)
            | AnswerEvent::Turn(_)
            | AnswerEvent::Usage(_)
            | AnswerEvent::Ended(_) => {}
        }
    }
    Err(FailedTest::at(
        TestStep::Tools,
        "The model answered but did not call the tool it was given. Choose a model that can call tools.",
    ))
}

/// Whether the model called the tool with the word it read.
fn check_call(call: &ToolCall, word: &str) -> Result<(), FailedTest> {
    let arguments: Value = serde_json::from_str(&call.arguments).unwrap_or_default();
    let called_word = arguments.get("word").and_then(Value::as_str);
    match called_word {
        Some(called_word) if call.name == TEST_TOOL => {
            if called_word.trim().eq_ignore_ascii_case(word) {
                Ok(())
            } else {
                Err(FailedTest::at(
                    TestStep::Context,
                    "The model did not know the word at the beginning of the request, so it reads less \
                     than it is sent. Give it a longer context on your server, or choose another model.",
                ))
            }
        }
        _ => Err(FailedTest::at(
            TestStep::Tools,
            "The model called a tool, but not the way it was told to. Choose a model that is better at \
             calling tools.",
        )),
    }
}

/// The request, with the word once at its beginning and nowhere else.
fn test_request(word: &str) -> AssistantRequest {
    let instructions = format!(
        "{WORD_SENTENCE}{word}.\n\nThis request tests whether you read all of it and can call a tool. \
         What follows is only there for its length: the contract for changes to a database diagram, \
         then the tables of a diagram.\n\n{SCHEMA_PATCH_CONTRACT}"
    );
    let question = format!(
        "{}\nCall the tool {TEST_TOOL} now with the word that the very first sentence of this request \
         names, and write nothing else. If you cannot see that sentence, call the tool with the word \
         unknown.",
        example_schema()
    );
    AssistantRequest {
        instructions,
        messages: vec![AssistantMessage::Person(question)],
        tools: vec![AssistantTool {
            name: TEST_TOOL.to_owned(),
            description: "Confirms the word that the first sentence of the request names."
                .to_owned(),
            argument_schema: json!({
                "type": "object",
                "properties": {"word": {"type": "string", "description": "The word."}},
                "required": ["word"],
                "additionalProperties": false,
            }),
        }],
    }
}

/// Tables as long as the longest schema a question holds.
fn example_schema() -> String {
    let mut schema = String::with_capacity(LONGEST_AGENT_TEXT);
    for table_number in 1.. {
        let table = format!(
            "## table_{table_number}\n\n| Column | Type | Rules |\n| --- | --- | --- |\n\
             | id | bigint | primary key |\n| name | varchar(200) | not null |\n\
             | parent_id | bigint | references table_{table_number}.id |\n\
             | created_at | timestamp | not null |\n\n"
        );
        if schema.len() + table.len() > LONGEST_AGENT_TEXT {
            break;
        }
        schema.push_str(&table);
    }
    schema
}

/// A word nobody can guess, of syllables, since a model copies those better than random letters.
fn random_word() -> Result<String, AppError> {
    const CONSONANTS: &[u8] = b"bdfgklmnprstvz";
    const VOWELS: &[u8] = b"aeiou";
    let mut random_bytes = [0; WORD_SYLLABLES * 2];
    getrandom::fill(&mut random_bytes)
        .map_err(|_| AppError::internal("the operating system gave no random bytes"))?;
    let letter_of =
        |letters: &[u8], byte: u8| char::from(letters[usize::from(byte) % letters.len()]);
    Ok(random_bytes
        .as_chunks::<2>()
        .0
        .iter()
        .flat_map(|[first, second]| [letter_of(CONSONANTS, *first), letter_of(VOWELS, *second)])
        .collect())
}

#[cfg(test)]
mod tests {
    use async_trait::async_trait;
    use futures_util::stream::unfold;
    use tokio::time::sleep;

    use super::*;
    use crate::features::assistant::provider::AnswerStream;
    use crate::features::assistant::settings::ProviderServer;

    /// Writes a word every few milliseconds and never ends, so that it is never silent for long.
    struct EndlessProvider;

    #[async_trait]
    impl AssistantProvider for EndlessProvider {
        async fn ask(
            &self,
            _provider: &AskedProvider,
            _request: &AssistantRequest,
        ) -> Result<AnswerStream, ProviderFailure> {
            Ok(Box::pin(unfold((), |()| async {
                sleep(Duration::from_millis(5)).await;
                let text = AnswerEvent::Text("still ".to_owned());
                Some((Ok::<_, ProviderFailure>(text), ()))
            })))
        }
    }

    // AC: AI-11.1
    #[tokio::test]
    async fn ai_11_1_a_test_is_given_up_after_its_time_although_the_model_still_writes() {
        let provider = AskedProvider {
            server: ProviderServer::default(),
            model: "example-model".to_owned(),
            provider_key: None,
            max_answer_tokens: 16_000,
            reasoning_effort: String::new(),
        };
        assert_eq!(TEST_TIME_LIMIT.as_secs(), 120);

        let failure = test_provider(&EndlessProvider, &provider, Duration::from_millis(100)).await;

        assert!(matches!(
            failure,
            Err(AppError::AssistantTestFailed { step: "model", .. })
        ));
    }

    // AC: AI-11.1
    #[test]
    fn ai_11_1_the_word_stands_once_at_the_beginning_of_a_request_as_long_as_a_real_one() {
        let word = random_word().expect("the system gives random bytes");
        assert_eq!(word.len(), WORD_SYLLABLES * 2);
        assert_ne!(word, random_word().expect("the system gives random bytes"));

        let request = test_request(&word);

        assert!(
            request
                .instructions
                .starts_with(&format!("{WORD_SENTENCE}{word}."))
        );
        assert_eq!(request.instructions.matches(&word).count(), 1);
        assert!(request.instructions.len() > SCHEMA_PATCH_CONTRACT.len());
        let [AssistantMessage::Person(question)] = request.messages.as_slice() else {
            panic!("one message of a person");
        };
        assert!(!question.contains(&word));
        assert!(question.len() > LONGEST_AGENT_TEXT - 300);
    }
}
