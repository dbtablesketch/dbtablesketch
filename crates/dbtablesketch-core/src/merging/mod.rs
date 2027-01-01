//! Merging changes made elsewhere (PG-19, D33): `base` is what both sides began with, `mine` the open
//! document and `other` what is in its place now. All three are compared as JSON, object by object
//! (by id) and field by field, so a field added to the model is merged without a change here.

mod apply_merge;
mod broken_rules;
mod conflicts;
mod differences;
mod merge_documents;
mod merge_requests;
mod merged_places;
mod merged_text;
mod pieces;
mod three_documents;

pub(crate) use apply_merge::merge_apply_request;
pub(crate) use merge_requests::merge_review_request;

#[cfg(test)]
mod every_field_tests;
#[cfg(test)]
mod merge_tests;
#[cfg(all(test, feature = "dbml-import"))]
mod random_pairs_tests;
