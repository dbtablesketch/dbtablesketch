//! The answers that are open on this server (AI-11.7): one for each person and so many in all, since
//! each holds a diagram in memory and a connection to the provider. They end when the server stops.

use std::collections::HashSet;
use std::future::Future;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use tokio::sync::watch;

use crate::error::AppError;

/// The most answers that are open at the same moment.
pub const MOST_OPEN_ANSWERS: usize = 20;

/// When somebody who found no place is told to ask again.
const RETRY_AFTER_SECONDS: u64 = 30;

/// The people whose question is being answered.
#[derive(Default)]
pub struct OpenAnswers {
    asking_user_ids: Mutex<HashSet<String>>,
    stopping: watch::Sender<bool>,
}

/// The place of one answer, free again once this is dropped.
pub struct AnswerPlace {
    open_answers: Arc<OpenAnswers>,
    user_id: String,
}

impl OpenAnswers {
    /// A place for an answer to this person: 409 `assistant_answering` while they have one, 503 `busy`
    /// when there are [`MOST_OPEN_ANSWERS`].
    pub fn take_place(self: &Arc<Self>, user_id: &str) -> Result<AnswerPlace, AppError> {
        let mut asking_user_ids = self.asking_user_ids();
        if asking_user_ids.contains(user_id) {
            return Err(AppError::AssistantAnswering);
        }
        if asking_user_ids.len() >= MOST_OPEN_ANSWERS {
            return Err(AppError::AnswersBusy {
                retry_after_seconds: RETRY_AFTER_SECONDS,
            });
        }
        asking_user_ids.insert(user_id.to_owned());
        Ok(AnswerPlace {
            open_answers: Arc::clone(self),
            user_id: user_id.to_owned(),
        })
    }

    /// How many answers are open now.
    pub fn count(&self) -> usize {
        self.asking_user_ids().len()
    }

    /// Ends every answer, and each that still begins, when the server stops.
    pub fn stop(&self) {
        self.stopping.send_replace(true);
    }

    /// Completes when the server stops.
    pub async fn stopped(&self) {
        // Fails only without a sender, which is here.
        let _ = self
            .stopping
            .subscribe()
            .wait_for(|stopping| *stopping)
            .await;
    }

    fn asking_user_ids(&self) -> MutexGuard<'_, HashSet<String>> {
        self.asking_user_ids
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}

impl AnswerPlace {
    /// Does this work in a task of its own and gives the place back with its result. When nobody waits
    /// for it any more, the work goes on to its end, since a thread cannot be stopped, and the place is
    /// taken until then: who asks and goes away again and again has one such work at a time.
    pub async fn keep_for<Work>(self, work: Work) -> Result<(Self, Work::Output), AppError>
    where
        Work: Future + Send + 'static,
        Work::Output: Send + 'static,
    {
        tokio::spawn(async move {
            let output = work.await;
            (self, output)
        })
        .await
        .map_err(AppError::internal)
    }
}

impl Drop for AnswerPlace {
    fn drop(&mut self) {
        self.open_answers.asking_user_ids().remove(&self.user_id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: AI-11.7
    #[test]
    fn ai_11_7_a_person_has_one_answer_and_the_server_twenty() {
        let open_answers = Arc::new(OpenAnswers::default());
        let mut places: Vec<AnswerPlace> = (0..MOST_OPEN_ANSWERS)
            .map(|number| {
                let place = open_answers.take_place(&format!("person {number}"));
                place.unwrap_or_else(|error| panic!("a place, not {error}"))
            })
            .collect();
        assert_eq!(open_answers.count(), 20);
        // Who has an answer is told that, also when there is no place for anybody.
        assert!(matches!(
            open_answers.take_place("person 0"),
            Err(AppError::AssistantAnswering)
        ));
        assert!(matches!(
            open_answers.take_place("somebody else"),
            Err(AppError::AnswersBusy { .. })
        ));
        assert_eq!(open_answers.count(), 20);

        places.pop();
        assert!(open_answers.take_place("somebody else").is_ok());
        drop(places);
        assert_eq!(open_answers.count(), 0);
    }

    // AC: AI-11.7
    #[tokio::test]
    async fn ai_11_7_who_goes_away_keeps_the_place_until_the_work_is_over() {
        let open_answers = Arc::new(OpenAnswers::default());
        let place = open_answers
            .take_place("person")
            .unwrap_or_else(|error| panic!("a place, not {error}"));
        let (begun_sender, begun) = tokio::sync::oneshot::channel();
        let (end_sender, end) = tokio::sync::oneshot::channel::<()>();
        let asking = tokio::spawn(place.keep_for(async move {
            let _ = begun_sender.send(());
            let _ = end.await;
        }));
        begun.await.expect("the work begins");
        asking.abort();
        assert!(asking.await.is_err_and(|error| error.is_cancelled()));
        assert!(matches!(
            open_answers.take_place("person"),
            Err(AppError::AssistantAnswering)
        ));

        end_sender.send(()).expect("the work still waits");
        while open_answers.count() > 0 {
            tokio::task::yield_now().await;
        }
        assert!(open_answers.take_place("person").is_ok());
    }

    // AC: AI-11.7
    #[tokio::test]
    async fn ai_11_7_an_answer_that_begins_while_the_server_stops_hears_it_too() {
        let open_answers = OpenAnswers::default();
        open_answers.stop();
        open_answers.stopped().await;
    }
}
