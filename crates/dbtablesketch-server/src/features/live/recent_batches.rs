//! The newest batches of an open diagram, kept in memory: a batch is compared with those its sender
//! had not received, and one that is sent again finds its first answer.

use std::collections::VecDeque;
use std::sync::Arc;

use dbtablesketch_core::protocol::TextChange;

use super::repository::StoredBatch;

/// The most batches a diagram keeps.
const MOST_BATCHES: usize = 500;

/// The most bytes they may take together, about; the newest one stays whatever its size.
const MOST_BYTES: usize = 4 * 1024 * 1024;

/// About what one written field or one id takes.
const WRITTEN_ENTRY_BYTES: usize = 100;

/// Batches whose revisions follow each other, up to the open document's.
#[derive(Default)]
pub(super) struct RecentBatches {
    batches: VecDeque<RecentBatch>,
    bytes: usize,
}

struct RecentBatch {
    batch: Arc<StoredBatch>,
    /// About what it takes, counted once.
    bytes: usize,
}

impl RecentBatches {
    /// Adds the batch right after the newest one, and forgets the oldest ones over the limits. Tells
    /// about how many bytes the batch takes.
    pub(super) fn add(&mut self, batch: Arc<StoredBatch>) -> usize {
        let bytes = approximate_bytes(&batch);
        self.bytes += bytes;
        self.batches.push_back(RecentBatch { batch, bytes });
        while self.batches.len() > 1
            && (self.batches.len() > MOST_BATCHES || self.bytes > MOST_BYTES)
        {
            if let Some(oldest) = self.batches.pop_front() {
                self.bytes -= oldest.bytes;
            }
        }
        bytes
    }

    /// Forgets all of them, when what comes next does not follow them.
    pub(super) fn clear(&mut self) {
        *self = Self::default();
    }

    /// The batch with this id.
    pub(super) fn find(&self, batch_id: &str) -> Option<&Arc<StoredBatch>> {
        self.batches
            .iter()
            .rev()
            .map(|recent| &recent.batch)
            .find(|batch| batch.batch_id == batch_id)
    }

    /// Every batch after `revision`, in order; `None` when an older one of them is forgotten.
    pub(super) fn after(&self, revision: i64) -> Option<Vec<Arc<StoredBatch>>> {
        let oldest = self.batches.front()?;
        (oldest.batch.revision <= revision + 1).then(|| {
            self.batches
                .iter()
                .map(|recent| &recent.batch)
                .filter(|batch| batch.revision > revision)
                .cloned()
                .collect()
        })
    }
}

/// About what edits of a text take.
pub(super) fn code_bytes(code_changes: &[TextChange]) -> usize {
    let bytes = |change: &TextChange| size_of::<TextChange>() + change.insert.len();
    code_changes.iter().map(bytes).sum()
}

fn approximate_bytes(batch: &StoredBatch) -> usize {
    let (written, content) = (&batch.written, &batch.content);
    let entry_count = written.fields.len()
        + written.came.len()
        + written.went.len()
        + content.created_ids.len()
        + content.replaced.len();
    let operations = content
        .operations
        .as_ref()
        .map_or(0, |list| list.get().len());
    // It is written as JSON for every editor anyway, and one that cannot be is told to nobody.
    let schema_change = content.schema_change.as_ref().map_or(0, |change| {
        serde_json::to_vec(change).map_or(0, |json| json.len())
    });
    let code = code_bytes(content.code_changes.as_deref().unwrap_or_default())
        + content.first_text.as_ref().map_or(0, String::len);
    operations + schema_change + code + entry_count * WRITTEN_ENTRY_BYTES
}

#[cfg(test)]
mod tests {
    use dbtablesketch_core::live::WrittenFields;
    use serde_json::value::RawValue;

    use super::*;
    use crate::features::live::repository::BatchContent;

    fn batch(revision: i64, operations: &str) -> Arc<StoredBatch> {
        Arc::new(StoredBatch {
            revision,
            batch_id: format!("batch-{revision}"),
            user_id: None,
            user_name: None,
            content: BatchContent {
                operations: Some(RawValue::from_string(operations.to_owned()).expect("JSON")),
                schema_change: None,
                code_changes: None,
                is_code_written_again: false,
                first_text: None,
                created_ids: Vec::new(),
                updated_at: String::new(),
                connection_id: None,
                replaced: Vec::new(),
            },
            written: WrittenFields::default(),
        })
    }

    fn revisions_after(recent: &RecentBatches, revision: i64) -> Option<Vec<i64>> {
        let batches = recent.after(revision)?;
        Some(batches.iter().map(|batch| batch.revision).collect())
    }

    #[test]
    fn the_batches_after_a_revision_are_all_there_or_none_is_given() {
        let mut recent = RecentBatches::default();
        assert_eq!(revisions_after(&recent, 1), None);
        for revision in 5..=7 {
            recent.add(batch(revision, "[]"));
        }
        assert_eq!(revisions_after(&recent, 3), None);
        assert_eq!(revisions_after(&recent, 4), Some(vec![5, 6, 7]));
        assert_eq!(revisions_after(&recent, 6), Some(vec![7]));
        assert_eq!(revisions_after(&recent, 7), Some(Vec::new()));
        assert_eq!(recent.find("batch-6").map(|batch| batch.revision), Some(6));
        assert!(recent.find("batch-8").is_none());
        recent.clear();
        assert_eq!(revisions_after(&recent, 7), None);
    }

    #[test]
    fn the_oldest_batches_go_over_the_limits_and_the_newest_stays() {
        let mut recent = RecentBatches::default();
        let count = i64::try_from(MOST_BATCHES).expect("a small number");
        for revision in 1..=count + 1 {
            recent.add(batch(revision, "[]"));
        }
        assert!(recent.find("batch-1").is_none());
        assert!(recent.find("batch-2").is_some());

        let large_operations = format!("[\"{}\"]", "a".repeat(MOST_BYTES));
        recent.add(batch(count + 2, &large_operations));
        assert_eq!(recent.batches.len(), 1);
        recent.add(batch(count + 3, "[]"));
        assert_eq!(recent.batches.len(), 1);
        assert_eq!(recent.bytes, 2);
        assert!(recent.find(&format!("batch-{}", count + 3)).is_some());

        // Typed code counts as operations do.
        let mut code = (*batch(count + 4, "[]")).clone();
        code.content.code_changes = Some(vec![TextChange {
            from: 0,
            to: 0,
            insert: "a".repeat(MOST_BYTES),
        }]);
        recent.add(Arc::new(code));
        assert_eq!(recent.batches.len(), 1);
    }
}
