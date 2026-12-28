//! The sign-ins at the provider and the connected identities in PostgreSQL.

use std::net::IpAddr;

use async_trait::async_trait;
use time::OffsetDateTime;

use super::invitations::{find_by_token_hash, use_invitation};
use super::{PostgresDatabase, insert_member};
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::audit::event::AccountWay;
use crate::features::single_sign_on::joining::{JoinedMember, JoiningMember};
use crate::features::single_sign_on::repository::SingleSignOnRepository;
use crate::features::single_sign_on::sign_in_attempt::{
    MAX_ATTEMPTS, MAX_ATTEMPTS_OF_ADDRESS, SignInAtProvider,
};
use crate::infrastructure::db::{invitation_sql, read_time, single_sign_on_sql, stored_time};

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
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn take_attempt(&self, state_hash: &str) -> Result<Option<SignInAtProvider>, AppError> {
        let row = sqlx::query_as::<
            _,
            (
                String,
                String,
                String,
                String,
                String,
                String,
                String,
                String,
                Option<String>,
            ),
        >(single_sign_on_sql::TAKE_ATTEMPT)
        .bind(state_hash)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        let Some((
            state_hash,
            browser_token_hash,
            issuer,
            nonce,
            pkce_verifier,
            next,
            client_address,
            expires_at,
            invitation_token_hash,
        )) = row
        else {
            return Ok(None);
        };
        Ok(Some(SignInAtProvider {
            state_hash,
            browser_token_hash,
            issuer,
            nonce,
            pkce_verifier,
            next,
            invitation_token_hash,
            client_address,
            expires_at: read_time(&expires_at)?,
        }))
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
}
