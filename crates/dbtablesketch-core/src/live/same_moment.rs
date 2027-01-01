//! What two people did at the same moment (D26, Conflicts): the second had not received the batch of
//! the first when they made theirs, so its `base_revision` is older.

use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::written_fields::{WrittenField, WrittenFields};
use crate::model::Id;
use crate::protocol::{CoreFailure, ErrorCode};

/// A batch that ran before the one that is judged.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EarlierBatch {
    /// The document's revision after it.
    pub revision: u64,
    /// Who made it; none once their account is deleted.
    pub user_id: Option<Id>,
    /// What it wrote.
    pub written: WrittenFields,
}

/// A value of somebody else's that a batch took the place of, as `batch.replaced` lists it. The
/// server stores the list with the batch, to answer the same batch again as the first time.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ReplacedValue {
    /// Who had set it.
    pub user_id: Option<Id>,
    /// The object.
    pub id: Id,
    /// The field, or none for an object they had added.
    pub field: Option<String>,
    /// The row, when the field is `cell`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub row: Option<usize>,
    /// The column, when the field is `cell`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub column_id: Option<Id>,
}

impl ReplacedValue {
    fn of_field(user_id: Option<&Id>, field: &WrittenField) -> Self {
        let cell = field.cell.as_ref();
        Self {
            user_id: user_id.cloned(),
            id: field.id.clone(),
            field: Some(field.field.clone()),
            row: cell.map(|cell| cell.row),
            column_id: cell.map(|cell| cell.column_id.clone()),
        }
    }

    fn of_object(user_id: Option<&Id>, id: &Id) -> Self {
        Self {
            user_id: user_id.cloned(),
            id: id.clone(),
            field: None,
            row: None,
            column_id: None,
        }
    }
}

/// The batches after `base_revision`, newest first. `earlier` is in the order they ran.
fn newest_first(
    earlier: &[EarlierBatch],
    base_revision: u64,
) -> impl Iterator<Item = &EarlierBatch> {
    earlier
        .iter()
        .rev()
        .take_while(move |batch| batch.revision > base_revision)
}

/// The values of others that a batch of `sender_id` with `written` took the place of, among the
/// batches after its `base_revision` (`earlier`, in the order they ran). Of several people who set
/// one value it names the last, since the others were told when that one took the place of theirs.
/// Layout is left out, and so is what the core derived from another change.
pub fn find_replaced(
    written: &WrittenFields,
    sender_id: &str,
    base_revision: u64,
    earlier: &[EarlierBatch],
) -> Vec<ReplacedValue> {
    let mut replaced = Vec::new();
    if written.is_unannounced() {
        return replaced;
    }
    let is_gone = |id: &Id| written.is_whole_document || written.went.contains(id);
    let mut own_fields: HashMap<&Id, Vec<&WrittenField>> = HashMap::new();
    for field in written.fields.iter().filter(|field| field.is_announced()) {
        own_fields.entry(&field.id).or_default().push(field);
    }
    let is_overwritten = |field: &WrittenField| {
        let own = own_fields.get(&field.id);
        own.is_some_and(|own| own.iter().any(|own| own.overwrites(field)))
    };
    // What a newer batch set or took away already.
    let mut settled_fields: HashSet<&WrittenField> = HashSet::new();
    let mut settled_objects: HashSet<&Id> = HashSet::new();
    for batch in newest_first(earlier, base_revision) {
        let user_id = batch.user_id.as_ref();
        let is_own = user_id.is_some_and(|user_id| user_id == sender_id);
        for field in &batch.written.fields {
            if !field.is_announced()
                || settled_objects.contains(&field.id)
                || !settled_fields.insert(field)
                || is_own
            {
                continue;
            }
            let is_cell_gone = field
                .cell
                .as_ref()
                .is_some_and(|cell| written.went.contains(&cell.column_id));
            if is_gone(&field.id) || is_cell_gone || is_overwritten(field) {
                replaced.push(ReplacedValue::of_field(user_id, field));
            }
        }
        if !is_own {
            // In an order of its own, so that the same batch always gives the same answer.
            let mut lost: Vec<&Id> = (batch.written.came.iter())
                .filter(|id| is_gone(id) && !settled_objects.contains(id))
                .collect();
            lost.sort();
            replaced.extend(
                lost.into_iter()
                    .map(|id| ReplacedValue::of_object(user_id, id)),
            );
        }
        settled_objects.extend(&batch.written.went);
        if batch.written.is_whole_document {
            // It took the place of everything before it.
            break;
        }
    }
    replaced
}

/// The batch of somebody else that is the reason why a batch of `sender_id` failed: the one that
/// deleted the object the failure names, or the last that changed it. None when nobody else after
/// `base_revision` has to do with it.
pub fn find_reason<'earlier>(
    failure: &CoreFailure,
    sender_id: &str,
    base_revision: u64,
    earlier: &'earlier [EarlierBatch],
) -> Option<&'earlier EarlierBatch> {
    let is_other = |batch: &&EarlierBatch| batch.user_id.as_ref().is_none_or(|id| id != sender_id);
    if failure.code == ErrorCode::Locked {
        return newest_first(earlier, base_revision)
            .filter(is_other)
            .find(|batch| batch.written.is_about_lock());
    }
    let details = failure.details.as_ref()?;
    let id = details.get("id").and_then(Value::as_str);
    if failure.code == ErrorCode::NotFound {
        let id = id?;
        return newest_first(earlier, base_revision)
            .find(|batch| batch.written.is_whole_document || batch.written.went.contains(id))
            .filter(is_other);
    }
    // The columns say more than the table or the enum they are named beside.
    let columns = details.get("column_ids").and_then(Value::as_array);
    let column_ids: Vec<&str> = (columns.into_iter().flatten())
        .chain(details.get("column_id"))
        .filter_map(Value::as_str)
        .collect();
    let ids = if column_ids.is_empty() {
        id.into_iter().collect()
    } else {
        column_ids
    };
    newest_first(earlier, base_revision)
        .filter(is_other)
        .find(|batch| {
            batch.written.is_whole_document || ids.iter().any(|id| batch.written.is_about(id))
        })
}
