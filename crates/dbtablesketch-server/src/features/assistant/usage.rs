//! How much people ask the assistant (AI-11.6, AI-11.8): how many messages a person has left today, and
//! what the instance used lately. Kept are numbers for each person and day in UTC, and never a text.

use std::sync::Arc;

use async_trait::async_trait;
use axum::extract::FromRef;
use time::{Date, Duration, OffsetDateTime};

use super::own_keys::key_choice::KeyOwner;
use super::provider::TokenUsage;
use crate::error::AppError;
use crate::features::auth::clock::Clock;
use crate::state::AppState;

/// How many days the numbers are kept and shown, today among them.
pub const DAYS_KEPT: i64 = 30;

const SECONDS_OF_A_DAY: u64 = 24 * 60 * 60;

/// What was used on some days.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct UsageNumbers {
    /// The messages that got something of an answer.
    pub messages: u64,
    /// The tokens the models read, as far as the providers told.
    pub input_tokens: u64,
    /// The tokens they wrote.
    pub output_tokens: u64,
}

/// Where the numbers are stored.
#[async_trait]
pub trait AssistantUsageRepository: Send + Sync {
    /// Counts one message of the person and answers how many there are on this day now, or counts
    /// nothing and answers `None` when there are `most` already. Of two servers that count at the same
    /// moment, only one gets the last message.
    async fn count_message(
        &self,
        user_id: &str,
        day: Date,
        most: Option<u32>,
    ) -> Result<Option<u32>, AppError>;

    /// How many messages of the person were counted on this day.
    async fn count_of_day(&self, user_id: &str, day: Date) -> Result<u32, AppError>;

    /// Adds the tokens of one request, also when its message is never counted.
    async fn add_tokens(
        &self,
        user_id: &str,
        day: Date,
        tokens: TokenUsage,
    ) -> Result<(), AppError>;

    /// What everybody together used from this day on.
    async fn numbers_since(&self, first_day: Date) -> Result<UsageNumbers, AppError>;

    /// Deletes the numbers of the days before this one and answers how many rows that were.
    async fn delete_before(&self, first_day: Date) -> Result<u64, AppError>;
}

/// Judges and counts messages, with the ports it needs.
#[derive(Clone)]
pub struct UsageService {
    usage: Arc<dyn AssistantUsageRepository>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for UsageService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            usage: state.assistant_usage.clone(),
            clock: state.clock.clone(),
        }
    }
}

impl UsageService {
    /// A message the person may send now, which counts for today once [`AskedMessage::count`] is
    /// called; 429 `assistant_limit_reached` when they have none left.
    pub async fn begin_message(
        &self,
        user_id: &str,
        messages_per_day: Option<u32>,
    ) -> Result<AskedMessage, AppError> {
        let day = self.clock.now().date();
        let count_of_day = match messages_per_day {
            None => 0,
            Some(_) => self.usage.count_of_day(user_id, day).await?,
        };
        let message = AskedMessage {
            service: self.clone(),
            user_id: user_id.to_owned(),
            day,
            key_owner: KeyOwner::Instance,
            messages_per_day,
            count_of_day,
            is_counted: false,
        };
        if message.messages_left() == Some(0) {
            return Err(self.limit_reached());
        }
        Ok(message)
    }

    /// A message the person pays for with their own key: it has no limit, and nothing of it is in the
    /// instance's numbers (AI-13.7).
    pub fn begin_message_with_own_key(&self, user_id: &str) -> AskedMessage {
        AskedMessage {
            service: self.clone(),
            user_id: user_id.to_owned(),
            day: self.clock.now().date(),
            key_owner: KeyOwner::Own,
            messages_per_day: None,
            count_of_day: 0,
            is_counted: false,
        }
    }

    /// How many messages the person has left today, `None` without a limit.
    pub async fn messages_left(
        &self,
        user_id: &str,
        messages_per_day: Option<u32>,
    ) -> Result<Option<u32>, AppError> {
        let Some(messages_per_day) = messages_per_day else {
            return Ok(None);
        };
        let today = self.clock.now().date();
        let count_of_day = self.usage.count_of_day(user_id, today).await?;
        Ok(Some(messages_per_day.saturating_sub(count_of_day)))
    }

    /// What the instance used in the last [`DAYS_KEPT`] days.
    pub async fn recent_numbers(&self) -> Result<UsageNumbers, AppError> {
        self.usage.numbers_since(self.first_kept_day()).await
    }

    /// Deletes the numbers of older days and answers how many rows that were.
    pub async fn delete_old(&self) -> Result<u64, AppError> {
        self.usage.delete_before(self.first_kept_day()).await
    }

    fn first_kept_day(&self) -> Date {
        (self.clock.now() - Duration::days(DAYS_KEPT - 1)).date()
    }

    fn limit_reached(&self) -> AppError {
        AppError::AssistantLimitReached {
            retry_after_seconds: seconds_until_midnight(self.clock.now()),
        }
    }
}

/// A message that is being answered. It belongs to the day on which it was asked.
pub struct AskedMessage {
    service: UsageService,
    user_id: String,
    day: Date,
    key_owner: KeyOwner,
    messages_per_day: Option<u32>,
    /// The messages of the day so far, only known when there is a limit.
    count_of_day: u32,
    is_counted: bool,
}

impl AskedMessage {
    /// Counts the message, once however often it is called. 429 `assistant_limit_reached` when the
    /// person's last message went to another server meanwhile.
    pub async fn count(&mut self) -> Result<(), AppError> {
        if self.is_counted {
            return Ok(());
        }
        if self.key_owner == KeyOwner::Own {
            self.is_counted = true;
            return Ok(());
        }
        let counted = self
            .service
            .usage
            .count_message(&self.user_id, self.day, self.messages_per_day)
            .await?;
        let Some(count_of_day) = counted else {
            self.count_of_day = self.messages_per_day.unwrap_or_default();
            return Err(self.service.limit_reached());
        };
        self.count_of_day = count_of_day;
        self.is_counted = true;
        Ok(())
    }

    /// Whether something of the answer was there, from when on the message counts where it does.
    pub fn is_counted(&self) -> bool {
        self.is_counted
    }

    /// Adds what a request of this message used.
    pub async fn add_tokens(&self, tokens: TokenUsage) -> Result<(), AppError> {
        if self.key_owner == KeyOwner::Own {
            return Ok(());
        }
        self.service
            .usage
            .add_tokens(&self.user_id, self.day, tokens)
            .await
    }

    /// How many messages the person has left on this day, `None` without a limit.
    pub fn messages_left(&self) -> Option<u32> {
        self.messages_per_day
            .map(|messages_per_day| messages_per_day.saturating_sub(self.count_of_day))
    }
}

/// Whole seconds until the next day begins in UTC, at least 1.
fn seconds_until_midnight(now: OffsetDateTime) -> u64 {
    let (hours, minutes, seconds) = now.to_hms();
    SECONDS_OF_A_DAY - u64::from(hours) * 3600 - u64::from(minutes) * 60 - u64::from(seconds)
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: AI-11.6
    #[test]
    fn ai_11_6_the_next_message_is_there_at_midnight_utc() {
        // 2026-12-30 at 0:00 UTC.
        let midnight = OffsetDateTime::from_unix_timestamp(1_798_588_800).expect("a time");
        for (since_midnight, expected) in [
            (Duration::ZERO, 86_400),
            (Duration::minutes(9 * 60 + 30), 52_200),
            (Duration::DAY - Duration::milliseconds(100), 1),
        ] {
            let now = midnight + since_midnight;
            assert_eq!(seconds_until_midnight(now), expected, "{now}");
        }
    }
}
