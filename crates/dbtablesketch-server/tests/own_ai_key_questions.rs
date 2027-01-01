//! Whose key a question uses (AI-13.3 to AI-13.7), over the real router, two providers inside the test
//! that keep every request, and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a key.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::assistant::answering::{MOST_REQUESTS, RETRY_PAUSE};
use dbtablesketch_server::features::assistant::open_answers::MOST_OPEN_ANSWERS;
use dbtablesketch_server::features::assistant::provider::AnswerEnd;
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use serde_json::{Value, json};

use common::assistant_answers::{
    AskingServer, OpenAnswer, ended_event, failure_codes, host_of, refusal_of, text_event,
    wait_until,
};
use common::assistant_server::ASSISTANT_PATH;
use common::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use common::own_key_steps::{
    OWN_KEY_PATH, SESSION_PATH, admin_saves, is_sent_with, list_providers, question_with_own_key,
    read_as, save_own_key,
};
use common::provider_answers::{AnswerWriter, error_body};
use common::team_server::MEMBER_USER_ID;
use common::user_requests::send_suspension;

const KIND: ProviderKind = ProviderKind::OpenaiCompatible;

/// How many questions each of two people asks.
const QUESTION_COUNT: usize = 20;

/// The key of one person, which is nobody else's.
fn key_of(person: &str) -> String {
    format!("key-of-the-{person}-").repeat(3)
}

fn text_answer(kind: ProviderKind) -> FakeAnswer {
    let mut answer = AnswerWriter::new(kind)
        .text("Seven.")
        .end(AnswerEnd::Finished);
    FakeAnswer::stream(&answer.take())
}

/// An answer that calls a tool, so that another request follows it.
fn reading_answer() -> AnswerWriter {
    let arguments = json!({ "names": ["books"] }).to_string();
    AnswerWriter::new(KIND).call("call_1", "read_tables", &[&arguments])
}

fn refused(status: StatusCode, code: &str) -> (StatusCode, String) {
    (status, code.to_owned())
}

/// A server with a provider of the instance and one that the member has a key for.
struct TwoProviders {
    server: AskingServer,
    own_provider: FakeAssistantProvider,
    /// The id of the member's provider.
    provider_id: String,
}

impl TwoProviders {
    async fn start(
        test_name: &str,
        of_instance: impl IntoIterator<Item = FakeAnswer>,
        of_person: impl IntoIterator<Item = FakeAnswer>,
    ) -> Self {
        let server = AskingServer::start(test_name, of_instance).await;
        Self::on(server, of_person).await
    }

    /// The same where the admin has set no provider up.
    async fn without_instance(
        test_name: &str,
        of_person: impl IntoIterator<Item = FakeAnswer>,
    ) -> Self {
        let server = AskingServer::without_instance_provider(test_name).await;
        Self::on(server, of_person).await
    }

    async fn on(server: AskingServer, answers: impl IntoIterator<Item = FakeAnswer>) -> Self {
        let own_provider = FakeAssistantProvider::start(answers).await;
        let provider_id = list_providers(&server, &[(KIND, &own_provider)])
            .await
            .remove(0);
        server.live.grant(Some("edit")).await;
        let two_providers = Self {
            server,
            own_provider,
            provider_id,
        };
        let key_text = key_of("member");
        two_providers.save(json!({ "key": key_text })).await;
        two_providers
    }

    fn member_token(&self) -> &str {
        &self.server.live.server.member_token
    }

    /// Saves the member's key with these changes.
    async fn save(&self, changes: Value) {
        let mut own_key = json!({ "provider": self.provider_id, "model": "own-model" });
        for (name, value) in changes.as_object().expect("fields") {
            own_key[name] = value.clone();
        }
        save_own_key(&self.server, self.member_token(), own_key).await;
    }

    /// The member's question to somebody they agreed to: their own provider or the instance's.
    async fn ask(&self, question: &Value) -> axum::response::Response {
        self.server
            .ask_with(question, Some(self.member_token()))
            .await
    }

    async fn events_with_own_key(&self) -> Vec<Value> {
        let question = question_with_own_key(&self.server, &self.own_provider);
        OpenAnswer::of(self.ask(&question).await).rest().await
    }

    async fn events_with_instance(&self) -> Vec<Value> {
        OpenAnswer::of(self.ask(&self.server.question()).await)
            .rest()
            .await
    }

    /// The requests so far: at the instance's provider, and at the member's.
    fn request_counts(&self) -> (usize, usize) {
        (
            self.server.provider.questions().len(),
            self.own_provider.questions().len(),
        )
    }

    async fn session(&self) -> Value {
        read_as(&self.server, SESSION_PATH, self.member_token()).await
    }
}

/// Asks this many questions, each one after the last, and names the person and the number in each.
async fn ask_many(
    server: &AskingServer,
    provider: &FakeAssistantProvider,
    person: &str,
    session_token: &str,
) {
    let mut question = question_with_own_key(server, provider);
    for number in 0..QUESTION_COUNT {
        question["messages"][0]["text"] = json!(format!("Question {number} of the {person}?"));
        let response = server.ask_with(&question, Some(session_token)).await;
        let events = OpenAnswer::of(response).rest().await;
        assert_eq!(
            events,
            [text_event("Seven."), ended_event()],
            "{person} {number}"
        );
    }
}

/// Checks that the provider got every question of this person once, each with this person's key.
fn assert_got_all_of(provider: &FakeAssistantProvider, person: &str) {
    let questions: Vec<_> = provider
        .questions()
        .into_iter()
        .filter(|question| {
            question
                .body
                .to_string()
                .contains(&format!("of the {person}?"))
        })
        .collect();
    assert_eq!(questions.len(), QUESTION_COUNT, "{person}");
    for (number, question) in questions.iter().enumerate() {
        let text = format!("Question {number} of the {person}?");
        assert!(question.body.to_string().contains(&text), "{text}");
        assert!(
            is_sent_with(question, &key_of(person)),
            "another key: {text}"
        );
    }
}

// AC: AI-13.3
#[tokio::test]
async fn ai_13_3_two_people_ask_at_once_and_each_provider_sees_only_its_own() {
    let server = AskingServer::without_instance_provider("own-keys-at-once").await;
    let of_owner =
        FakeAssistantProvider::start((0..QUESTION_COUNT).map(|_| text_answer(KIND))).await;
    let other_kind = ProviderKind::Anthropic;
    let of_member =
        FakeAssistantProvider::start((0..QUESTION_COUNT).map(|_| text_answer(other_kind))).await;
    let ids = list_providers(&server, &[(KIND, &of_owner), (other_kind, &of_member)]).await;
    server.live.grant(Some("edit")).await;
    let owner_token = server.live.server.owner_token.as_str();
    let member_token = server.live.server.member_token.as_str();
    for (person, session_token, provider_id) in [
        ("owner", owner_token, &ids[0]),
        ("member", member_token, &ids[1]),
    ] {
        let own_key = json!({
            "provider": provider_id, "model": format!("model-of-{person}"), "key": key_of(person),
        });
        save_own_key(&server, session_token, own_key).await;
    }
    let shown = read_as(&server, SESSION_PATH, member_token).await;
    let expected = json!({
        "host": host_of(&of_member), "model": "model-of-member", "key_owner": "own",
    });
    assert_eq!(shown["assistant"], expected);

    tokio::join!(
        ask_many(&server, &of_owner, "owner", owner_token),
        ask_many(&server, &of_member, "member", member_token),
    );

    assert_got_all_of(&of_owner, "owner");
    assert_got_all_of(&of_member, "member");
    for (provider, person) in [(&of_owner, "owner"), (&of_member, "member")] {
        let questions = provider.questions();
        assert_eq!(questions.len(), QUESTION_COUNT, "nobody else's question");
        for question in questions {
            assert_eq!(question.body["model"], format!("model-of-{person}"));
            // The admin's bounds are for another model.
            assert_eq!(question.body.get("reasoning_effort"), None);
        }
    }
    assert!(server.provider.questions().is_empty());
}

// AC: AI-13.3
#[tokio::test]
async fn ai_13_3_two_people_at_one_provider_each_use_their_own_key() {
    let server = AskingServer::without_instance_provider("own-keys-one-provider").await;
    let answers = (0..QUESTION_COUNT * 2).map(|_| text_answer(KIND));
    let provider = FakeAssistantProvider::start(answers).await;
    let ids = list_providers(&server, &[(KIND, &provider)]).await;
    server.live.grant(Some("edit")).await;
    let owner_token = server.live.server.owner_token.as_str();
    let member_token = server.live.server.member_token.as_str();
    for (person, session_token) in [("owner", owner_token), ("member", member_token)] {
        let own_key = json!({ "provider": ids[0], "model": "a-model", "key": key_of(person) });
        save_own_key(&server, session_token, own_key).await;
    }

    tokio::join!(
        ask_many(&server, &provider, "owner", owner_token),
        ask_many(&server, &provider, "member", member_token),
    );

    assert_eq!(provider.questions().len(), QUESTION_COUNT * 2);
    assert_got_all_of(&provider, "owner");
    assert_got_all_of(&provider, "member");
}

// AC: AI-13.4
#[tokio::test]
async fn ai_13_4_one_s_own_key_is_used_until_the_switch_chooses_the_instance() {
    let both = TwoProviders::start(
        "own-key-switch",
        [text_answer(KIND)],
        [text_answer(KIND), text_answer(KIND)],
    )
    .await;
    let own_question = question_with_own_key(&both.server, &both.own_provider);
    let provider_changed = refused(StatusCode::CONFLICT, "provider_changed");
    let own_host = host_of(&both.own_provider);
    let instance_host = host_of(&both.server.provider);

    let shown = both.session().await["assistant"].clone();
    let expected = json!({ "host": own_host, "model": "own-model", "key_owner": "own" });
    assert_eq!(shown, expected);
    // Who agreed to the instance's provider, or to the instance's key at this host, is asked again.
    let mut same_host = own_question.clone();
    same_host["key_owner"] = json!("instance");
    let mut before_own_keys = own_question.clone();
    before_own_keys
        .as_object_mut()
        .expect("fields")
        .remove("key_owner");
    let mut other_host = own_question.clone();
    other_host["provider_host"] = json!(instance_host);
    for question in [
        &both.server.question(),
        &same_host,
        &before_own_keys,
        &other_host,
    ] {
        assert_eq!(refusal_of(both.ask(question).await).await, provider_changed);
    }
    let mut wrong_owner = own_question.clone();
    wrong_owner["key_owner"] = json!("somebody");
    assert_eq!(
        refusal_of(both.ask(&wrong_owner).await).await,
        refused(StatusCode::BAD_REQUEST, "invalid_json")
    );
    assert_eq!(both.request_counts(), (0, 0));
    let answered = [text_event("Seven."), ended_event()];
    assert_eq!(both.events_with_own_key().await, answered);
    assert_eq!(both.request_counts(), (0, 1));

    both.save(json!({ "uses_instance": true })).await;
    let shown = both.session().await["assistant"].clone();
    let expected =
        json!({ "host": instance_host, "model": "example-model", "key_owner": "instance" });
    assert_eq!(shown, expected);
    let response = both.ask(&own_question).await;
    assert_eq!(refusal_of(response).await, provider_changed);
    assert_eq!(both.events_with_instance().await, answered);
    assert_eq!(both.request_counts(), (1, 1));
    let of_instance = &both.server.provider.questions()[0];
    assert!(
        !of_instance.headers.contains_key("authorization"),
        "a key went to a provider that has none"
    );

    both.save(json!({ "uses_instance": false })).await;
    assert_eq!(both.events_with_own_key().await, answered);
    assert_eq!(both.request_counts(), (1, 2));
}

// AC: AI-13.4, AI-13.8
#[tokio::test]
async fn ai_13_4_a_refused_key_is_told_to_its_owner_and_the_other_provider_is_not_asked() {
    for (test_name, status, provider_code, code, words) in [
        (
            "own-401",
            401,
            "invalid_api_key",
            "assistant_key_refused",
            "your own key",
        ),
        (
            "own-403",
            403,
            "forbidden",
            "assistant_key_refused",
            "your own key",
        ),
        (
            "own-402",
            402,
            "payment_required",
            "assistant_out_of_credit",
            "Your account",
        ),
        (
            "own-429",
            429,
            "insufficient_quota",
            "assistant_out_of_credit",
            "Your account",
        ),
    ] {
        let error = error_body(
            KIND,
            "an_error",
            Some(provider_code),
            "Words of the provider",
        );
        let both = TwoProviders::start(
            test_name,
            [text_answer(KIND)],
            [FakeAnswer::json(status, &error)],
        )
        .await;

        let events = both.events_with_own_key().await;

        assert_eq!(failure_codes(&events), [code], "{test_name}");
        assert_eq!(events.len(), 2, "{test_name}");
        let message = events[0]["message"].as_str().expect("a sentence");
        assert!(message.contains(words), "{test_name}: {message}");
        assert!(!message.contains("Words of the provider"), "{test_name}");
        assert_eq!(both.request_counts(), (0, 1), "{test_name}");

        // The person sees it, and the admin does not.
        let own_key = read_as(&both.server, OWN_KEY_PATH, both.member_token()).await;
        assert_eq!(own_key["last_failure"]["code"], code, "{test_name}");
        assert_eq!(own_key["last_failure"]["status"], status, "{test_name}");
        assert_eq!(both.server.last_failure_code().await, None, "{test_name}");
    }
}

// AC: AI-13.4
#[tokio::test]
async fn ai_13_4_a_busy_provider_is_tried_again_with_the_same_key_alone() {
    let busy = || FakeAnswer::json(503, &Value::Null);
    let both = TwoProviders::start("own-busy", [text_answer(KIND)], [busy(), busy()]).await;
    let question = question_with_own_key(&both.server, &both.own_provider);
    let answer = OpenAnswer::of(both.ask(&question).await);
    let timer = &both.server.timer;
    wait_until("the pause before the second try", || {
        timer.waits().contains(&RETRY_PAUSE)
    })
    .await;
    timer.advance(RETRY_PAUSE);
    let events = answer.rest().await;
    assert_eq!(failure_codes(&events), ["assistant_busy"]);
    assert_eq!(both.request_counts(), (0, 2));
    for question in both.own_provider.questions() {
        assert!(is_sent_with(&question, &key_of("member")), "another key");
    }
}

// AC: AI-13.4
#[tokio::test]
async fn ai_13_4_a_failure_of_the_instance_never_asks_with_one_s_own_key() {
    let error = error_body(KIND, "an_error", Some("invalid_api_key"), "No.");
    let both = TwoProviders::start(
        "instance-refused",
        [FakeAnswer::json(401, &error)],
        [text_answer(KIND)],
    )
    .await;
    both.save(json!({ "uses_instance": true })).await;

    let events = both.events_with_instance().await;

    assert_eq!(failure_codes(&events), ["assistant_key_refused"]);
    let message = events[0]["message"].as_str().expect("a sentence");
    assert!(message.contains("the admin"), "{message}");
    assert_eq!(both.request_counts(), (1, 0));
    let kept = both.server.last_failure_code().await;
    assert_eq!(kept.as_deref(), Some("assistant_key_refused"));
    let own_key = read_as(&both.server, OWN_KEY_PATH, both.member_token()).await;
    assert_eq!(own_key["last_failure"], Value::Null);
}

// AC: AI-13.4
#[tokio::test]
async fn ai_13_4_who_chose_the_instance_does_not_pay_when_its_provider_is_gone() {
    let own = TwoProviders::without_instance("instance-gone", [text_answer(KIND)]).await;
    own.save(json!({ "uses_instance": true })).await;
    let session = own.session().await;
    assert_eq!(session.get("assistant"), None);
    assert_eq!(session["can_use_own_ai_key"], true);
    let question = question_with_own_key(&own.server, &own.own_provider);
    assert_eq!(
        refusal_of(own.ask(&question).await).await,
        refused(StatusCode::NOT_FOUND, "not_found")
    );
    assert_eq!(own.request_counts(), (0, 0));
}

// AC: AI-13.5
#[tokio::test]
async fn ai_13_5_off_or_without_its_address_a_key_is_not_used_from_the_next_question_on() {
    for (test_name, taken_away) in [
        ("own-keys-turned-off", json!({ "own_keys_allowed": false })),
        ("own-address-gone", json!({ "own_key_addresses": [] })),
    ] {
        let mut writer = reading_answer();
        let first_half = writer.take();
        let end = writer.end(AnswerEnd::ToolsCalled).take();
        let held = FakeAnswer::stream(&first_half).then_hold().then(&end);
        let both =
            TwoProviders::start(test_name, [text_answer(KIND)], [held, text_answer(KIND)]).await;
        let own_question = question_with_own_key(&both.server, &both.own_provider);
        let open_answer = OpenAnswer::of(both.ask(&own_question).await);

        admin_saves(&both.server, taken_away).await;
        both.own_provider.release();

        // The answer that had begun goes on with the key it began with.
        let events = open_answer.rest().await;
        assert_eq!(events, [text_event("Seven."), ended_event()], "{test_name}");
        assert_eq!(both.request_counts(), (0, 2), "{test_name}");

        assert_eq!(
            refusal_of(both.ask(&own_question).await).await,
            refused(StatusCode::CONFLICT, "provider_changed"),
            "{test_name}"
        );
        let session = both.session().await;
        assert_eq!(session["assistant"]["key_owner"], "instance");
        // Only where a key of one's own could be used again the panel leads to its settings.
        let could_use_own_key = session.get("can_use_own_ai_key").is_some();
        assert_eq!(could_use_own_key, test_name == "own-address-gone");
        both.events_with_instance().await;
        assert_eq!(both.request_counts(), (1, 2), "{test_name}");
        let own_key = read_as(&both.server, OWN_KEY_PATH, both.member_token()).await;
        assert_eq!(own_key["key_set"], true, "{test_name}");
    }
}

// AC: AI-13.5, AI-13.6, AI-01.4
#[tokio::test]
async fn ai_13_6_a_person_learns_whether_a_key_of_their_own_would_give_them_the_assistant() {
    let own = TwoProviders::without_instance("could-use-own-key", []).await;
    let owner_token = own.server.live.server.owner_token.as_str();
    let of_owner = read_as(&own.server, SESSION_PATH, owner_token).await;
    assert_eq!(of_owner.get("assistant"), None, "the owner has no key");
    assert_eq!(of_owner["can_use_own_ai_key"], true);
    let of_member = own.session().await;
    assert_eq!(of_member["assistant"]["key_owner"], "own");
    assert_eq!(of_member.get("can_use_own_ai_key"), None);

    // With own keys off too nothing says that there is an assistant, and its route is none.
    admin_saves(&own.server, json!({ "own_keys_allowed": false })).await;
    for session in [
        own.session().await,
        read_as(&own.server, SESSION_PATH, owner_token).await,
    ] {
        let fields = session.as_object().expect("fields");
        assert_eq!(fields.keys().collect::<Vec<_>>(), ["user"]);
    }
    let question = question_with_own_key(&own.server, &own.own_provider);
    assert_eq!(
        refusal_of(own.ask(&question).await).await,
        refused(StatusCode::NOT_FOUND, "not_found")
    );
    assert_eq!(own.request_counts(), (0, 0));
}

// AC: AI-13.7
#[tokio::test]
async fn ai_13_7_one_s_own_messages_do_not_count_and_need_none_left() {
    let both = TwoProviders::start(
        "own-not-counted",
        [text_answer(KIND)],
        [text_answer(KIND), text_answer(KIND)],
    )
    .await;
    admin_saves(&both.server, json!({ "messages_per_day": 1 })).await;
    both.save(json!({ "uses_instance": true })).await;
    let events = both.events_with_instance().await;
    let nothing_left = json!({ "type": "ended", "messages_left": 0 });
    assert_eq!(events.last(), Some(&nothing_left));
    let owner_token = both.server.live.server.owner_token.as_str();
    let numbers_before =
        read_as(&both.server, ASSISTANT_PATH, owner_token).await["last_30_days"].clone();
    assert_eq!(numbers_before["messages"], 1);

    // Today's messages are used up, and one's own key still answers.
    let response = both.ask(&both.server.question()).await;
    assert_eq!(
        refusal_of(response).await,
        refused(StatusCode::TOO_MANY_REQUESTS, "assistant_limit_reached")
    );
    both.save(json!({ "uses_instance": false })).await;
    let shown = both.session().await["assistant"].clone();
    assert_eq!(shown.get("messages_left"), None);
    for _ in 0..2 {
        let events = both.events_with_own_key().await;
        assert_eq!(events, [text_event("Seven."), ended_event()]);
    }

    let numbers = read_as(&both.server, ASSISTANT_PATH, owner_token).await["last_30_days"].clone();
    assert_eq!(numbers, numbers_before);
    both.save(json!({ "uses_instance": true })).await;
    assert_eq!(both.session().await["assistant"]["messages_left"], 0);
}

// AC: AI-13.7, AI-11.5, AI-11.7
#[tokio::test]
async fn ai_13_7_the_bounds_of_the_server_hold_for_one_s_own_key() {
    let answers = (0..=MOST_REQUESTS)
        .map(|_| FakeAnswer::stream(&reading_answer().end(AnswerEnd::ToolsCalled).take()));
    let own = TwoProviders::without_instance("own-bounds", answers).await;
    let question = question_with_own_key(&own.server, &own.own_provider);
    let open_answers = own.server.live.state().open_answers;

    let place = open_answers.take_place(MEMBER_USER_ID).ok();
    assert!(place.is_some());
    assert_eq!(
        refusal_of(own.ask(&question).await).await,
        refused(StatusCode::CONFLICT, "assistant_answering")
    );
    drop(place);
    let places: Vec<_> = (0..MOST_OPEN_ANSWERS)
        .map(|number| open_answers.take_place(&format!("person {number}")).ok())
        .collect();
    assert!(places.iter().all(Option::is_some));
    assert_eq!(
        refusal_of(own.ask(&question).await).await,
        refused(StatusCode::SERVICE_UNAVAILABLE, "busy")
    );
    assert_eq!(own.request_counts(), (0, 0));
    drop(places);

    let events = own.events_with_own_key().await;
    assert_eq!(failure_codes(&events), ["assistant_timeout"]);
    assert_eq!(own.request_counts(), (0, MOST_REQUESTS));
}

// AC: AI-13.7
#[tokio::test]
async fn ai_13_7_a_suspended_person_s_key_is_used_by_nothing() {
    let mut writer = reading_answer();
    let first_half = writer.take();
    let end = writer.end(AnswerEnd::ToolsCalled).take();
    let held = FakeAnswer::stream(&first_half).then_hold().then(&end);
    let own = TwoProviders::without_instance("own-suspended", [held, text_answer(KIND)]).await;
    let question = question_with_own_key(&own.server, &own.own_provider);
    let open_answer = OpenAnswer::of(own.ask(&question).await);
    wait_until("the first request", || own.request_counts() == (0, 1)).await;

    let people = &own.server.live.server;
    let suspended = send_suspension(people, Method::PUT, MEMBER_USER_ID, &people.owner_token).await;
    assert_eq!(suspended.status, StatusCode::NO_CONTENT);
    own.own_provider.release();

    let events = open_answer.rest().await;
    assert_eq!(failure_codes(&events), ["unauthenticated"]);
    assert_eq!(
        refusal_of(own.ask(&question).await).await,
        refused(StatusCode::UNAUTHORIZED, "unauthenticated")
    );
    assert_eq!(own.request_counts(), (0, 1));
}
