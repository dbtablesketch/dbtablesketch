//! Where proposals are stored (PR-01.4, PR-06) on a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set): the limit, the expiry, the decisions, and what a deletion
//! takes along. Every call is told the time, so the tests stand at any second. No assertion message
//! prints a title, a message or a reason.

mod common;

use std::collections::BTreeMap;
use std::sync::Arc;

use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::access::level::{AccessLevel, LevelCheck};
use dbtablesketch_server::features::api::idempotency::{
    KeyState, KeyedRequest, MadeByKey, WhileFirstRuns,
};
use dbtablesketch_server::features::proposals::proposal::{
    ChangeCounts, Closing, Decision, MOST_OPEN_PROPOSALS, ProposalEntry, ProposalState, SentThrough,
};
use dbtablesketch_server::features::proposals::repository::{
    AddOutcome, DeclineOutcome, NewProposal, ProposalList, ProposalPage, ProposalRepository,
    ReopenOutcome,
};
use time::{Duration, OffsetDateTime};

use common::discussion_steps::{grant_member, numbered_id, owner_user_id};
use common::fixed_now;
use common::sharing_server::{LIBRARY_DOCUMENT, LIBRARY_ID, SharingServer};
use common::team_server::MEMBER_USER_ID;
use common::v1_requests::make_api_token;

const TITLE: &str = "Add the due date";
const MESSAGE: &str = "Loans need one.";
const REASON: &str = "It is in the plan of next month.";
const PATCH: &str = r#"[{"op":"table.delete","id":"books"}]"#;
const FIRST_CHANGES: &str = r#"{"added":[],"changed":[],"removed":[],"schemas":{}}"#;

const COUNTS: ChangeCounts = ChangeCounts {
    added: 1,
    changed: 2,
    removed: 3,
    layout: 4,
};

/// A second diagram of the owner.
const OTHER_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000702";

/// The owner's library, on which the member has comment, and the store.
struct Library {
    server: SharingServer,
    owner_user_id: String,
    proposals: Arc<dyn ProposalRepository>,
}

impl Library {
    async fn start(test_name: &str) -> Self {
        let server = SharingServer::start(&format!("proposal-store-{test_name}")).await;
        grant_member(&server, LIBRARY_ID, AccessLevel::Comment).await;
        Self {
            owner_user_id: owner_user_id(&server).await,
            proposals: server.state().proposals,
            server,
        }
    }

    fn owner_may_edit(&self) -> LevelCheck<'_> {
        LevelCheck::new(&self.owner_user_id, AccessLevel::Edit)
    }

    /// Stores the member's proposal with this number, sent at this time.
    async fn send(&self, number: u64, sent_at: OffsetDateTime) -> Option<ProposalEntry> {
        let outcome = self
            .proposals
            .add_proposal(member_may_comment(), new_proposal(number, sent_at), None)
            .await
            .expect("the store answers");
        match outcome {
            AddOutcome::Added(entry) => Some(*entry),
            AddOutcome::TooManyOpen => None,
        }
    }

    async fn sent(&self, number: u64, sent_at: OffsetDateTime) -> ProposalEntry {
        self.send(number, sent_at)
            .await
            .expect("the proposal is stored")
    }

    async fn decline(
        &self,
        number: u64,
        reason: Option<&str>,
        now: OffsetDateTime,
    ) -> DeclineOutcome {
        self.proposals
            .decline_proposal(
                self.owner_may_edit(),
                LIBRARY_ID,
                &numbered_id(number),
                reason,
                now,
            )
            .await
            .expect("the store answers")
    }

    async fn declined(&self, number: u64, now: OffsetDateTime) -> ProposalEntry {
        match self.decline(number, Some(REASON), now).await {
            DeclineOutcome::Declined(entry) => *entry,
            DeclineOutcome::NotOpen(_) => panic!("the proposal was open"),
        }
    }

    async fn reopen(&self, number: u64, now: OffsetDateTime) -> ReopenOutcome {
        self.proposals
            .reopen_proposal(self.owner_may_edit(), LIBRARY_ID, &numbered_id(number), now)
            .await
            .expect("the store answers")
    }

    async fn reopened(&self, number: u64, now: OffsetDateTime) -> ProposalEntry {
        match self.reopen(number, now).await {
            ReopenOutcome::Reopened(entry) => *entry,
            _ => panic!("the proposal was closed and there is room"),
        }
    }

    async fn delete(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        number: u64,
    ) -> Result<(), AppError> {
        self.proposals
            .delete_proposal(level_check, diagram_id, &numbered_id(number))
            .await
    }

    async fn find(&self, number: u64) -> Option<ProposalEntry> {
        self.proposals
            .find_proposal_entry(&numbered_id(number))
            .await
            .expect("the store answers")
    }

    /// The ids of a page of a list, and nothing else of it.
    async fn ids_after(
        &self,
        list: ProposalList,
        after: Option<&str>,
        most: i64,
        now: OffsetDateTime,
    ) -> Vec<String> {
        self.proposals
            .list_proposals(LIBRARY_ID, list, ProposalPage { after, most }, now)
            .await
            .expect("the store answers")
            .into_iter()
            .map(|entry| entry.id)
            .collect()
    }

    async fn ids(&self, list: ProposalList, now: OffsetDateTime) -> Vec<String> {
        self.ids_after(list, None, 50, now).await
    }

    async fn open_count(&self, now: OffsetDateTime) -> i64 {
        self.proposals
            .count_open_proposals(LIBRARY_ID, now)
            .await
            .expect("the store answers")
    }

    /// Makes the proposal one that the owner applied at revision 2, with this version.
    async fn set_applied(&self, number: u64, version_id: &str) {
        let changed = self
            .server
            .database
            .execute(
                "UPDATE proposals SET state = 'applied', closed_at = '2026-12-14T09:30:00Z', \
                 closed_by = ?, applied_revision = 2, applied_version_id = ? WHERE id = ?",
                &[&self.owner_user_id, version_id, &numbered_id(number)],
            )
            .await;
        assert_eq!(changed, 1);
    }

    /// Every row of every table but the proposals.
    async fn everything_else(&self) -> BTreeMap<String, Vec<String>> {
        let mut contents = self.server.database.contents().await;
        contents.remove("proposals").expect("the table is there");
        contents
    }
}

fn member_may_comment() -> LevelCheck<'static> {
    LevelCheck::new(MEMBER_USER_ID, AccessLevel::Comment)
}

fn new_proposal(number: u64, sent_at: OffsetDateTime) -> NewProposal {
    NewProposal {
        id: numbered_id(number),
        diagram_id: LIBRARY_ID.to_owned(),
        title: TITLE.to_owned(),
        message: Some(MESSAGE.to_owned()),
        patch: PATCH.to_owned(),
        first_changes: FIRST_CHANGES.to_owned(),
        counts: COUNTS,
        sent_through: SentThrough::Api,
        created_at: sent_at,
    }
}

fn error_code<Answer>(result: Result<Answer, AppError>) -> &'static str {
    result.err().expect("the store refuses").code()
}

/// The decision of a closed proposal, with who made it.
fn closing_of(entry: &ProposalEntry) -> &Closing {
    entry.closing.as_ref().expect("somebody decided")
}

#[tokio::test]
async fn a_sent_proposal_is_read_as_it_was_sent_and_changes_nothing_else() {
    let library = Library::start("sent").await;
    let before = library.everything_else().await;
    let sent = library.sent(1, fixed_now()).await;
    assert!(sent.title == TITLE && sent.message.as_deref() == Some(MESSAGE));
    assert_eq!(sent.diagram_id, LIBRARY_ID);
    assert_eq!(sent.counts, COUNTS);
    assert_eq!(sent.sent_through, SentThrough::Api);
    assert_eq!(sent.created_at, fixed_now());
    let sender = sent.sent_by.as_ref().expect("the sender has an account");
    assert_eq!(sender.id, MEMBER_USER_ID);
    assert!(sent.closing.is_none());

    let found = library
        .proposals
        .find_proposal(LIBRARY_ID, &numbered_id(1))
        .await
        .expect("the store answers")
        .expect("the proposal is there");
    assert!(found.entry == sent && library.find(1).await.as_ref() == Some(&sent));
    assert_eq!(found.patch, PATCH);
    assert_eq!(found.first_changes, FIRST_CHANGES);
    let under_another = library
        .proposals
        .find_proposal(OTHER_DIAGRAM_ID, &numbered_id(1))
        .await
        .expect("the store answers");
    assert!(under_another.is_none());
    assert!(library.everything_else().await == before, "only a proposal");
}

// AC: PR-06.1
#[tokio::test]
async fn pr_06_1_an_open_proposal_is_expired_from_the_second_30_days_after_it_was_sent() {
    let library = Library::start("expiry").await;
    // Within a second, where two times as texts are not in their order.
    let sent_at = fixed_now() + Duration::milliseconds(250);
    let sent = library.sent(1, sent_at).await;
    let expiry = fixed_now() + Duration::days(30);
    assert_eq!(sent.expires_at, expiry);

    let last_moments = [
        expiry - Duration::seconds(1),
        expiry - Duration::milliseconds(1),
    ];
    for now in last_moments {
        assert_eq!(sent.state_at(now), ProposalState::Open);
        assert_eq!(library.open_count(now).await, 1);
        assert_eq!(library.ids(ProposalList::Open, now).await, [numbered_id(1)]);
        assert!(library.ids(ProposalList::Closed, now).await.is_empty());
    }
    for now in [expiry, expiry + Duration::milliseconds(500)] {
        assert_eq!(sent.state_at(now), ProposalState::Expired);
        assert_eq!(library.open_count(now).await, 0);
        assert!(library.ids(ProposalList::Open, now).await.is_empty());
        assert_eq!(
            library.ids(ProposalList::Closed, now).await,
            [numbered_id(1)]
        );
        let DeclineOutcome::NotOpen(entry) = library.decline(1, None, now).await else {
            panic!("an expired proposal cannot be declined");
        };
        assert_eq!(entry.state_at(now), ProposalState::Expired);
        assert!(*entry == sent, "nothing is written");
    }
    let last_moment = expiry - Duration::seconds(1);
    let declined = library.declined(1, last_moment).await;
    assert_eq!(declined.state_at(expiry), ProposalState::Declined);
}

// AC: PR-06.2
#[tokio::test]
async fn pr_06_2_reopening_gives_30_days_from_that_moment() {
    let library = Library::start("reopened").await;
    let day = Duration::days(1);
    for number in 1..=2 {
        library.sent(number, fixed_now()).await;
    }
    // One with 28 days left, and one that expired 10 days ago.
    library.declined(1, fixed_now() + day).await;
    for (number, now) in [(1, fixed_now() + day * 2), (2, fixed_now() + day * 40)] {
        let reopened = library.reopened(number, now).await;
        let expiry = now + day * 30;
        assert_eq!(reopened.expires_at, expiry, "{number}");
        assert_eq!(reopened.created_at, fixed_now(), "{number}");
        let last_moment = expiry - Duration::seconds(1);
        assert_eq!(reopened.state_at(last_moment), ProposalState::Open);
        assert_eq!(reopened.state_at(expiry), ProposalState::Expired);

        // An open one gets no more time.
        let ReopenOutcome::AlreadyOpen(entry) = library.reopen(number, now + day).await else {
            panic!("{number}: the proposal is open");
        };
        assert!(*entry == reopened, "{number}: nothing is written");
        assert!(library.find(number).await == Some(reopened), "{number}");
    }
}

// AC: PR-06.3
#[tokio::test]
async fn pr_06_3_a_closed_proposal_stays_until_it_or_its_diagram_is_deleted() {
    let library = Library::start("deleted").await;
    let version_id = library.server.tag_version("Before", "", 1).await;
    for number in 1..=3 {
        library.sent(number, fixed_now()).await;
    }
    library.set_applied(1, &version_id).await;
    library.declined(2, fixed_now()).await;
    let years_later = fixed_now() + Duration::days(3_000);
    assert_eq!(
        library.ids(ProposalList::Closed, years_later).await,
        [numbered_id(3), numbered_id(2), numbered_id(1)]
    );

    let before = library.everything_else().await;
    let deleted = library
        .delete(library.owner_may_edit(), LIBRARY_ID, 1)
        .await;
    assert!(deleted.is_ok());
    assert!(
        library.everything_else().await == before,
        "the diagram and the version stay"
    );
    assert!(library.find(1).await.is_none());
    let again = library
        .delete(library.owner_may_edit(), LIBRARY_ID, 1)
        .await;
    assert_eq!(error_code(again), "not_found");
    assert_eq!(
        library.ids(ProposalList::Closed, years_later).await,
        [numbered_id(3), numbered_id(2)]
    );

    let database = &library.server.database;
    database
        .execute("DELETE FROM diagrams WHERE id = ?", &[LIBRARY_ID])
        .await;
    assert_eq!(
        database.count("SELECT COUNT(*) FROM proposals", &[]).await,
        0
    );
}

// AC: PR-01.4
#[tokio::test]
async fn pr_01_4_a_diagram_has_at_most_100_open_proposals() {
    let library = Library::start("limit").await;
    let most = u64::try_from(MOST_OPEN_PROPOSALS).expect("a small number");
    assert_eq!(most, 100);
    let now = fixed_now() + Duration::days(30);
    // Expired by now, so it does not count.
    library.sent(1, fixed_now()).await;
    for number in 2..=most + 1 {
        library.sent(number, now).await;
    }
    assert_eq!(library.open_count(now).await, MOST_OPEN_PROPOSALS);

    assert!(library.send(500, now).await.is_none(), "one too many");
    assert!(library.find(500).await.is_none(), "nothing is stored");
    let expired = library.find(1).await;
    assert!(matches!(
        library.reopen(1, now).await,
        ReopenOutcome::TooManyOpen
    ));
    assert!(library.find(1).await == expired, "nothing is written");

    library.declined(2, now).await;
    library.reopened(1, now).await;
    assert!(library.send(500, now).await.is_none(), "again too many");
    let deleted = library.delete(member_may_comment(), LIBRARY_ID, 3).await;
    assert!(deleted.is_ok());
    library.sent(500, now).await;
    assert_eq!(library.open_count(now).await, MOST_OPEN_PROPOSALS);
}

#[tokio::test]
async fn a_list_is_read_in_pages_from_the_newest() {
    let library = Library::start("pages").await;
    for number in 1..=5 {
        library.sent(number, fixed_now()).await;
    }
    library.declined(3, fixed_now()).await;
    let open = ProposalList::Open;
    let first_page = library.ids_after(open, None, 2, fixed_now()).await;
    assert_eq!(first_page, [numbered_id(5), numbered_id(4)]);
    let after = Some(first_page[1].as_str());
    let second_page = library.ids_after(open, after, 2, fixed_now()).await;
    assert_eq!(second_page, [numbered_id(2), numbered_id(1)]);
    let after = Some(second_page[1].as_str());
    let third_page = library.ids_after(open, after, 2, fixed_now()).await;
    assert!(third_page.is_empty());
}

// AC: PR-04.5
#[tokio::test]
async fn pr_04_5_a_declined_proposal_has_who_when_and_the_reason() {
    let library = Library::start("declined").await;
    for number in 1..=2 {
        library.sent(number, fixed_now()).await;
    }
    let before = library.everything_else().await;
    let now = fixed_now() + Duration::hours(3);
    let declined = library.declined(1, now).await;
    let closing = closing_of(&declined);
    assert_eq!(closing.closed_at, now);
    let closed_by = closing.closed_by.as_ref().expect("the owner's account");
    assert_eq!(closed_by.id, library.owner_user_id);
    assert!(
        matches!(&closing.decision, Decision::Declined { reason } if reason.as_deref() == Some(REASON))
    );
    let DeclineOutcome::Declined(without_reason) = library.decline(2, None, now).await else {
        panic!("the proposal was open");
    };
    assert!(matches!(
        closing_of(&without_reason).decision,
        Decision::Declined { reason: None }
    ));
    assert!(
        library.everything_else().await == before,
        "the diagram stays"
    );
}

// AC: PR-04.6
#[tokio::test]
async fn pr_04_6_reopening_clears_the_decision() {
    let library = Library::start("cleared").await;
    let version_id = library.server.tag_version("Before", "", 1).await;
    let mut sent = Vec::new();
    for number in 1..=2 {
        sent.push(library.sent(number, fixed_now()).await);
    }
    library.set_applied(1, &version_id).await;
    let applied = library.find(1).await.expect("the proposal is there");
    assert!(matches!(
        &closing_of(&applied).decision,
        Decision::Applied { revision: 2, version_id: Some(stored) } if *stored == version_id
    ));
    // Without its version it is still applied.
    let database = &library.server.database;
    database
        .execute("DELETE FROM diagram_versions WHERE id = ?", &[&version_id])
        .await;
    let applied = library.find(1).await.expect("the proposal is there");
    assert!(matches!(
        closing_of(&applied).decision,
        Decision::Applied {
            revision: 2,
            version_id: None
        }
    ));
    library.declined(2, fixed_now()).await;

    for (number, sent) in (1..).zip(sent) {
        let reopened = library.reopened(number, fixed_now()).await;
        assert!(reopened == sent, "{number}: as it was sent");
    }
    let cleared_count = database
        .count(
            "SELECT COUNT(*) FROM proposals WHERE closed_at IS NULL AND closed_by IS NULL \
             AND decline_reason IS NULL AND applied_revision IS NULL \
             AND applied_version_id IS NULL",
            &[],
        )
        .await;
    assert_eq!(cleared_count, 2);
}

// AC: PR-04.7
#[tokio::test]
async fn pr_04_7_of_two_decisions_at_the_same_moment_the_second_finds_the_first() {
    let library = Arc::new(Library::start("moment").await);
    library.sent(1, fixed_now()).await;
    let database = &library.server.database;
    let held_diagram = database.hold_diagram(LIBRARY_ID).await;
    let decisions = ["first", "second"].map(|reason| {
        let library = library.clone();
        tokio::spawn(async move { library.decline(1, Some(reason), fixed_now()).await })
    });
    database.wait_for_waiting_writes(2).await;
    held_diagram.commit().await;

    let mut declined = Vec::new();
    let mut refused = Vec::new();
    for decision in decisions {
        match decision.await.expect("the decision ends") {
            DeclineOutcome::Declined(entry) => declined.push(*entry),
            DeclineOutcome::NotOpen(entry) => refused.push(*entry),
        }
    }
    assert_eq!((declined.len(), refused.len()), (1, 1));
    assert!(
        declined == refused,
        "the second gets what the first decided"
    );
    assert!(library.find(1).await == declined.pop(), "it is what stays");
}

#[tokio::test]
async fn each_write_judges_the_level_and_the_diagram() {
    let library = Library::start("levels").await;
    library.sent(1, fixed_now()).await;
    let owners_id = numbered_id(2);
    let by_owner = library
        .proposals
        .add_proposal(library.owner_may_edit(), new_proposal(2, fixed_now()), None)
        .await;
    assert!(matches!(by_owner, Ok(AddOutcome::Added(_))));
    let before = library.server.database.contents().await;

    let member_may_edit = LevelCheck::new(MEMBER_USER_ID, AccessLevel::Edit);
    let stranger = LevelCheck::new("nobody", AccessLevel::Comment);
    let proposals = &library.proposals;
    let now = fixed_now();
    for (level_check, code) in [(member_may_edit, "forbidden"), (stranger, "not_found")] {
        let sent = proposals
            .add_proposal(level_check, new_proposal(3, now), None)
            .await;
        assert_eq!(error_code(sent), code);
        let declined = proposals
            .decline_proposal(level_check, LIBRARY_ID, &owners_id, None, now)
            .await;
        assert_eq!(error_code(declined), code);
        let reopened = proposals
            .reopen_proposal(level_check, LIBRARY_ID, &owners_id, now)
            .await;
        assert_eq!(error_code(reopened), code);
        let deleted = library.delete(level_check, LIBRARY_ID, 2).await;
        assert_eq!(error_code(deleted), code);
    }
    // With comment alone it has to be one's own.
    let of_somebody_else = library.delete(member_may_comment(), LIBRARY_ID, 2).await;
    assert_eq!(error_code(of_somebody_else), "forbidden");

    // Under another diagram of the same owner there is no such proposal.
    let created = library
        .server
        .send(
            axum::http::Method::POST,
            "/api/diagrams",
            Some(&LIBRARY_DOCUMENT.replace(LIBRARY_ID, OTHER_DIAGRAM_ID)),
            Some(&library.server.owner_token),
        )
        .await;
    assert_eq!(created.status, axum::http::StatusCode::CREATED);
    let owner = library.owner_may_edit();
    let declined = proposals
        .decline_proposal(owner, OTHER_DIAGRAM_ID, &owners_id, None, now)
        .await;
    assert_eq!(error_code(declined), "not_found");
    let reopened = proposals
        .reopen_proposal(owner, OTHER_DIAGRAM_ID, &owners_id, now)
        .await;
    assert_eq!(error_code(reopened), "not_found");
    let deleted = library.delete(owner, OTHER_DIAGRAM_ID, 2).await;
    assert_eq!(error_code(deleted), "not_found");

    let after = library.server.database.contents().await;
    assert!(after["proposals"] == before["proposals"], "nothing changed");
    let own = library.delete(member_may_comment(), LIBRARY_ID, 1).await;
    assert!(own.is_ok());
    let anybodys = library.delete(owner, LIBRARY_ID, 2).await;
    assert!(anybodys.is_ok());
}

// AC: AP-07.3
#[tokio::test]
async fn ap_07_3_a_key_gets_its_proposal_and_goes_with_it() {
    let library = Library::start("key").await;
    let member_token = &library.server.member_token;
    let token = make_api_token(&library.server, member_token, None, "read_write").await;
    let request = KeyedRequest {
        token_id: token.id,
        key: "nightly-1".to_owned(),
        body_hash: "hash".to_owned(),
        while_first_runs: WhileFirstRuns::Refuse,
    };
    let keys = library.server.state().idempotency_keys;
    let take = || async {
        keys.take_idempotency_key(&request, fixed_now())
            .await
            .expect("the store answers")
    };
    let send = |number| {
        library.proposals.add_proposal(
            member_may_comment(),
            new_proposal(number, fixed_now()),
            Some(&request),
        )
    };

    assert_eq!(take().await, KeyState::Taken);
    assert!(matches!(send(1).await, Ok(AddOutcome::Added(_))));
    let made = KeyState::Made(MadeByKey::Proposal(numbered_id(1)));
    assert_eq!(take().await, made);
    // The key is not this request's any more, so nothing is stored.
    assert_eq!(error_code(send(2).await), "still_creating");
    assert!(library.find(2).await.is_none());
    // Neither the end of a request nor the start of a server frees it.
    keys.free_idempotency_key(&request)
        .await
        .expect("an answer");
    let freed = keys.free_running_idempotency_keys().await;
    assert_eq!(freed.expect("an answer"), 0);
    assert_eq!(take().await, made);

    let deleted = library.delete(member_may_comment(), LIBRARY_ID, 1).await;
    assert!(deleted.is_ok());
    assert_eq!(take().await, KeyState::Taken);
}
