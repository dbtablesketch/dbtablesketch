//! The sign-ins at the provider and the connected identities in PostgreSQL.

use std::net::IpAddr;

use async_trait::async_trait;
use sqlx::PgConnection;
use time::OffsetDateTime;

use super::invitations::{find_by_token_hash, use_invitation};
use super::{PostgresDatabase, insert_audit_event, insert_member};
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::audit::event::{AccountWay, AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::features::single_sign_on::joining::{JoinedMember, JoiningMember};
use crate::features::single_sign_on::repository::{
    ConnectOutcome, DisconnectOutcome, IdentityOfSession, SingleSignOnRepository,
};
use crate::features::single_sign_on::sign_in_attempt::{
    MAX_ATTEMPTS, MAX_ATTEMPTS_OF_ADDRESS, SignInAtProvider,
};
use crate::infrastructure::db::{invitation_sql, single_sign_on_sql, stored_time, user_list_sql};

#[async_trait]
impl SingleSignOnRepository for PostgresDatabase {
    async fn store_attempt(
        &self,
        attempt: SignInAtProvider,
        now: OffsetDateTime,
    ) -> Result<(), AppError> {
        // Each statement for itself: two sign-ins that clean up at the same moment would else wait for
        // each other's rows, and none of them needs the others.
        sqlx::query(single_sign_on_sql::DELETE_EXPIRED_ATTEMPTS)
            .bind(stored_time(now)?)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        // One less than may stay, for the new one.
        sqlx::query(single_sign_on_sql::DELETE_OLDEST_ATTEMPTS_OF_ADDRESS)
            .bind(&attempt.client_address)
            .bind(MAX_ATTEMPTS_OF_ADDRESS - 1)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        sqlx::query(single_sign_on_sql::DELETE_OLDEST_ATTEMPTS)
            .bind(MAX_ATTEMPTS - 1)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        sqlx::query(single_sign_on_sql::INSERT_ATTEMPT)
            .bind(&attempt.state_hash)
            .bind(&attempt.browser_token_hash)
            .bind(&attempt.issuer)
            .bind(&attempt.nonce)
            .bind(&attempt.pkce_verifier)
            .bind(&attempt.next)
            .bind(&attempt.client_address)
            .bind(stored_time(attempt.expires_at)?)
            .bind(&attempt.invitation_token_hash)
            .bind(attempt.purpose.as_str())
            .bind(attempt.purpose.session_token_hash())
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn take_attempt(&self, state_hash: &str) -> Result<Option<SignInAtProvider>, AppError> {
        sqlx::query_as::<_, single_sign_on_sql::AttemptRow>(single_sign_on_sql::TAKE_ATTEMPT)
            .bind(state_hash)
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)?
            .map(single_sign_on_sql::AttemptRow::into_attempt)
            .transpose()
    }

    async fn find_user_by_identity(
        &self,
        issuer: &str,
        subject: &str,
    ) -> Result<Option<User>, AppError> {
        let row = sqlx::query_as::<_, (String, String, String, String)>(
            single_sign_on_sql::SELECT_USER_BY_IDENTITY,
        )
        .bind(issuer)
        .bind(subject)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(row.map(|(id, name, email, role)| User {
            id,
            name,
            email,
            role,
        }))
    }

    async fn create_joining_member(
        &self,
        joining: JoiningMember<'_>,
        client_address: IpAddr,
    ) -> Result<Option<JoinedMember>, AppError> {
        let now = joining.new_user.created_at;
        let mut transaction = match joining.invitation {
            Some(invitation) => self.begin_use_of(invitation.target).await?,
            None => self.pool.begin().await.map_err(AppError::internal)?,
        };
        let (invitation, way) = match joining.invitation {
            // It was found open before this transaction, and could end since.
            Some(invitation_to_use) => {
                let invitation = find_by_token_hash(&mut transaction, invitation_to_use.token_hash)
                    .await?
                    .filter(|invitation| invitation.is_open(now));
                if invitation.is_none() {
                    return Ok(None);
                }
                (invitation, AccountWay::Invitation)
            }
            None => (None, AccountWay::Provider),
        };
        let created_user =
            insert_member(&mut transaction, joining.new_user, way, client_address).await?;
        let Some(user) = created_user else {
            return Ok(None);
        };
        let connected = sqlx::query(single_sign_on_sql::INSERT_IDENTITY)
            .bind(&joining.identity.issuer)
            .bind(&joining.identity.subject)
            .bind(&user.id)
            .bind(stored_time(now)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if connected.rows_affected() == 0 {
            return Ok(None);
        }
        let used_invitation = match invitation {
            Some(invitation) if invitation.target.is_instance() => {
                let used = sqlx::query(invitation_sql::DELETE_USED)
                    .bind(&invitation.id)
                    .execute(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
                if used.rows_affected() == 0 {
                    return Ok(None);
                }
                None
            }
            Some(invitation) => {
                match use_invitation(&mut transaction, invitation, &user.id, now).await {
                    Ok(used_invitation) => Some(used_invitation),
                    Err(AppError::InvitationNotFound) => return Ok(None),
                    Err(error) => return Err(error),
                }
            }
            None => None,
        };
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(Some(JoinedMember {
            user,
            used_invitation,
        }))
    }

    async fn has_identity(&self, user_id: &str, issuer: &str) -> Result<bool, AppError> {
        let identity_count =
            sqlx::query_scalar::<_, i64>(single_sign_on_sql::COUNT_IDENTITIES_OF_PERSON)
                .bind(user_id)
                .bind(issuer)
                .fetch_one(&self.pool)
                .await
                .map_err(AppError::internal)?;
        Ok(identity_count > 0)
    }

    async fn connect_identity(
        &self,
        connecting: IdentityOfSession<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<ConnectOutcome, AppError> {
        let IdentityOfSession {
            identity,
            user_id,
            session_token_hash,
        } = connecting;
        let now = stored_time(audit_source.at)?;
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        lock_person(&mut transaction, user_id).await?;
        let session_count = sqlx::query_scalar::<_, i64>(single_sign_on_sql::COUNT_WORKING_SESSION)
            .bind(session_token_hash)
            .bind(user_id)
            .bind(&now)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if session_count == 0 {
            return Ok(ConnectOutcome::SessionEnded);
        }
        let connected = sqlx::query(single_sign_on_sql::INSERT_IDENTITY)
            .bind(&identity.issuer)
            .bind(&identity.subject)
            .bind(user_id)
            .bind(&now)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if connected.rows_affected() == 0 {
            let own_identity_count =
                sqlx::query_scalar::<_, i64>(single_sign_on_sql::COUNT_IDENTITIES_OF_PERSON)
                    .bind(user_id)
                    .bind(&identity.issuer)
                    .fetch_one(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
            return Ok(if own_identity_count > 0 {
                ConnectOutcome::AlreadyConnected
            } else {
                ConnectOutcome::IdentityInUse
            });
        }
        let kind = AuditKind::ProviderConnected;
        let event = AuditEvent::of_instance(kind, user_id, AuditDetails::none());
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(ConnectOutcome::Connected)
    }

    async fn disconnect_identity(
        &self,
        user_id: &str,
        issuer: &str,
        kept_session_token_hash: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<DisconnectOutcome, AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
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
        let kind = AuditKind::ProviderDisconnected;
        let event = AuditEvent::of_instance(kind, user_id, AuditDetails::none());
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(DisconnectOutcome::Disconnected)
    }

    async fn record_sign_in_again(
        &self,
        signing_in: IdentityOfSession<'_>,
        signed_in_at: OffsetDateTime,
        now: OffsetDateTime,
    ) -> Result<bool, AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        lock_person(&mut transaction, signing_in.user_id).await?;
        let recorded = sqlx::query(single_sign_on_sql::RECORD_SIGN_IN_AGAIN)
            .bind(stored_time(signed_in_at)?)
            .bind(signing_in.session_token_hash)
            .bind(signing_in.user_id)
            .bind(stored_time(now)?)
            .bind(&signing_in.identity.issuer)
            .bind(&signing_in.identity.subject)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(recorded.rows_affected() > 0)
    }
}

/// Locks the person until the transaction ends and answers whether they have a password;
/// `account_suspended` for a suspended account, and `unauthenticated` for one that is gone.
async fn lock_person(connection: &mut PgConnection, user_id: &str) -> Result<bool, AppError> {
    let has_password = sqlx::query_scalar::<_, bool>(single_sign_on_sql::LOCK_PERSON)
        .bind(user_id)
        .fetch_optional(&mut *connection)
        .await
        .map_err(AppError::internal)?;
    if let Some(has_password) = has_password {
        return Ok(has_password);
    }
    let person_count = sqlx::query_scalar::<_, i64>(user_list_sql::COUNT_PERSON)
        .bind(user_id)
        .fetch_one(connection)
        .await
        .map_err(AppError::internal)?;
    Err(if person_count > 0 {
        AppError::AccountSuspended
    } else {
        AppError::Unauthenticated
    })
}
