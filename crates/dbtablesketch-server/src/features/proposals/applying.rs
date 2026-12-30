//! What applying a proposal needs beside the live diagram it goes through (PR-04.1): what the browser sends,
//! and the review that is made again on the diagram as it is at that moment. Only what a person saw is
//! applied, so its digest has to be the one they sent (D30, Against a newer document).

use std::borrow::Cow;
use std::sync::Arc;

use serde::Deserialize;
use serde_json::Value;
use serde_json::value::RawValue;

use super::tried_patch::review_operations;
use crate::error::{AppError, FieldError};
use crate::features::auth::clock::Clock;
use crate::features::diagram_making::run_on_import_thread;
use crate::features::discussions::service::is_uuid_v7;

/// What the version from before a proposal is named, before the proposal's title (VH-07.1). With the
/// longest title it is as long as a version's name may be.
const VERSION_NAME_BEGINNING: &str = "Before applying: ";

/// How many characters a digest has, SHA-256 in lowercase hex.
const DIGEST_CHARACTERS: usize = 64;

const BATCH_ID_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("batch_id"),
    code: "batch_id_invalid",
    message: "Give a new UUID v7 in lowercase.",
};

const BATCH_ID_TAKEN: FieldError = FieldError {
    field: Cow::Borrowed("batch_id"),
    code: "batch_id_taken",
    message: "The diagram has a change with this id already. Give a new one.",
};

const DIGEST_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("digest"),
    code: "digest_invalid",
    message: "Give the digest of the review.",
};

/// The body of `POST .../apply` (PR-04.1). Any JSON value is read, so a wrong one has its own error code.
#[derive(Debug, Deserialize)]
pub struct ApplyRequest {
    /// The id the tab chose for the batch, by which it knows its own undo step (PR-04.4).
    #[serde(default)]
    pub batch_id: Value,
    /// The `digest` of the review the person saw.
    #[serde(default)]
    pub digest: Value,
}

impl ApplyRequest {
    /// The order to apply this proposal; 422 `invalid_fields` with every field that is wrong.
    pub fn read(&self, proposal_id: &str) -> Result<ApplyOrder, AppError> {
        let batch_id = self.batch_id.as_str().filter(|id| is_uuid_v7(id));
        let digest = self.digest.as_str().filter(|digest| is_digest(digest));
        match (batch_id, digest) {
            (Some(batch_id), Some(digest)) => Ok(ApplyOrder {
                proposal_id: proposal_id.to_owned(),
                batch_id: batch_id.to_owned(),
                seen_digest: digest.to_owned(),
            }),
            (batch_id, digest) => Err(AppError::InvalidFields(
                [
                    batch_id.is_none().then_some(BATCH_ID_INVALID),
                    digest.is_none().then_some(DIGEST_INVALID),
                ]
                .into_iter()
                .flatten()
                .collect(),
            )),
        }
    }
}

fn is_digest(text: &str) -> bool {
    text.len() == DIGEST_CHARACTERS
        && text
            .bytes()
            .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
}

/// A person's order to apply a proposal, its fields checked.
#[derive(Clone, Debug)]
pub struct ApplyOrder {
    /// The proposal.
    pub proposal_id: String,
    /// The id of the batch, unique in the diagram.
    pub batch_id: String,
    /// The digest of the review the person saw.
    pub seen_digest: String,
}

/// What applying a proposal made.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AppliedRevision {
    /// The diagram's revision with the changes.
    pub revision: i64,
    /// The version tagged just before them.
    pub version_id: String,
}

/// The name of the version that is tagged before the proposal with this title is applied.
pub(crate) fn version_name_before(proposal_title: &str) -> String {
    format!("{VERSION_NAME_BEGINNING}{proposal_title}")
}

/// The 422 for a batch id that the diagram has: that batch is no second apply.
pub(crate) fn batch_id_taken() -> AppError {
    AppError::InvalidFields(vec![BATCH_ID_TAKEN])
}

/// A stored patch that does on its diagram exactly what was seen.
pub(crate) struct ReviewedPatch {
    /// The operations as they are stored, to run as a batch.
    pub(crate) operations: Box<RawValue>,
    /// The document they were reviewed on, as it was given.
    pub(crate) document: String,
}

/// Makes the review of the stored patch on this document, and compares it with what was seen. 409
/// `proposal_does_not_fit` with the operation that does not run, 409 `no_changes` when nothing would
/// differ, and 409 `review_outdated` when something else would than what was seen. As [`try_patch`] it
/// needs a place among the imports.
///
/// [`try_patch`]: super::tried_patch::try_patch
pub(crate) async fn review_before_applying(
    document: String,
    patch: String,
    seen_digest: String,
    clock: Arc<dyn Clock>,
    max_diagram_bytes: usize,
) -> Result<ReviewedPatch, AppError> {
    run_on_import_thread(move || {
        // The causes are left out, since they can quote the patch and go to the log.
        let not_readable = || AppError::internal("a stored patch is not readable");
        let operations: Value = serde_json::from_str(&patch).map_err(|_| not_readable())?;
        let (review, _) = review_operations(&document, operations, false, clock, max_diagram_bytes)
            .map_err(as_applying_answers)?;
        if review["digest"] != seen_digest {
            return Err(AppError::ReviewOutdated);
        }
        Ok(ReviewedPatch {
            operations: RawValue::from_string(patch).map_err(|_| not_readable())?,
            document,
        })
    })
    .await?
}

/// The same refusals have other answers here than for a program that sends a patch: nothing is wrong with
/// the request, but with the diagram as it is now.
fn as_applying_answers(error: AppError) -> AppError {
    match error {
        AppError::InvalidSchema {
            message,
            operation_index,
            ..
        } => AppError::ProposalDoesNotFit {
            message,
            operation_index,
        },
        AppError::NoChanges => AppError::NothingToApply,
        error => error,
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::features::proposals::proposal_texts::TITLE_MAX_CHARACTERS;
    use crate::features::versions::service::VERSION_NAME_MAX_CHARACTERS;

    const SOME_ID: &str = "0193b8a0-0000-7000-8000-000000000001";

    // AC: VH-07.1
    #[test]
    fn vh_07_1_the_longest_title_fits_the_name_of_a_version() {
        let name = version_name_before(&"\u{1f600}".repeat(TITLE_MAX_CHARACTERS));
        assert!(name.chars().count() <= VERSION_NAME_MAX_CHARACTERS);
    }

    #[test]
    fn an_order_has_an_id_and_a_digest_and_names_each_that_is_wrong() {
        let digest = "0f".repeat(32);
        let read = |batch_id: Value, digest: Value| ApplyRequest { batch_id, digest }.read("one");
        let order = read(json!(SOME_ID), json!(digest)).expect("both are right");
        assert_eq!(
            (order.proposal_id, order.batch_id, order.seen_digest),
            ("one".to_owned(), SOME_ID.to_owned(), digest.clone())
        );
        for (batch_id, digest, expected_errors) in [
            (Value::Null, json!(digest), vec![BATCH_ID_INVALID]),
            (
                json!(SOME_ID.to_uppercase().replace('0', "A")),
                json!(digest),
                vec![BATCH_ID_INVALID],
            ),
            (json!(SOME_ID), Value::Null, vec![DIGEST_INVALID]),
            (
                json!(SOME_ID),
                json!(digest.to_uppercase()),
                vec![DIGEST_INVALID],
            ),
            (json!(SOME_ID), json!(digest[1..]), vec![DIGEST_INVALID]),
            (json!(7), json!([]), vec![BATCH_ID_INVALID, DIGEST_INVALID]),
        ] {
            match read(batch_id, digest) {
                Err(AppError::InvalidFields(field_errors)) => {
                    assert_eq!(field_errors, expected_errors);
                }
                _ => panic!("{expected_errors:?} are found"),
            }
        }
    }
}
