//! The entity tags of `/v1` (AP-10.1), so a program can ask cheaply whether something changed. A tag is
//! a hash of all that decides the answer. A handler compares it only after the checks a 200 has passed
//! (AP-10.2).

use std::iter::once;

use axum::http::header::{CACHE_CONTROL, ETAG};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use sha2::{Digest, Sha256};
use time::OffsetDateTime;

use crate::features::diagrams::repository::DiagramListEntry;
use crate::features::entity_tag::holds_entity_tag;

/// How many bytes of the hash a tag has.
const TAG_BYTE_COUNT: usize = 16;

/// What each answer with a tag says to caches: one person's own copy, and only after asking again.
const TAGGED_CACHE_CONTROL: &str = "private, no-cache";

/// The tag of an answer of this server's version. `answer_parts` begin with the route's path, and are
/// all the answer is made from, or the answer itself.
pub fn entity_tag(answer_parts: &[&str]) -> String {
    entity_tag_of_version(env!("CARGO_PKG_VERSION"), answer_parts)
}

/// Weak, since the answer's bytes also depend on its compression.
fn entity_tag_of_version(server_version: &str, answer_parts: &[&str]) -> String {
    let mut hasher = Sha256::new();
    for part in once(&server_version).chain(answer_parts) {
        // With its length, so that no two lists of parts are hashed as the same bytes.
        hasher.update(part.len().to_be_bytes());
        hasher.update(part.as_bytes());
    }
    let hash_text: String = hasher
        .finalize()
        .iter()
        .take(TAG_BYTE_COUNT)
        .map(|byte| format!("{byte:02x}"))
        .collect();
    format!("W/\"{hash_text}\"")
}

/// The tag of an answer made from a diagram's document, as `answer_form` (the route's path and which
/// form of it) at this revision. The two times tell a diagram from a deleted one that had its id.
pub fn document_entity_tag(
    answer_form: &[&str],
    entry: &DiagramListEntry,
    revision: i64,
    updated_at: OffsetDateTime,
) -> String {
    let revision = revision.to_string();
    let created_at = entry.created_at.unix_timestamp_nanos().to_string();
    let updated_at = updated_at.unix_timestamp_nanos().to_string();
    let document_parts = [entry.id.as_str(), &revision, &created_at, &updated_at];
    entity_tag(&[answer_form, &document_parts].concat())
}

/// The 304 without a body when `If-None-Match` holds the tag, `None` when the answer has to be made.
pub fn not_modified(request_headers: &HeaderMap, entity_tag: &str) -> Option<Response> {
    holds_entity_tag(request_headers, entity_tag)
        .then(|| tagged(entity_tag, StatusCode::NOT_MODIFIED))
}

/// The answer with its tag.
pub fn tagged(entity_tag: &str, answer: impl IntoResponse) -> Response {
    let tag_headers = [(ETAG, entity_tag), (CACHE_CONTROL, TAGGED_CACHE_CONTROL)];
    (tag_headers, answer).into_response()
}

#[cfg(test)]
mod tests {
    use super::entity_tag_of_version;

    // AC: AP-10.1
    #[test]
    fn ap_10_1_two_versions_or_two_lists_of_parts_never_share_a_tag() {
        let entity_tag = entity_tag_of_version("0.5.0", &["/diagrams", "12"]);
        assert_eq!(
            entity_tag,
            entity_tag_of_version("0.5.0", &["/diagrams", "12"])
        );
        for (server_version, answer_parts) in [
            ("0.5.1", &["/diagrams", "12"][..]),
            ("0.5.0", &["/diagrams", "13"]),
            ("0.5.0", &["/diagrams1", "2"]),
            ("0.5.0", &["/diagrams12"]),
            ("0.5.0", &["/diagrams", "12", ""]),
            ("0.5.0/diagrams", &["12"]),
        ] {
            assert_ne!(
                entity_tag,
                entity_tag_of_version(server_version, answer_parts),
                "{server_version} {answer_parts:?}"
            );
        }
    }
}
