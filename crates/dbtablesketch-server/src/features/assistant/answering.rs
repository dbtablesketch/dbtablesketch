//! One question of a person, from the browser and back (AI-01.5, AI-01.6, AI-11.4, AI-11.5): what is
//! refused before anything is sent, then the requests to the provider with the model's tools between
//! them, and what the browser is told meanwhile. Nothing of it is stored.

use std::borrow::Cow;
use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use axum::body::Bytes;
use axum::extract::FromRef;
use futures_util::{Stream, StreamExt};
use tokio::task::spawn_blocking;

use super::answer_events::{AnswerMessage, AnswerSender, answer_channel};
use super::dto::{QuestionRequest, ShownProviderBody};
use super::failure::AssistantFailure;
use super::open_answers::{AnswerPlace, OpenAnswers};
use super::own_keys::key_choice::{KeyChoice, KeyOwner, KeySituation};
use super::own_keys::service::OwnKeyService;
use super::provider::{
    AnswerEnd, AnswerEvent, AskedProvider, AssistantMessage, AssistantProvider, AssistantRequest,
    FailureKind, ProviderFailure, TokenUsage, ToolCall, ToolResult,
};
use super::question::{Question, request_for_question};
use super::schema_for_a_model::{AskedDiagram, RequestMark};
use super::service::AssistantSettingsService;
use super::tools::QuestionTools;
use super::usage::{AskedMessage, UsageService};
use crate::error::{AppError, FieldError};
use crate::features::access::level::AccessLevel;
use crate::features::access::service::AccessService;
use crate::features::auth::clock::{Clock, Timer};
use crate::features::auth::current_user::CurrentUser;
use crate::features::auth::session_service::SessionService;
use crate::features::diagram_making::import_places::ImportPlaces;
use crate::features::diagrams::repository::DiagramRepository;
use crate::features::diagrams::service::diagram_not_found;
use crate::state::AppState;

/// The most requests to the provider for one question (AI-11.5).
pub const MOST_REQUESTS: usize = 20;

/// How long a question may be answered (AI-11.5).
pub const LONGEST_ANSWERING: Duration = Duration::from_secs(10 * 60);

/// How often the browser gets a sign of life (AI-11.5).
pub const SIGN_OF_LIFE_BEAT: Duration = Duration::from_secs(15);

/// The longest wait a busy provider is given when it names one (AI-11.4).
pub const LONGEST_RETRY_AFTER: Duration = Duration::from_secs(20);

/// The wait when it names none, or a longer one.
pub const RETRY_PAUSE: Duration = Duration::from_secs(2);

/// What stands between the texts of two turns of the model.
const BETWEEN_TURNS: &str = "\n\n";

/// The answer to parts that came back and are refused, also when the diagram was changed meanwhile.
const SUGGESTION_DOES_NOT_FIT: FieldError = FieldError {
    field: Cow::Borrowed("suggested_ops"),
    code: "suggestion_does_not_fit",
    message: "The changes so far do not fit the diagram any more. Ask again without them.",
};

/// Where a person's questions go now.
pub enum AssistantNow {
    /// To this provider.
    Asks(ProviderNow),
    /// Nowhere, as if there were no assistant.
    Off {
        /// Whether the person could use one with a key of their own (AI-13.6).
        can_use_own_key: bool,
    },
}

/// Where a question goes now.
pub struct ProviderNow {
    /// The provider, with its bounds.
    pub provider: AskedProvider,
    /// Whose key it is asked with.
    pub key_owner: KeyOwner,
    /// How many messages a person has in a day there, `None` for no limit (AI-11.6).
    pub messages_per_day: Option<u32>,
    /// Whether the admin allows own keys, so that this person could choose between the two.
    pub are_own_keys_allowed: bool,
}

/// What a person is told before they ask.
pub struct ShownAssistant {
    /// The provider their questions go to, `None` when there is no assistant for them.
    pub provider: Option<ShownProviderBody>,
    /// Whether a key of their own would be used once they set one up (AI-13.6), or chose it (AI-13.4).
    pub can_use_own_key: bool,
}

/// A question that was read, with the diagram it is about.
struct PreparedQuestion {
    revision: i64,
    tools: QuestionTools,
    request: AssistantRequest,
}

/// Answers questions, with the ports it needs.
#[derive(Clone)]
pub struct AnsweringService {
    settings: AssistantSettingsService,
    own_keys: OwnKeyService,
    usage: UsageService,
    assistant_provider: Arc<dyn AssistantProvider>,
    access: AccessService,
    sessions: SessionService,
    diagrams: Arc<dyn DiagramRepository>,
    clock: Arc<dyn Clock>,
    timer: Arc<dyn Timer>,
    import_places: Arc<ImportPlaces>,
    /// The largest document the server stores (SV-05.8).
    max_diagram_bytes: usize,
    open_answers: Arc<OpenAnswers>,
}

impl FromRef<AppState> for AnsweringService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            settings: AssistantSettingsService::from_ref(state),
            own_keys: OwnKeyService::from_ref(state),
            usage: UsageService::from_ref(state),
            assistant_provider: state.assistant_provider.clone(),
            access: AccessService::from_ref(state),
            sessions: SessionService::from_ref(state),
            diagrams: state.diagrams.clone(),
            clock: state.clock.clone(),
            timer: state.timer.clone(),
            import_places: state.import_places.clone(),
            max_diagram_bytes: state.max_diagram_bytes,
            open_answers: state.open_answers.clone(),
        }
    }
}

impl AnsweringService {
    /// Where a question of this person goes now, and with whose key. Every question begins here, and
    /// nothing else chooses a key for one.
    pub async fn assistant_now(&self, user_id: &str) -> Result<AssistantNow, AppError> {
        let settings = self.settings.settings_now().await?;
        let own_key = self.own_keys.key_now(user_id, &settings).await?;
        let uses_instance = own_key
            .as_ref()
            .is_some_and(|own_key| own_key.uses_instance);
        let own_provider = own_key.and_then(|own_key| own_key.provider.ok());
        let instance_provider = settings
            .is_working()
            .then(|| AskedProvider::of_instance(&settings))
            .flatten();
        let choice = KeySituation {
            is_own_key_usable: own_provider.is_some(),
            uses_instance,
            is_instance_usable: instance_provider.is_some(),
            are_own_keys_allowed: settings.own_keys_allowed,
        }
        .choose();
        let (key_owner, provider, messages_per_day) = match choice {
            KeyChoice::Of(KeyOwner::Own) => (KeyOwner::Own, own_provider, None),
            KeyChoice::Of(KeyOwner::Instance) => (
                KeyOwner::Instance,
                instance_provider,
                settings.messages_per_day,
            ),
            KeyChoice::Nobody { can_use_own_key } => {
                return Ok(AssistantNow::Off { can_use_own_key });
            }
        };
        let provider = provider.ok_or_else(|| AppError::internal("the chosen key is not there"))?;
        Ok(AssistantNow::Asks(ProviderNow {
            provider,
            key_owner,
            messages_per_day,
            are_own_keys_allowed: settings.own_keys_allowed,
        }))
    }

    /// What this person is told before they ask: the provider, or whether they could use one with a key
    /// of their own.
    pub async fn shown_assistant(&self, user_id: &str) -> Result<ShownAssistant, AppError> {
        let provider_now = match self.assistant_now(user_id).await? {
            AssistantNow::Asks(provider_now) => provider_now,
            AssistantNow::Off { can_use_own_key } => {
                return Ok(ShownAssistant {
                    provider: None,
                    can_use_own_key,
                });
            }
        };
        let messages_left = self
            .usage
            .messages_left(user_id, provider_now.messages_per_day)
            .await?;
        let provider = ShownProviderBody::of(
            &provider_now.provider,
            provider_now.key_owner,
            messages_left,
        );
        Ok(ShownAssistant {
            provider: Some(provider),
            can_use_own_key: provider_now.key_owner == KeyOwner::Instance
                && provider_now.are_own_keys_allowed,
        })
    }

    /// Whether the person may ask about this diagram: 404 without a level, 403 below edit.
    pub async fn require_edit(
        &self,
        current_user: &CurrentUser,
        diagram_id: &str,
    ) -> Result<(), AppError> {
        self.access
            .require_level(&current_user.user, diagram_id, AccessLevel::Edit)
            .await?;
        Ok(())
    }

    /// Begins the answer to somebody who may ask, and gives its events. What is refused sends the
    /// provider nothing: 409 `provider_changed`, 429 `assistant_limit_reached`, 409
    /// `assistant_answering`, 503 `busy`, 409 `revision_conflict` and 422 `invalid_fields`, in this
    /// order.
    pub async fn begin_answer(
        &self,
        current_user: CurrentUser,
        diagram_id: String,
        provider_now: ProviderNow,
        request: QuestionRequest,
    ) -> Result<impl Stream<Item = Result<Bytes, Infallible>> + Send + 'static, AppError> {
        let ProviderNow {
            provider,
            key_owner,
            messages_per_day,
            are_own_keys_allowed: _,
        } = provider_now;
        if request.provider_host != provider.server.host() || request.key_owner != key_owner {
            return Err(AppError::ProviderChanged);
        }
        let user_id = &current_user.user.id;
        let message = match key_owner {
            KeyOwner::Own => self.usage.begin_message_with_own_key(user_id),
            KeyOwner::Instance => self.usage.begin_message(user_id, messages_per_day).await?,
        };
        // Before the document is read: an open answer holds it in memory.
        let place = self.open_answers.take_place(&current_user.user.id)?;
        let preparing = self.clone().prepare(diagram_id.clone(), request);
        let (place, prepared) = place.keep_for(preparing).await?;
        let PreparedQuestion {
            revision,
            tools,
            request,
        } = prepared?;
        let (sender, receiver) = answer_channel();
        let answer = Answer {
            service: self.clone(),
            current_user,
            diagram_id,
            provider,
            key_owner,
            message,
            revision,
            tools,
            request,
            sender,
            has_text: false,
            has_tried_again: false,
        };
        let answering = tokio::spawn(answer.run(place));
        Ok(receiver.into_body_of(answering.abort_handle()))
    }

    /// Reads the diagram as it is now, runs the parts of an answer to go on with and writes the first
    /// request. Takes many milliseconds on a large diagram, so it has threads of its own.
    async fn prepare(
        self,
        diagram_id: String,
        request: QuestionRequest,
    ) -> Result<PreparedQuestion, AppError> {
        let stored = self
            .diagrams
            .find(&diagram_id)
            .await?
            .ok_or_else(diagram_not_found)?;
        let mark = Arc::new(RequestMark::random()?);
        let tools_mark = Arc::clone(&mark);
        let mut tools = spawn_blocking(move || {
            let asked_diagram = Arc::new(AskedDiagram::read(&stored, request.revision)?);
            let tools = QuestionTools::new(
                asked_diagram,
                tools_mark,
                self.clock,
                self.import_places,
                self.max_diagram_bytes,
            );
            Ok::<_, AppError>(tools)
        })
        .await
        .map_err(AppError::internal)??;

        let goes_on = !request.suggested_ops.is_empty();
        if goes_on {
            let kept = tools.go_on_after(request.suggested_ops).await?;
            kept.map_err(|_| AppError::InvalidFields(vec![SUGGESTION_DOES_NOT_FIT]))?;
        }
        let question = Question {
            messages: request.messages,
            selected_table_ids: request.selected_table_ids,
            is_review: request.is_review,
            goes_on,
        };
        let seen_diagram = Arc::clone(tools.seen_diagram());
        let revision = seen_diagram.revision;
        let request = spawn_blocking(move || request_for_question(question, &seen_diagram, &mark))
            .await
            .map_err(AppError::internal)??;
        Ok(PreparedQuestion {
            revision,
            tools,
            request,
        })
    }
}

/// How an answer came to its end.
enum WholeEnd {
    /// The model said all it had to say.
    Finished,
    /// It reached the longest answer.
    CutOff,
}

/// Why an answer ended before its end.
enum Interruption {
    /// The provider gave no answer.
    Provider(ProviderFailure),
    /// The model declined, or it took too long.
    Assistant(AssistantFailure),
    /// The person may not ask any more: their session or their level is gone, or the last of today's
    /// messages went to another question.
    Refused(AppError),
    /// This server failed.
    Server(AppError),
}

impl From<ProviderFailure> for Interruption {
    fn from(failure: ProviderFailure) -> Self {
        Self::Provider(failure)
    }
}

impl From<AppError> for Interruption {
    fn from(error: AppError) -> Self {
        match error {
            AppError::AssistantLimitReached { .. } => Self::Refused(error),
            error => Self::Server(error),
        }
    }
}

/// A question that is being answered.
struct Answer {
    service: AnsweringService,
    current_user: CurrentUser,
    diagram_id: String,
    /// Asked with one key until the answer ends, whatever is changed meanwhile.
    provider: AskedProvider,
    key_owner: KeyOwner,
    /// The person's message, which counts once the browser gets something of the answer.
    message: AskedMessage,
    /// The revision of the diagram the question is about.
    revision: i64,
    tools: QuestionTools,
    /// The next request: the first one, with the turns since then.
    request: AssistantRequest,
    sender: AnswerSender,
    /// Whether the browser got a text.
    has_text: bool,
    has_tried_again: bool,
}

impl Answer {
    /// Answers until the end, and gives up when the server stops. The place is free before the last
    /// event, after which the person can ask again.
    async fn run(mut self, place: AnswerPlace) {
        let open_answers = self.service.open_answers.clone();
        let beating = beat(self.service.timer.clone(), self.sender.clone());
        let answering = async {
            let outcome = self.converse_in_time().await;
            self.conclude(outcome).await;
            drop(place);
            self.tell(&AnswerMessage::Ended {
                messages_left: self.message.messages_left(),
            });
        };
        tokio::select! {
            () = answering => {}
            () = beating => {}
            // The stream ends without its last event, as when the connection breaks.
            () = open_answers.stopped() => {}
        }
    }

    async fn converse_in_time(&mut self) -> Result<WholeEnd, Interruption> {
        let timer = self.service.timer.clone();
        tokio::select! {
            outcome = self.converse() => outcome,
            () = timer.wait(LONGEST_ANSWERING) => {
                Err(Interruption::Assistant(AssistantFailure::Timeout))
            }
        }
    }

    /// Asks until the model has said all it had to say.
    async fn converse(&mut self) -> Result<WholeEnd, Interruption> {
        for _ in 0..MOST_REQUESTS {
            self.check_access().await?;
            self.tools.next_turn();
            match self.ask().await {
                Ok(None) => {}
                Ok(Some(end)) => return Ok(end),
                Err(Interruption::Provider(failure)) if self.may_try_again(&failure) => {
                    self.has_tried_again = true;
                    let pause = failure
                        .retry_after
                        .filter(|asked_pause| *asked_pause <= LONGEST_RETRY_AFTER)
                        .unwrap_or(RETRY_PAUSE);
                    self.service.timer.wait(pause).await;
                }
                Err(interruption) => return Err(interruption),
            }
        }
        Err(Interruption::Assistant(AssistantFailure::Timeout))
    }

    /// Whether the person is still signed in and may still edit, which can end while an answer runs.
    async fn check_access(&self) -> Result<(), Interruption> {
        let session_token_hash = &self.current_user.session_token_hash;
        if !self.service.sessions.is_working(session_token_hash).await? {
            return Err(Interruption::Refused(AppError::Unauthenticated));
        }
        let level = self
            .service
            .require_edit(&self.current_user, &self.diagram_id)
            .await;
        level.map_err(|error| match error {
            AppError::NotFound { .. } | AppError::Forbidden { .. } => Interruption::Refused(error),
            error => Interruption::Server(error),
        })
    }

    fn may_try_again(&self, failure: &ProviderFailure) -> bool {
        AssistantFailure::of(failure) == AssistantFailure::Busy
            && !self.has_tried_again
            && !self.message.is_counted()
    }

    /// Sends one request and does what the model asks for as it comes. `None` when the model waits for
    /// the results of its calls, which the next request has.
    async fn ask(&mut self) -> Result<Option<WholeEnd>, Interruption> {
        let mut answer = self
            .service
            .assistant_provider
            .ask(&self.provider, &self.request)
            .await?;
        let mut text = String::new();
        let mut tool_calls = Vec::new();
        let mut results = Vec::new();
        let mut answered_turn = None;
        let end = loop {
            let event = answer
                .next()
                .await
                .unwrap_or_else(|| Err(FailureKind::BrokenOff.into()))?;
            match event {
                AnswerEvent::Text(piece) if piece.is_empty() => {}
                AnswerEvent::Text(piece) => {
                    self.show_text(&piece, text.is_empty()).await?;
                    text.push_str(&piece);
                }
                AnswerEvent::ToolCall(call) => {
                    results.push(self.answer_call(&call).await?);
                    tool_calls.push(call);
                }
                AnswerEvent::Turn(turn) => answered_turn = Some(turn),
                AnswerEvent::Usage(tokens) => self.count_tokens(tokens).await,
                AnswerEvent::Ended(end) => break end,
            }
        };
        match end {
            AnswerEnd::CutOff => return Ok(Some(WholeEnd::CutOff)),
            AnswerEnd::Declined => {
                return Err(Interruption::Assistant(AssistantFailure::Declined));
            }
            // Some model servers say that an answer with calls is finished.
            AnswerEnd::Finished | AnswerEnd::ToolsCalled if results.is_empty() => {
                return Ok(Some(WholeEnd::Finished));
            }
            AnswerEnd::Finished | AnswerEnd::ToolsCalled => {}
        }
        self.request.messages.extend([
            AssistantMessage::Model {
                text,
                tool_calls,
                answered_turn,
            },
            AssistantMessage::ToolResults(results),
        ]);
        Ok(None)
    }

    /// Keeps what the request used. The answer goes on when that fails: the person cannot help it.
    async fn count_tokens(&self, tokens: TokenUsage) {
        if let Err(error) = self.message.add_tokens(tokens).await {
            tracing::warn!(%error, "the tokens of a question could not be counted");
        }
    }

    async fn show_text(&mut self, piece: &str, is_first_of_turn: bool) -> Result<(), AppError> {
        self.message.count().await?;
        if is_first_of_turn && self.has_text {
            self.sender.send(&AnswerMessage::Text {
                text: BETWEEN_TURNS,
            })?;
        }
        self.has_text = true;
        self.sender.send(&AnswerMessage::Text { text: piece })
    }

    /// Does what the call asks for, and shows what is new after it.
    async fn answer_call(&mut self, call: &ToolCall) -> Result<ToolResult, AppError> {
        let operation_count = self.tools.suggestion().operations().len();
        let finding_count = self.tools.findings().len();
        let layout = self.tools.layout().cloned();
        let result = self.tools.answer(call).await?;

        let suggestion = self.tools.suggestion();
        let part = &suggestion.operations()[operation_count..];
        if !part.is_empty() {
            self.message.count().await?;
            self.sender.send(&AnswerMessage::Part {
                ops: part,
                part_count: suggestion.part_count(),
                added_table_count: suggestion.added_table_count(),
            })?;
        }
        let findings = &self.tools.findings()[finding_count..];
        if !findings.is_empty() {
            self.message.count().await?;
            self.sender.send(&AnswerMessage::Findings { findings })?;
        }
        if let Some(new_layout) = self.tools.layout()
            && layout.as_ref() != Some(new_layout)
        {
            self.message.count().await?;
            self.sender.send(&AnswerMessage::Layout(new_layout))?;
        }
        Ok(result)
    }

    /// Gives the parts that fit, also after a failure, and says how it ended.
    async fn conclude(&self, outcome: Result<WholeEnd, Interruption>) {
        let outcome = match outcome {
            // Who may not ask any more gets nothing of what was made.
            Err(Interruption::Refused(_)) => outcome,
            outcome => match (self.show_suggestion().await, outcome) {
                (Err(error), Ok(_)) => Err(Interruption::Server(error)),
                (Err(error), outcome) => {
                    log_internal_error(&error);
                    outcome
                }
                (Ok(()), outcome) => outcome,
            },
        };
        match outcome {
            Ok(WholeEnd::Finished) => {}
            Ok(WholeEnd::CutOff) => self.tell(&AnswerMessage::CutOff {}),
            Err(Interruption::Provider(failure)) => {
                self.fail(AssistantFailure::of(&failure), failure.status)
                    .await;
            }
            Err(Interruption::Assistant(failure)) => self.fail(failure, None).await,
            Err(Interruption::Refused(error) | Interruption::Server(error)) => {
                log_internal_error(&error);
                self.tell_failure(&error);
            }
        }
    }

    async fn show_suggestion(&self) -> Result<(), AppError> {
        let suggestion = self.tools.suggestion();
        if let Some(checked) = suggestion.finish().await? {
            self.sender.send(&AnswerMessage::Suggestion {
                ops: &checked.operations,
                added_table_count: checked.added_table_count,
                revision: self.revision,
            })?;
        }
        let reasons: Vec<&str> = suggestion
            .left_out()
            .map(|refused_part| refused_part.reason.as_str())
            .collect();
        if !reasons.is_empty() {
            self.sender.send(&AnswerMessage::LeftOut { reasons })?;
        }
        Ok(())
    }

    /// Tells the person, and keeps the failure for whom it concerns: the admin (AI-11.3), or the person
    /// alone when it was their key (AI-13.8).
    async fn fail(&self, failure: AssistantFailure, status: Option<u16>) {
        let user_id = &self.current_user.user.id;
        let kept = match self.key_owner {
            KeyOwner::Own => {
                let own_keys = &self.service.own_keys;
                own_keys.keep_failure(user_id, failure, status).await
            }
            KeyOwner::Instance => self.service.settings.keep_failure(failure, status).await,
        };
        if let Err(error) = kept {
            tracing::warn!(%error, "the last failure of the assistant could not be stored");
        }
        self.tell(&AnswerMessage::Failed {
            code: failure.code(),
            message: failure.message_for(self.key_owner),
        });
    }

    fn tell_failure(&self, error: &AppError) {
        self.tell(&AnswerMessage::Failed {
            code: error.code(),
            message: error.public_message(),
        });
    }

    /// Sends one of the last events, after which nothing can fail any more.
    fn tell(&self, message: &AnswerMessage<'_>) {
        if let Err(error) = self.sender.send(message) {
            log_internal_error(&error);
        }
    }
}

/// Sends signs of life until it is dropped.
async fn beat(timer: Arc<dyn Timer>, sender: AnswerSender) {
    loop {
        timer.wait(SIGN_OF_LIFE_BEAT).await;
        sender.send_sign_of_life();
    }
}

/// Logs the cause of an unexpected failure, which the browser is not told.
fn log_internal_error(error: &AppError) {
    if let AppError::Internal(cause) = error {
        tracing::error!(cause = %cause, "unexpected failure while the assistant answered");
    }
}
