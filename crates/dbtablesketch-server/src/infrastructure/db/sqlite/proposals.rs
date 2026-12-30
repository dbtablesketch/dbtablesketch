//! The proposals in SQLite.

use async_trait::async_trait;
use sqlx::SqliteConnection;
use time::OffsetDateTime;

use super::idempotency_keys::give_key_what_it_made;
use super::{SqliteDatabase, check_level_for_write};
use crate::error::AppError;
use crate::features::access::level::LevelCheck;
use crate::features::api::idempotency::{KeyedRequest, MadeByKey};
use crate::features::live::repository::{AppliedProposal, NewBatch};
use crate::features::proposals::proposal::{
    MOST_OPEN_PROPOSALS, Proposal, ProposalEntry, ProposalState, expiry_after, whole_second,
};
use crate::features::proposals::repository::{
    AddOutcome, DeclineOutcome, NewProposal, ProposalList, ProposalPage, ProposalRepository,
    ReopenOutcome, level_to_delete_proposal, proposal_not_found,
};
use crate::features::proposals::service::require_open;
use crate::infrastructure::db::proposal_sql::{self, EntryRow, ProposalRow, list_statement};
use crate::infrastructure::db::stored_time;

#[async_trait]
impl ProposalRepository for SqliteDatabase {
    async fn add_proposal(
        &self,
        level_check: LevelCheck<'_>,
        new_proposal: NewProposal,
        keyed_request: Option<&KeyedRequest>,
    ) -> Result<AddOutcome, AppError> {
        let user_id = level_check.user_id;
        let sent_at = new_proposal.created_at;
        // From here until the end writes on this diagram wait, so the count stays true.
        let mut transaction = self
            .begin_checked_write(level_check, &new_proposal.diagram_id)
            .await?;
        if count_open(&mut transaction, &new_proposal.diagram_id, sent_at).await?
            >= MOST_OPEN_PROPOSALS
        {
            return Ok(AddOutcome::TooManyOpen);
        }
        sqlx::query(proposal_sql::INSERT_PROPOSAL)
            .bind(&new_proposal.id)
            .bind(&new_proposal.diagram_id)
            .bind(&new_proposal.title)
            .bind(&new_proposal.message)
            .bind(&new_proposal.patch)
            .bind(&new_proposal.first_changes)
            .bind(new_proposal.counts.added)
            .bind(new_proposal.counts.changed)
            .bind(new_proposal.counts.removed)
            .bind(new_proposal.counts.layout)
            .bind(user_id)
            .bind(new_proposal.sent_through.as_str())
            .bind(stored_time(sent_at)?)
            .bind(stored_time(expiry_after(sent_at))?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let entry =
            read_entry(&mut transaction, &new_proposal.diagram_id, &new_proposal.id).await?;
        if let Some(keyed_request) = keyed_request {
            let made = MadeByKey::Proposal(new_proposal.id);
            give_key_what_it_made(&mut transaction, keyed_request, &made).await?;
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(AddOutcome::Added(Box::new(entry)))
    }

    async fn list_proposals(
        &self,
        diagram_id: &str,
        list: ProposalList,
        page: ProposalPage<'_>,
        now: OffsetDateTime,
    ) -> Result<Vec<ProposalEntry>, AppError> {
        sqlx::query_as::<_, EntryRow>(list_statement(list))
            .bind(diagram_id)
            .bind(stored_time(whole_second(now))?)
            .bind(page.after)
            .bind(page.most)
            .fetch_all(&self.readers)
            .await
            .map_err(AppError::internal)?
            .into_iter()
            .map(EntryRow::into_entry)
            .collect()
    }

    async fn count_open_proposals(
        &self,
        diagram_id: &str,
        now: OffsetDateTime,
    ) -> Result<i64, AppError> {
        let mut connection = self.readers.acquire().await.map_err(AppError::internal)?;
        count_open(&mut connection, diagram_id, now).await
    }

    async fn find_proposal_entry(
        &self,
        proposal_id: &str,
    ) -> Result<Option<ProposalEntry>, AppError> {
        sqlx::query_as::<_, EntryRow>(proposal_sql::SELECT_ENTRY)
            .bind(proposal_id)
            .fetch_optional(&self.readers)
            .await
            .map_err(AppError::internal)?
            .map(EntryRow::into_entry)
            .transpose()
    }

    async fn find_proposal(
        &self,
        diagram_id: &str,
        proposal_id: &str,
    ) -> Result<Option<Proposal>, AppError> {
        sqlx::query_as::<_, ProposalRow>(proposal_sql::SELECT_PROPOSAL)
            .bind(diagram_id)
            .bind(proposal_id)
            .fetch_optional(&self.readers)
            .await
            .map_err(AppError::internal)?
            .map(ProposalRow::into_proposal)
            .transpose()
    }

    async fn decline_proposal(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        proposal_id: &str,
        reason: Option<&str>,
        now: OffsetDateTime,
    ) -> Result<DeclineOutcome, AppError> {
        let user_id = level_check.user_id;
        // From here until the end another decision waits, and then finds this one.
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        let entry = read_entry(&mut transaction, diagram_id, proposal_id).await?;
        if entry.state_at(now) != ProposalState::Open {
            return Ok(DeclineOutcome::NotOpen(Box::new(entry)));
        }
        sqlx::query(proposal_sql::DECLINE_PROPOSAL)
            .bind(proposal_id)
            .bind(stored_time(now)?)
            .bind(user_id)
            .bind(reason)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let entry = read_entry(&mut transaction, diagram_id, proposal_id).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(DeclineOutcome::Declined(Box::new(entry)))
    }

    async fn reopen_proposal(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        proposal_id: &str,
        now: OffsetDateTime,
    ) -> Result<ReopenOutcome, AppError> {
        // From here until the end writes on this diagram wait, so the count stays true.
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        let entry = read_entry(&mut transaction, diagram_id, proposal_id).await?;
        if entry.state_at(now) == ProposalState::Open {
            return Ok(ReopenOutcome::AlreadyOpen(Box::new(entry)));
        }
        if count_open(&mut transaction, diagram_id, now).await? >= MOST_OPEN_PROPOSALS {
            return Ok(ReopenOutcome::TooManyOpen);
        }
        sqlx::query(proposal_sql::REOPEN_PROPOSAL)
            .bind(proposal_id)
            .bind(stored_time(expiry_after(now))?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let entry = read_entry(&mut transaction, diagram_id, proposal_id).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(ReopenOutcome::Reopened(Box::new(entry)))
    }

    async fn delete_proposal(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        proposal_id: &str,
    ) -> Result<(), AppError> {
        let user_id = level_check.user_id;
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        let sent_by = sqlx::query_scalar::<_, Option<String>>(proposal_sql::SELECT_SENDER)
            .bind(diagram_id)
            .bind(proposal_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?
            .ok_or_else(proposal_not_found)?;
        let is_own = sent_by.as_deref() == Some(user_id);
        check_level_for_write(
            &mut transaction,
            LevelCheck::new(user_id, level_to_delete_proposal(is_own)),
            diagram_id,
        )
        .await?;
        sqlx::query(proposal_sql::DELETE_PROPOSAL)
            .bind(proposal_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }
}

async fn count_open(
    connection: &mut SqliteConnection,
    diagram_id: &str,
    now: OffsetDateTime,
) -> Result<i64, AppError> {
    sqlx::query_scalar::<_, i64>(proposal_sql::COUNT_OPEN)
        .bind(diagram_id)
        .bind(stored_time(whole_second(now))?)
        .fetch_one(connection)
        .await
        .map_err(AppError::internal)
}

/// The diagram's proposal without its patch, `NotFound` when it has no such one.
async fn read_entry(
    connection: &mut SqliteConnection,
    diagram_id: &str,
    proposal_id: &str,
) -> Result<ProposalEntry, AppError> {
    sqlx::query_as::<_, EntryRow>(proposal_sql::SELECT_ENTRY_OF_DIAGRAM)
        .bind(diagram_id)
        .bind(proposal_id)
        .fetch_optional(connection)
        .await
        .map_err(AppError::internal)?
        .ok_or_else(proposal_not_found)?
        .into_entry()
}

/// 409 `proposal_closed` when the diagram's proposal is not open at this moment. The transaction has the
/// diagram's row locked, so it stays as it is until the end.
pub(super) async fn require_open_proposal(
    connection: &mut SqliteConnection,
    diagram_id: &str,
    proposal_id: &str,
    now: OffsetDateTime,
) -> Result<(), AppError> {
    require_open(read_entry(connection, diagram_id, proposal_id).await?, now)
}

/// Closes the proposal as applied by this person with the batch, whose version is tagged already
/// (PR-04.1).
pub(super) async fn close_as_applied(
    connection: &mut SqliteConnection,
    user_id: &str,
    new_batch: &NewBatch,
    applied: &AppliedProposal,
) -> Result<(), AppError> {
    sqlx::query(proposal_sql::APPLY_PROPOSAL)
        .bind(&applied.proposal_id)
        .bind(stored_time(new_batch.created_at)?)
        .bind(user_id)
        .bind(new_batch.revision)
        .bind(&applied.version.id)
        .execute(connection)
        .await
        .map_err(AppError::internal)?;
    Ok(())
}
