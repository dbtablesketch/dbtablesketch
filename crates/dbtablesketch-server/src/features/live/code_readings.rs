//! How many DBML texts are read at the same moment (RT-06.8). Reading a large one takes hundreds of
//! milliseconds of a processor, so the readings have places of their own on the threads for blocking
//! work: many large diagrams at once wait for each other there, and leave a processor and the other
//! threads to everybody else. Who waits for a place holds no thread.

use std::sync::Arc;
use std::thread::available_parallelism;

use tokio::sync::{OwnedSemaphorePermit, Semaphore};

use crate::error::AppError;

/// How much of a text a batch reads.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum CodeReading {
    /// Nothing: the diagram has no text.
    Nothing,
    /// Most often the few blocks that operations concern, some milliseconds.
    Blocks,
    /// All of it.
    WholeText,
}

/// The places for readings, shared by every open diagram of the server.
#[derive(Debug)]
pub(super) struct CodeReadingPlaces {
    /// For whole texts.
    whole_texts: Arc<Semaphore>,
    /// For operations whose text is read already. They have their own, so that a change on the canvas
    /// never waits for the text of another diagram.
    blocks: Arc<Semaphore>,
}

impl Default for CodeReadingPlaces {
    /// As many of each as the machine has processors but one, and at least one.
    fn default() -> Self {
        let processors = available_parallelism().map_or(1, usize::from);
        Self::new(processors.saturating_sub(1).max(1))
    }
}

impl CodeReadingPlaces {
    fn new(count: usize) -> Self {
        Self {
            whole_texts: Arc::new(Semaphore::new(count)),
            blocks: Arc::new(Semaphore::new(count)),
        }
    }

    /// Waits for a place, first come first served. It is free again once the answer is dropped, which
    /// whoever reads does behind the reading.
    pub(super) async fn take(
        &self,
        reading: CodeReading,
    ) -> Result<Option<OwnedSemaphorePermit>, AppError> {
        let places = match reading {
            CodeReading::Nothing => return Ok(None),
            CodeReading::Blocks => &self.blocks,
            CodeReading::WholeText => &self.whole_texts,
        };
        let place = places.clone().acquire_owned().await;
        place.map(Some).map_err(AppError::internal)
    }
}

#[cfg(test)]
mod tests {
    use futures_util::FutureExt;

    use super::*;

    // AC: RT-06.8
    #[tokio::test]
    async fn rt_06_8_whole_texts_wait_for_each_other_and_hold_up_no_other_batch() {
        let places = CodeReadingPlaces::new(2);
        let first = places.take(CodeReading::WholeText).await.expect("a place");
        let _second = places.take(CodeReading::WholeText).await.expect("a place");
        let mut third = Box::pin(places.take(CodeReading::WholeText));
        assert!(third.as_mut().now_or_never().is_none(), "it waits");

        for reading in [CodeReading::Nothing, CodeReading::Blocks] {
            let place = places.take(reading).now_or_never();
            assert!(matches!(place, Some(Ok(_))), "{reading:?}");
        }
        drop(first);
        assert!(matches!(third.now_or_never(), Some(Ok(Some(_)))));
    }

    #[test]
    fn every_machine_has_a_place() {
        let places = CodeReadingPlaces::default();
        assert!(places.whole_texts.available_permits() >= 1);
        assert!(places.blocks.available_permits() >= 1);
    }
}
