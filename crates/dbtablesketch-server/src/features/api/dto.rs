//! The wire shapes of `/v1`. They are a promise (decision D29), so they are its own and not those of
//! `/api`, which change with the app.

use axum::extract::FromRef;
use serde::Serialize;
use serde_json::value::RawValue;

use crate::error::AppError;
use crate::features::access::level::AccessLevel;
use crate::features::auth::guards::percent_encoded;
use crate::features::diagrams::dto::wire_time;
use crate::features::diagrams::repository::{DiagramListEntry, StoredDiagram};
use crate::features::proposals::proposal::{ChangeCounts, Decision, ProposalState};
use crate::features::proposals::service::SeenProposal;
use crate::features::sharing::routes::{EMBED_PATH_PREFIX, SHARED_VIEW_PATH_PREFIX};
use crate::state::AppState;

/// What the editor's page paths start with, before the diagram's id.
const EDITOR_PATH_PREFIX: &str = "/d/";

/// The envelope of every JSON answer that is no error (AP-09.1).
#[derive(Debug, Serialize)]
pub struct DataBody<Data> {
    /// What was asked for.
    pub data: Data,
}

/// The envelope of one page of a list (AP-02.1).
#[derive(Debug, Serialize)]
pub struct PageBody<Entry> {
    /// The entries of the page.
    pub data: Vec<Entry>,
    /// What goes into `?cursor=` for the next page, `null` on the last one.
    pub next_cursor: Option<String>,
}

/// Makes the addresses of the app's pages (AP-03.2): they start with the public URL and are paths
/// without one, whatever the request calls the server.
#[derive(Clone, Debug)]
pub struct PublicAddresses {
    /// The public URL without a slash at its end, empty when it is not set.
    base: String,
}

impl FromRef<AppState> for PublicAddresses {
    fn from_ref(state: &AppState) -> Self {
        let public_url = state.public_url.as_deref().unwrap_or_default();
        Self {
            base: public_url.trim_end_matches('/').to_owned(),
        }
    }
}

impl PublicAddresses {
    /// Whether they are paths, since the server has no public URL.
    pub fn are_paths(&self) -> bool {
        self.base.is_empty()
    }

    /// The address of the start page, which opens a link that holds a schema (PG-04).
    pub fn start_page(&self) -> String {
        format!("{}/", self.base)
    }

    /// The address of a page. An id may be any text, so it is encoded as one part of the path.
    fn page(&self, path_prefix: &str, id: &str) -> String {
        format!("{}{path_prefix}{}", self.base, percent_encoded(id))
    }

    /// The editor's page of a diagram with the review of this proposal (PR-02.3).
    fn proposal_page(&self, diagram_id: &str, proposal_id: &str) -> String {
        let editor_page = self.page(EDITOR_PATH_PREFIX, diagram_id);
        format!("{editor_page}?proposal={}", percent_encoded(proposal_id))
    }
}

/// What one diagram is, without its schema (AP-03.1). It names no person, folder or grant.
#[derive(Debug, Serialize)]
pub struct V1DiagramBody {
    /// The diagram's id.
    pub id: String,
    /// Its name.
    pub name: String,
    /// Its description, empty when it has none.
    pub description: String,
    /// Its SQL dialect, `postgresql` for example.
    pub dialect: String,
    /// 1 when created, one more at each change.
    pub revision: i64,
    /// How many tables it has.
    pub table_count: i64,
    /// When it was created, as RFC 3339 text.
    pub created_at: String,
    /// When it was last changed, as RFC 3339 text.
    pub updated_at: String,
    /// `private` or `public`.
    pub visibility: &'static str,
    /// What the token's person may do with it (TM-03.3).
    pub access: AccessLevel,
    /// The editor's page.
    pub url: String,
    /// The link of a public diagram (SH-02.3), `null` for a private one.
    pub share_url: Option<String>,
    /// The page a public diagram's embed shows (SH-03.1), `null` for a private one.
    pub embed_url: Option<String>,
}

impl V1DiagramBody {
    /// The answer for a diagram as the list has it.
    pub fn from_entry(
        entry: DiagramListEntry,
        public_addresses: &PublicAddresses,
    ) -> Result<Self, AppError> {
        let share_page = |path_prefix: &str| {
            let share_id = entry.access.share_id.as_ref()?;
            Some(public_addresses.page(path_prefix, share_id.as_str()))
        };
        Ok(Self {
            url: public_addresses.page(EDITOR_PATH_PREFIX, &entry.id),
            share_url: share_page(SHARED_VIEW_PATH_PREFIX),
            embed_url: share_page(EMBED_PATH_PREFIX),
            id: entry.id,
            name: entry.list_fields.name,
            description: entry.list_fields.description,
            dialect: entry.list_fields.dialect,
            revision: entry.revision,
            table_count: entry.list_fields.table_count,
            created_at: wire_time(entry.created_at)?,
            updated_at: wire_time(entry.updated_at)?,
            visibility: entry.access.visibility.as_str(),
            access: entry.level,
        })
    }
}

/// One diagram with everything that is drawn (AP-05.1), and nothing that stands beside the document
/// (AP-05.3).
#[derive(Debug, Serialize)]
pub struct WholeDocumentBody {
    /// 1 when created, one more at each change.
    pub revision: i64,
    /// When it was last changed, as RFC 3339 text.
    pub updated_at: String,
    /// The document as it is stored, not read and written again.
    pub document: Box<RawValue>,
}

impl WholeDocumentBody {
    /// The answer for a stored diagram.
    pub fn from_stored(stored: StoredDiagram) -> Result<Self, AppError> {
        Ok(Self {
            revision: stored.revision,
            updated_at: wire_time(stored.updated_at)?,
            document: RawValue::from_string(stored.document).map_err(AppError::internal)?,
        })
    }
}

/// What a proposal is and what became of it, without its patch (AP-07.4). It names no person, neither the
/// sender nor who decided. Not `Debug`, so its texts stay out of every log line.
#[derive(Serialize)]
pub struct V1ProposalBody {
    /// The proposal's id.
    pub id: String,
    /// The diagram it is for.
    pub diagram_id: String,
    /// Its title.
    pub title: String,
    /// Its message, `null` without one.
    pub message: Option<String>,
    /// `open`, `applied`, `declined` or `expired`.
    pub state: ProposalState,
    /// When it was sent, as RFC 3339 text.
    pub created_at: String,
    /// When it expires, or did, as RFC 3339 text, if nobody decides before.
    pub expires_at: String,
    /// When somebody decided, as RFC 3339 text, `null` while nobody has.
    pub closed_at: Option<String>,
    /// Why it was declined, `null` without a reason.
    pub decline_reason: Option<String>,
    /// The diagram's revision with the changes, `null` for one that is not applied.
    pub applied_revision: Option<i64>,
    /// The version tagged just before they were applied, `null` for one that is not applied and once
    /// that version is deleted.
    pub applied_version_id: Option<String>,
    /// How many changes it had when it was sent.
    pub counts: ChangeCounts,
    /// The page where a person reviews it.
    pub url: String,
}

impl V1ProposalBody {
    /// The answer for a proposal as it was just read.
    pub fn from_seen(
        seen: SeenProposal,
        public_addresses: &PublicAddresses,
    ) -> Result<Self, AppError> {
        let SeenProposal { entry, state } = seen;
        let closed_at = entry.closing.as_ref().map(|closing| closing.closed_at);
        let (decline_reason, applied_revision, applied_version_id) =
            match entry.closing.map(|closing| closing.decision) {
                Some(Decision::Applied {
                    revision,
                    version_id,
                }) => (None, Some(revision), version_id),
                Some(Decision::Declined { reason }) => (reason, None, None),
                None => (None, None, None),
            };
        Ok(Self {
            url: public_addresses.proposal_page(&entry.diagram_id, &entry.id),
            id: entry.id,
            diagram_id: entry.diagram_id,
            title: entry.title,
            message: entry.message,
            state,
            created_at: wire_time(entry.created_at)?,
            expires_at: wire_time(entry.expires_at)?,
            closed_at: closed_at.map(wire_time).transpose()?,
            decline_reason,
            applied_revision,
            applied_version_id,
            counts: entry.counts,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::{EDITOR_PATH_PREFIX, PublicAddresses};

    // AC: AP-03.2
    #[test]
    fn ap_03_2_an_id_of_any_text_is_one_part_of_the_address() {
        let public_addresses = PublicAddresses {
            base: "https://diagrams.example.com".to_owned(),
        };
        for (id, part) in [
            ("0b9c-shop_1", "0b9c-shop_1"),
            ("\u{e4} 1", "%C3%A4%201"),
            ("a/b?c#d", "a%2Fb%3Fc%23d"),
        ] {
            assert_eq!(
                public_addresses.page(EDITOR_PATH_PREFIX, id),
                format!("https://diagrams.example.com/d/{part}")
            );
            assert_eq!(
                public_addresses.proposal_page(id, id),
                format!("https://diagrams.example.com/d/{part}?proposal={part}")
            );
        }
    }
}
