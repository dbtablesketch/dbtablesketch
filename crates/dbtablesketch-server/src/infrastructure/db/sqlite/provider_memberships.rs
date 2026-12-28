//! The memberships that follow the sign-in provider in SQLite (TM-10), and the transactions they change
//! in: a sign-in at the provider and ending the connection to it. The one writer connection belongs to
//! each of them until it ends, so nothing has to be locked.

use sqlx::SqliteConnection;

use super::single_sign_on::lock_person;
use super::{SqliteDatabase, insert_audit_event, insert_session};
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

/// The team and the role of each value that a team lists, of the JSON list `$1`.
const SELECT_LISTED_ROLES: &str = "SELECT team_id, role FROM team_claim_values \
     WHERE value IN (SELECT given_values.value FROM json_each($1) AS given_values)";

/// Has the person's memberships follow these values, with an event for each change.
async fn follow_provider(
    connection: &mut SqliteConnection,
    user_id: &str,
    team_values: &[String],
    audit_source: AuditSource<'_>,
) -> Result<(), AppError> {
    let held_rows =
        sqlx::query_as::<_, HeldMembershipRow>(provider_membership_sql::SELECT_HELD_MEMBERSHIPS)
            .bind(user_id)
            .fetch_all(&mut *connection)
            .await
            .map_err(AppError::internal)?;
    let listed_rows = sqlx::query_as::<_, (String, String)>(SELECT_LISTED_ROLES)
        .bind(serde_json::to_string(team_values).map_err(AppError::internal)?)
        .fetch_all(&mut *connection)
        .await
        .map_err(AppError::internal)?;
    for change in &changes_from_rows(held_rows, listed_rows)? {
        store_membership_change(connection, user_id, change).await?;
        insert_audit_event(connection, audit_source, event_of_change(change, user_id)).await?;
    }
    Ok(())
}

async fn store_membership_change(
    connection: &mut SqliteConnection,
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

impl SqliteDatabase {
    /// Starts the session of somebody the provider vouches for, as
    /// [`SessionRepository::create_provider_session`](crate::features::auth::repository::SessionRepository::create_provider_session)
    /// says.
    pub(super) async fn store_provider_session(
        &self,
        new_session: &NewSession,
        sign_in: Option<SignInAttempt<'_>>,
        visit: ProviderVisit<'_>,
    ) -> Result<bool, AppError> {
        let user_id = &new_session.user_id;
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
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
            return Ok(false);
        }
        if let Some(team_values) = visit.team_values {
            let audit_source = AuditSource::by_user(user_id, new_session.created_at);
            follow_provider(&mut transaction, user_id, team_values, audit_source).await?;
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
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
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
        let has_password = lock_person(&mut transaction, user_id).await?;
        if !has_password {
            return Ok(DisconnectOutcome::LastSignInMethod);
        }
        let disconnected = sqlx::query(single_sign_on_sql::DELETE_IDENTITY)
            .bind(user_id)
            .bind(issuer)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if disconnected.rows_affected() == 0 {
            return Ok(DisconnectOutcome::NotConnected);
        }
        sqlx::query(single_sign_on_sql::END_PROVIDER_SESSIONS)
            .bind(user_id)
            .bind(kept_session_token_hash)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        // Without a value, every membership from the provider ends.
        follow_provider(&mut transaction, user_id, &[], audit_source).await?;
        let kind = AuditKind::ProviderDisconnected;
        let event = AuditEvent::of_instance(kind, user_id, AuditDetails::none());
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(DisconnectOutcome::Disconnected)
    }
}
