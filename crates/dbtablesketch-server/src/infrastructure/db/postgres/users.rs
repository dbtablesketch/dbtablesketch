//! The instance's accounts in PostgreSQL.

use async_trait::async_trait;
use sqlx::PgConnection;

use super::api_tokens::delete_api_tokens;
use super::audit_events::insert_audit_event;
use super::{PostgresDatabase, end_sessions};
use crate::error::AppError;
use crate::features::audit::event::{AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::features::users::admin_count::{
    AccountChange, AccountStanding, account_not_found, judge_account_change, judge_photo_removal,
};
use crate::features::users::instance_role::InstanceRole;
use crate::features::users::repository::{
    DeletionByAdmin, DeletionOutlook, InstanceUserRepository, ListedUser,
};
use crate::infrastructure::db::avatar_sql;
use crate::infrastructure::db::stored_time;
use crate::infrastructure::db::user_list_sql::{
    self, AccountStandingRow, ListedUserRow, account_standings, listed_users,
};

/// The key of the lock that every write takes which can take an admin away or give one, or which only
/// an admin may do. It has no
/// meaning of its own.
const ADMIN_CHANGES_LOCK_KEY: i64 = 1_061_010_004;

/// Waits for every other such write to end and keeps the next ones waiting until this transaction ends.
/// It is the first lock of a transaction, so nobody who holds another one waits for it.
pub(super) async fn lock_admin_changes(connection: &mut PgConnection) -> Result<(), AppError> {
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(ADMIN_CHANGES_LOCK_KEY)
        .execute(connection)
        .await
        .map_err(AppError::internal)?;
    Ok(())
}

/// Takes that lock and reads what these two people are now, with every admin who is not suspended. Two
/// admins who demote each other would otherwise each still see the other one (SV-10.4).
pub(super) async fn lock_and_read_standings(
    connection: &mut PgConnection,
    user_ids: [&str; 2],
) -> Result<Vec<AccountStanding>, AppError> {
    lock_admin_changes(&mut *connection).await?;
    // A statement of its own, so it sees what the write before has committed.
    let rows = sqlx::query_as::<_, AccountStandingRow>(user_list_sql::SELECT_STANDINGS)
        .bind(user_ids[0])
        .bind(user_ids[1])
        .fetch_all(connection)
        .await
        .map_err(AppError::internal)?;
    account_standings(rows)
}

#[async_trait]
impl InstanceUserRepository for PostgresDatabase {
    async fn list_users(&self) -> Result<Vec<ListedUser>, AppError> {
        let rows = sqlx::query_as::<_, ListedUserRow>(user_list_sql::SELECT_USERS)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?;
        listed_users(rows)
    }

    async fn set_suspended(
        &self,
        admin_user_id: &str,
        user_id: &str,
        is_suspended: bool,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let now = stored_time(audit_source.at)?;
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let accounts = lock_and_read_standings(&mut transaction, [admin_user_id, user_id]).await?;
        let change = AccountChange::SetSuspended(is_suspended);
        if judge_account_change(admin_user_id, user_id, change, &accounts)?.is_none() {
            return Ok(());
        }
        // The sessions before the person, as deleting an account locks them, so that the two never
        // wait for each other in a circle.
        if is_suspended {
            end_sessions(&mut transaction, user_id, "").await?;
        }
        sqlx::query(user_list_sql::SET_SUSPENDED)
            .bind(is_suspended.then_some(&now))
            .bind(&now)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        // Once more, for a session that started before the person was locked. The API tokens go only
        // now, since storing one locks the person first.
        if is_suspended {
            end_sessions(&mut transaction, user_id, "").await?;
            delete_api_tokens(&mut transaction, user_id).await?;
        }
        let event = AuditEvent::of_instance(
            AuditKind::of_suspension(is_suspended),
            user_id,
            AuditDetails::none(),
        );
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn set_role(
        &self,
        admin_user_id: &str,
        user_id: &str,
        role: InstanceRole,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let accounts = lock_and_read_standings(&mut transaction, [admin_user_id, user_id]).await?;
        let change = AccountChange::SetRole(role);
        let Some(account) = judge_account_change(admin_user_id, user_id, change, &accounts)? else {
            return Ok(());
        };
        sqlx::query(user_list_sql::SET_ROLE)
            .bind(role.as_str())
            .bind(stored_time(audit_source.at)?)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let details = AuditDetails::instance_role(account.role, role);
        let event = AuditEvent::of_instance(AuditKind::AccountRoleChanged, user_id, details);
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn remove_avatar(
        &self,
        admin_user_id: &str,
        user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let accounts = lock_and_read_standings(&mut transaction, [admin_user_id, user_id]).await?;
        judge_photo_removal(admin_user_id, user_id, &accounts)?;
        let deleted = sqlx::query(avatar_sql::DELETE_AVATAR)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if deleted.rows_affected() == 0 {
            return Ok(());
        }
        let event = AuditEvent::of_instance(
            AuditKind::AccountPhotoRemoved,
            user_id,
            AuditDetails::none(),
        );
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn read_deletion_outlook(
        &self,
        user_id: &str,
    ) -> Result<Option<DeletionOutlook>, AppError> {
        self.read_outlook_of_deletion(user_id).await
    }

    async fn delete_user(
        &self,
        user_id: &str,
        deletion: DeletionByAdmin<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let is_deleted = self
            .delete_account_with_teams(user_id, Some(deletion), audit_source)
            .await?;
        if !is_deleted {
            return Err(account_not_found());
        }
        Ok(())
    }
}
