//! The memberships that follow the sign-in provider in PostgreSQL (TM-10), and the transactions they
//! change in: a sign-in at the provider and ending the connection to it.

use sqlx::PgConnection;

use super::single_sign_on::lock_person;
use super::{PostgresDatabase, insert_audit_event, insert_session};
use crate::error::AppError;
use crate::features::audit::event::{AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::features::auth::repository::{NewSession, SignInAttempt};
use crate::features::single_sign_on::repository::DisconnectOutcome;
use crate::features::single_sign_on::team_memberships::{
    MembershipChange, MembershipStep, ProviderVisit,
};
use crate::infrastructure::db::provider_membership_sql::{
    self, HeldMembershipRow, changes_from_rows, event_of_change,
};
use crate::infrastructure::db::{single_sign_on_sql, team_sql};

/// The team and the role of each value of `$1` that a team lists.
const SELECT_LISTED_ROLES: &str =
    "SELECT team_id, role FROM team_claim_values WHERE value = ANY($1)";

/// Locks the teams `$1` in the order of their ids, as every request that locks several does.
const LOCK_TEAMS: &str = "SELECT id FROM teams WHERE id = ANY($1) ORDER BY id FOR UPDATE";

/// How often a transaction starts again because another team is concerned than those it locked.
const FOLLOWING_TRIES: usize = 5;

/// What it takes until the person's memberships follow these values.
async fn read_membership_changes(
    connection: &mut PgConnection,
    user_id: &str,
    team_values: &[String],
) -> Result<Vec<MembershipChange>, AppError> {
    let held_rows =
        sqlx::query_as::<_, HeldMembershipRow>(provider_membership_sql::SELECT_HELD_MEMBERSHIPS)
            .bind(user_id)
            .fetch_all(&mut *connection)
            .await
            .map_err(AppError::internal)?;
    let listed_rows = sqlx::query_as::<_, (String, String)>(SELECT_LISTED_ROLES)
        .bind(team_values)
        .fetch_all(connection)
        .await
        .map_err(AppError::internal)?;
    changes_from_rows(held_rows, listed_rows)
}

/// Locks the teams these changes are in and answers their ids. The teams come before the person, as
/// deleting an account and every change of a member lock them, so that no two wait for each other in a
/// circle.
async fn lock_teams_of(
    connection: &mut PgConnection,
    changes: Vec<MembershipChange>,
) -> Result<Vec<String>, AppError> {
    let team_ids: Vec<String> = changes.into_iter().map(|change| change.team_id).collect();
    if !team_ids.is_empty() {
        sqlx::query(LOCK_TEAMS)
            .bind(&team_ids)
            .execute(connection)
            .await
            .map_err(AppError::internal)?;
    }
    Ok(team_ids)
}

/// Has the memberships of the person, who is locked, follow these values, with an event for each
/// change. `false`, and nothing stored, when that concerns a team that is not among the locked ones: the
/// transaction has to start again.
async fn follow_provider(
    connection: &mut PgConnection,
    user_id: &str,
    team_values: &[String],
    locked_team_ids: &[String],
    audit_source: AuditSource<'_>,
) -> Result<bool, AppError> {
    // Read again: they are now as they stay until the end of the transaction.
    let changes = read_membership_changes(connection, user_id, team_values).await?;
    if changes
        .iter()
        .any(|change| !locked_team_ids.contains(&change.team_id))
    {
        return Ok(false);
    }
    for change in &changes {
        store_membership_change(connection, user_id, change).await?;
        insert_audit_event(connection, audit_source, event_of_change(change, user_id)).await?;
    }
    Ok(true)
}

async fn store_membership_change(
    connection: &mut PgConnection,
    user_id: &str,
    change: &MembershipChange,
) -> Result<(), AppError> {
    let (statement, role) = match change.step {
        MembershipStep::Join(role) => (provider_membership_sql::INSERT_PROVIDER_MEMBER, role),
        MembershipStep::ChangeRole { new_role, .. } => {
            (provider_membership_sql::UPDATE_PROVIDER_ROLE, new_role)
        }
        MembershipStep::End { .. } => {
            for statement in team_sql::END_MEMBERSHIP {
                sqlx::query(statement)
                    .bind(&change.team_id)
                    .bind(user_id)
                    .execute(&mut *connection)
                    .await
                    .map_err(AppError::internal)?;
            }
            return Ok(());
        }
    };
    sqlx::query(statement)
        .bind(&change.team_id)
        .bind(user_id)
        .bind(role.as_str())
        .execute(connection)
        .await
        .map_err(AppError::internal)?;
    Ok(())
}

impl PostgresDatabase {
    /// Starts the session of somebody the provider vouches for, as
    /// [`SessionRepository::create_provider_session`](crate::features::auth::repository::SessionRepository::create_provider_session)
    /// says.
    pub(super) async fn store_provider_session(
        &self,
        new_session: &NewSession,
        sign_in: Option<SignInAttempt<'_>>,
        visit: ProviderVisit<'_>,
    ) -> Result<bool, AppError> {
        for _ in 0..FOLLOWING_TRIES {
            let is_stored = self
                .try_to_store_provider_session(new_session, sign_in, visit)
                .await?;
            if let Some(is_stored) = is_stored {
                return Ok(is_stored);
            }
        }
        Err(AppError::internal(
            "the teams of a person changed at every try to start their session",
        ))
    }

    /// One try, `None` when other teams were concerned than those it locked; nothing changed then.
    async fn try_to_store_provider_session(
        &self,
        new_session: &NewSession,
        sign_in: Option<SignInAttempt<'_>>,
        visit: ProviderVisit<'_>,
    ) -> Result<Option<bool>, AppError> {
        let user_id = &new_session.user_id;
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let locked_team_ids = match visit.team_values {
            Some(team_values) => {
                let changes =
                    read_membership_changes(&mut transaction, user_id, team_values).await?;
                lock_teams_of(&mut transaction, changes).await?
            }
            None => Vec::new(),
        };
        // Locks the person, whom a disconnect locks too before it takes the identity away.
        insert_session(&mut transaction, new_session, sign_in).await?;
        let is_connected =
            sqlx::query_scalar::<_, i64>(single_sign_on_sql::COUNT_IDENTITY_OF_PERSON)
                .bind(user_id)
                .bind(visit.issuer)
                .bind(visit.subject)
                .fetch_one(&mut *transaction)
                .await
                .map_err(AppError::internal)?
                > 0;
        if !is_connected {
            return Ok(Some(false));
        }
        if let Some(team_values) = visit.team_values {
            let audit_source = AuditSource::by_user(user_id, new_session.created_at);
            let is_following = follow_provider(
                &mut transaction,
                user_id,
                team_values,
                &locked_team_ids,
                audit_source,
            )
            .await?;
            if !is_following {
                return Ok(None);
            }
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(Some(true))
    }

    /// Ends the person's connection to the issuer, as
    /// [`SingleSignOnRepository::disconnect_identity`](crate::features::single_sign_on::repository::SingleSignOnRepository::disconnect_identity)
    /// says.
    pub(super) async fn end_connection(
        &self,
        user_id: &str,
        issuer: &str,
        kept_session_token_hash: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<DisconnectOutcome, AppError> {
        for _ in 0..FOLLOWING_TRIES {
            let outcome = self
                .try_to_end_connection(user_id, issuer, kept_session_token_hash, audit_source)
                .await?;
            if let Some(outcome) = outcome {
                return Ok(outcome);
            }
        }
        Err(AppError::internal(
            "the teams of a person changed at every try to disconnect them",
        ))
    }

    /// One try, `None` when other teams were concerned than those it locked; nothing changed then.
    async fn try_to_end_connection(
        &self,
        user_id: &str,
        issuer: &str,
        kept_session_token_hash: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<Option<DisconnectOutcome>, AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        // Without a value, every membership from the provider ends.
        let changes = read_membership_changes(&mut transaction, user_id, &[]).await?;
        let locked_team_ids = lock_teams_of(&mut transaction, changes).await?;
        // The sessions before the person, as deleting an account locks them.
        end_provider_sessions(&mut transaction, user_id, kept_session_token_hash).await?;
        let has_password = lock_person(&mut transaction, user_id).await?;
        if !has_password {
            return Ok(Some(DisconnectOutcome::LastSignInMethod));
        }
        let disconnected = sqlx::query(single_sign_on_sql::DELETE_IDENTITY)
            .bind(user_id)
            .bind(issuer)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if disconnected.rows_affected() == 0 {
            return Ok(Some(DisconnectOutcome::NotConnected));
        }
        // Once more, for a session that started before the person was locked.
        end_provider_sessions(&mut transaction, user_id, kept_session_token_hash).await?;
        if !follow_provider(
            &mut transaction,
            user_id,
            &[],
            &locked_team_ids,
            audit_source,
        )
        .await?
        {
            return Ok(None);
        }
        let kind = AuditKind::ProviderDisconnected;
        let event = AuditEvent::of_instance(kind, user_id, AuditDetails::none());
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(Some(DisconnectOutcome::Disconnected))
    }
}

async fn end_provider_sessions(
    connection: &mut PgConnection,
    user_id: &str,
    kept_session_token_hash: &str,
) -> Result<(), AppError> {
    sqlx::query(single_sign_on_sql::END_PROVIDER_SESSIONS)
        .bind(user_id)
        .bind(kept_session_token_hash)
        .execute(connection)
        .await
        .map_err(AppError::internal)?;
    Ok(())
}
