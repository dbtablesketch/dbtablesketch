//! Invitations in PostgreSQL.

use async_trait::async_trait;
use sqlx::{PgConnection, Postgres, Transaction};
use time::OffsetDateTime;

use super::PostgresDatabase;
use super::audit_events::{insert_audit_event, insert_diagram_event};
use super::grants::{insert_grant_event, read_granted_level, read_standing};
use super::place_locks::PlaceLock;
use super::users::{lock_admin_changes, lock_and_read_standings};
use crate::error::AppError;
use crate::features::access::grants::repository::Grantee;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::audit::event::{AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::features::invitations::invitation::{
    Invitation, InvitationEmailStatus, InvitationTarget,
};
use crate::features::invitations::repository::{
    AcceptedDiagram, AcceptedInvitation, InvitationRepository, NewInvitation, NewInvitationLink,
    UsedInvitation,
};
use crate::features::teams::role::{RoleCheck, TeamRole};
use crate::features::users::admin_count::judge_asking_admin;
use crate::infrastructure::db::grant_sql::stored_level;
use crate::infrastructure::db::invitation_sql::{self, InvitationRow};
use crate::infrastructure::db::team_sql::{self, TeamRow, stored_role, team};
use crate::infrastructure::db::{highest_level, stored_time};

/// The level the person has on the diagram, read over this connection.
async fn read_level(
    connection: &mut PgConnection,
    diagram_id: &str,
    user_id: &str,
) -> Result<Option<AccessLevel>, AppError> {
    let levels = sqlx::query_scalar::<_, String>(diagram_levels_sql!(""))
        .bind(diagram_id)
        .bind(user_id)
        .fetch_all(connection)
        .await
        .map_err(AppError::internal)?;
    highest_level(levels)
}

/// The invitations of these rows, each with what its maker may do now.
async fn read_invitations(
    connection: &mut PgConnection,
    rows: Vec<InvitationRow>,
) -> Result<Vec<Invitation>, AppError> {
    let mut invitations = Vec::with_capacity(rows.len());
    for row in rows {
        let inviter_level = match row.diagram_and_inviter() {
            Some((diagram_id, inviter_user_id)) => {
                read_level(&mut *connection, diagram_id, inviter_user_id).await?
            }
            None => None,
        };
        invitations.push(row.into_invitation(inviter_level)?);
    }
    Ok(invitations)
}

/// The invitation with this token hash, read over this connection.
pub(super) async fn find_by_token_hash(
    connection: &mut PgConnection,
    token_hash: &str,
) -> Result<Option<Invitation>, AppError> {
    let rows = sqlx::query_as::<_, InvitationRow>(invitation_sql::SELECT_BY_TOKEN_HASH)
        .bind(token_hash)
        .fetch_all(&mut *connection)
        .await
        .map_err(AppError::internal)?;
    Ok(read_invitations(connection, rows).await?.pop())
}

/// The invitation this transaction has just stored with this token hash.
async fn find_stored(
    connection: &mut PgConnection,
    token_hash: &str,
) -> Result<Invitation, AppError> {
    find_by_token_hash(connection, token_hash)
        .await?
        .ok_or_else(|| AppError::internal("a stored invitation is found"))
}

/// Every invitation to the diagram, read over this connection.
pub(super) async fn read_diagram_invitations(
    connection: &mut PgConnection,
    diagram_id: &str,
) -> Result<Vec<Invitation>, AppError> {
    let rows = sqlx::query_as::<_, InvitationRow>(invitation_sql::SELECT_OF_DIAGRAM)
        .bind(diagram_id)
        .fetch_all(&mut *connection)
        .await
        .map_err(AppError::internal)?;
    read_invitations(connection, rows).await
}

/// Uses up the invitation to a team or a diagram, which this transaction has found open, and gives the
/// person what it is for, as [`InvitationRepository::accept`] says. The caller commits.
pub(super) async fn use_invitation(
    transaction: &mut Transaction<'static, Postgres>,
    invitation: Invitation,
    user_id: &str,
    now: OffsetDateTime,
) -> Result<UsedInvitation, AppError> {
    let count_with_email = sqlx::query_scalar::<_, i64>(invitation_sql::COUNT_PERSON_WITH_EMAIL)
        .bind(user_id)
        .bind(&invitation.email)
        .fetch_one(&mut **transaction)
        .await
        .map_err(AppError::internal)?;
    if count_with_email == 0 {
        return Err(AppError::InvitationEmailMismatch);
    }
    let deleted = sqlx::query(invitation_sql::DELETE_USED)
        .bind(&invitation.id)
        .execute(&mut **transaction)
        .await
        .map_err(AppError::internal)?;
    if deleted.rows_affected() == 0 {
        return Err(AppError::InvitationNotFound);
    }
    let audit_source = AuditSource::by_user(user_id, now);
    let accepted = match invitation.target {
        InvitationTarget::Team { team_id, role, .. } => {
            let joined = sqlx::query(invitation_sql::INSERT_MEMBER)
                .bind(&team_id)
                .bind(user_id)
                .bind(role.as_str())
                .execute(&mut **transaction)
                .await
                .map_err(AppError::internal)?;
            if joined.rows_affected() > 0 {
                let event = AuditEvent::of_team(
                    AuditKind::MemberJoined,
                    &team_id,
                    user_id,
                    AuditDetails::role(None, Some(role)),
                );
                insert_audit_event(&mut *transaction, audit_source, event).await?;
            }
            let joined_team = sqlx::query_as::<_, TeamRow>(team_sql::SELECT_TEAM)
                .bind(user_id)
                .bind(&team_id)
                .fetch_one(&mut **transaction)
                .await
                .map_err(AppError::internal)?;
            AcceptedInvitation::Team(team(joined_team)?)
        }
        InvitationTarget::Diagram {
            diagram_id,
            diagram_name,
            level,
            ..
        } => {
            let grantee = Grantee::User(user_id);
            let standing = read_standing(transaction, &diagram_id, grantee).await?;
            let old_level = read_granted_level(transaction, &diagram_id, grantee).await?;
            sqlx::query(invitation_sql::INSERT_INVITED_GRANT)
                .bind(&diagram_id)
                .bind(user_id)
                .bind(level.as_str())
                .execute(&mut **transaction)
                .await
                .map_err(AppError::internal)?;
            // A lower grant was raised, any other stays as it was.
            let new_level = read_granted_level(transaction, &diagram_id, grantee).await?;
            if new_level != old_level {
                insert_grant_event(
                    transaction,
                    audit_source,
                    standing.accepting_kind(old_level),
                    &diagram_id,
                    grantee,
                    [old_level, new_level],
                )
                .await?;
            }
            let level = read_level(&mut *transaction, &diagram_id, user_id)
                .await?
                .ok_or_else(|| AppError::internal("an accepted invitation gives a level"))?;
            AcceptedInvitation::Diagram(AcceptedDiagram {
                id: diagram_id,
                name: diagram_name,
                level,
            })
        }
        InvitationTarget::Instance { .. } => return Err(AppError::InvitationNotFound),
    };
    Ok(UsedInvitation {
        accepted,
        inviter_user_id: invitation.inviter_user_id,
    })
}

impl PostgresDatabase {
    /// Starts the write that uses up an invitation to this, holding what every other write there holds
    /// first. The invitation has to be read again in it.
    pub(super) async fn begin_use_of(
        &self,
        target: &InvitationTarget,
    ) -> Result<Transaction<'static, Postgres>, AppError> {
        match target {
            InvitationTarget::Team { team_id, .. } => self.begin_team_write(team_id).await,
            InvitationTarget::Diagram { diagram_id, .. } => {
                self.begin_in_place_of(PlaceLock::Team, diagram_id).await
            }
            InvitationTarget::Instance { .. } => {
                let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
                // Its maker is judged as they are now, and nobody takes the role away meanwhile.
                lock_admin_changes(&mut transaction).await?;
                Ok(transaction)
            }
        }
    }
}

#[async_trait]
impl InvitationRepository for PostgresDatabase {
    async fn invite_to_team(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        role: TeamRole,
        new_invitation: NewInvitation,
        audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError> {
        let expires_at = stored_time(new_invitation.link.expires_at)?;
        let (mut transaction, _) = self.begin_checked_team_write(role_check, team_id).await?;
        sqlx::query(invitation_sql::DELETE_OF_TEAM_FOR_EMAIL)
            .bind(team_id)
            .bind(&new_invitation.email)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        sqlx::query(invitation_sql::INSERT_TO_TEAM)
            .bind(&new_invitation.id)
            .bind(&new_invitation.link.token_hash)
            .bind(&new_invitation.email)
            .bind(role_check.user_id)
            .bind(&expires_at)
            .bind(new_invitation.link.email_status.as_str())
            .bind(team_id)
            .bind(role.as_str())
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let event = AuditEvent::of_team(
            AuditKind::InvitationCreated,
            team_id,
            &new_invitation.id,
            AuditDetails::role(None, Some(role)),
        );
        insert_audit_event(&mut transaction, audit_source, event).await?;
        let invitation = find_stored(&mut transaction, &new_invitation.link.token_hash).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(invitation)
    }

    async fn invite_to_diagram(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        level: AccessLevel,
        new_invitation: NewInvitation,
        audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError> {
        let expires_at = stored_time(new_invitation.link.expires_at)?;
        let mut transaction = self
            .begin_administering_write(level_check, diagram_id)
            .await?;
        sqlx::query(invitation_sql::DELETE_OF_DIAGRAM_FOR_EMAIL)
            .bind(diagram_id)
            .bind(&new_invitation.email)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        sqlx::query(invitation_sql::INSERT_TO_DIAGRAM)
            .bind(&new_invitation.id)
            .bind(&new_invitation.link.token_hash)
            .bind(&new_invitation.email)
            .bind(level_check.user_id)
            .bind(&expires_at)
            .bind(new_invitation.link.email_status.as_str())
            .bind(diagram_id)
            .bind(level.as_str())
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        insert_diagram_event(
            &mut transaction,
            audit_source,
            AuditKind::DiagramInvitationCreated,
            diagram_id,
            AuditDetails::level_of_invitation(&new_invitation.id, None, Some(level)),
        )
        .await?;
        let invitation = find_stored(&mut transaction, &new_invitation.link.token_hash).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(invitation)
    }

    async fn list_team_invitations(&self, team_id: &str) -> Result<Vec<Invitation>, AppError> {
        let mut connection = self.pool.acquire().await.map_err(AppError::internal)?;
        let rows = sqlx::query_as::<_, InvitationRow>(invitation_sql::SELECT_OF_TEAM)
            .bind(team_id)
            .fetch_all(&mut *connection)
            .await
            .map_err(AppError::internal)?;
        read_invitations(&mut connection, rows).await
    }

    async fn revoke_from_team(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        invitation_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let (mut transaction, _) = self.begin_checked_team_write(role_check, team_id).await?;
        let revoked_role = sqlx::query_scalar::<_, String>(invitation_sql::DELETE_OF_TEAM)
            .bind(team_id)
            .bind(invitation_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if let Some(role) = revoked_role {
            let event = AuditEvent::of_team(
                AuditKind::InvitationRevoked,
                team_id,
                invitation_id,
                AuditDetails::role(Some(stored_role(&role)?), None),
            );
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn revoke_from_diagram(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        invitation_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let mut transaction = self
            .begin_administering_write(level_check, diagram_id)
            .await?;
        let revoked_level = sqlx::query_scalar::<_, String>(invitation_sql::DELETE_OF_DIAGRAM)
            .bind(diagram_id)
            .bind(invitation_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if let Some(level) = revoked_level {
            let old_level = Some(stored_level(&level)?);
            insert_diagram_event(
                &mut transaction,
                audit_source,
                AuditKind::DiagramInvitationRevoked,
                diagram_id,
                AuditDetails::level_of_invitation(invitation_id, old_level, None),
            )
            .await?;
        }
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn invite_to_instance(
        &self,
        admin_user_id: &str,
        new_invitation: NewInvitation,
        audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError> {
        let expires_at = stored_time(new_invitation.link.expires_at)?;
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let accounts =
            lock_and_read_standings(&mut transaction, [admin_user_id, admin_user_id]).await?;
        judge_asking_admin(admin_user_id, &accounts)?;
        sqlx::query(invitation_sql::DELETE_OF_INSTANCE_FOR_EMAIL)
            .bind(&new_invitation.email)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        sqlx::query(invitation_sql::INSERT_TO_INSTANCE)
            .bind(&new_invitation.id)
            .bind(&new_invitation.link.token_hash)
            .bind(&new_invitation.email)
            .bind(admin_user_id)
            .bind(&expires_at)
            .bind(new_invitation.link.email_status.as_str())
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let event = AuditEvent::of_instance(
            AuditKind::AccountInvitationCreated,
            &new_invitation.id,
            AuditDetails::none(),
        );
        insert_audit_event(&mut transaction, audit_source, event).await?;
        let invitation = find_stored(&mut transaction, &new_invitation.link.token_hash).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(invitation)
    }

    async fn list_instance_invitations(&self) -> Result<Vec<Invitation>, AppError> {
        let mut connection = self.pool.acquire().await.map_err(AppError::internal)?;
        let rows = sqlx::query_as::<_, InvitationRow>(invitation_sql::SELECT_OF_INSTANCE)
            .fetch_all(&mut *connection)
            .await
            .map_err(AppError::internal)?;
        read_invitations(&mut connection, rows).await
    }

    async fn revoke_from_instance(
        &self,
        admin_user_id: &str,
        invitation_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let accounts =
            lock_and_read_standings(&mut transaction, [admin_user_id, admin_user_id]).await?;
        judge_asking_admin(admin_user_id, &accounts)?;
        let revoked = sqlx::query(invitation_sql::DELETE_OF_INSTANCE)
            .bind(invitation_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if revoked.rows_affected() > 0 {
            let event = AuditEvent::of_instance(
                AuditKind::AccountInvitationRevoked,
                invitation_id,
                AuditDetails::none(),
            );
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn renew_link_of_team(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        invitation_id: &str,
        new_link: NewInvitationLink,
        audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError> {
        let expires_at = stored_time(new_link.expires_at)?;
        let (mut transaction, _) = self.begin_checked_team_write(role_check, team_id).await?;
        let renewed = sqlx::query(invitation_sql::RENEW_LINK_OF_TEAM)
            .bind(&new_link.token_hash)
            .bind(&expires_at)
            .bind(new_link.email_status.as_str())
            .bind(role_check.user_id)
            .bind(invitation_id)
            .bind(team_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if renewed.rows_affected() == 0 {
            return Err(AppError::InvitationNotFound);
        }
        let invitation = find_stored(&mut transaction, &new_link.token_hash).await?;
        let InvitationTarget::Team { role, .. } = invitation.target else {
            return Err(AppError::internal("an invitation of a team is to a team"));
        };
        let event = AuditEvent::of_team(
            AuditKind::InvitationCreated,
            team_id,
            invitation_id,
            AuditDetails::role(None, Some(role)),
        );
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(invitation)
    }

    async fn renew_link_of_diagram(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        invitation_id: &str,
        new_link: NewInvitationLink,
        audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError> {
        let expires_at = stored_time(new_link.expires_at)?;
        let mut transaction = self
            .begin_administering_write(level_check, diagram_id)
            .await?;
        let renewed = sqlx::query(invitation_sql::RENEW_LINK_OF_DIAGRAM)
            .bind(&new_link.token_hash)
            .bind(&expires_at)
            .bind(new_link.email_status.as_str())
            .bind(level_check.user_id)
            .bind(invitation_id)
            .bind(diagram_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if renewed.rows_affected() == 0 {
            return Err(AppError::InvitationNotFound);
        }
        let invitation = find_stored(&mut transaction, &new_link.token_hash).await?;
        let InvitationTarget::Diagram { level, .. } = invitation.target else {
            return Err(AppError::internal(
                "an invitation of a diagram is to a diagram",
            ));
        };
        insert_diagram_event(
            &mut transaction,
            audit_source,
            AuditKind::DiagramInvitationCreated,
            diagram_id,
            AuditDetails::level_of_invitation(invitation_id, None, Some(level)),
        )
        .await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(invitation)
    }

    async fn renew_link_of_instance(
        &self,
        admin_user_id: &str,
        invitation_id: &str,
        new_link: NewInvitationLink,
        audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError> {
        let expires_at = stored_time(new_link.expires_at)?;
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let accounts =
            lock_and_read_standings(&mut transaction, [admin_user_id, admin_user_id]).await?;
        judge_asking_admin(admin_user_id, &accounts)?;
        let renewed = sqlx::query(invitation_sql::RENEW_LINK_OF_INSTANCE)
            .bind(&new_link.token_hash)
            .bind(&expires_at)
            .bind(new_link.email_status.as_str())
            .bind(admin_user_id)
            .bind(invitation_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if renewed.rows_affected() == 0 {
            return Err(AppError::InvitationNotFound);
        }
        let invitation = find_stored(&mut transaction, &new_link.token_hash).await?;
        let event = AuditEvent::of_instance(
            AuditKind::AccountInvitationCreated,
            invitation_id,
            AuditDetails::none(),
        );
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(invitation)
    }

    async fn store_email_status(
        &self,
        token_hash: &str,
        email_status: InvitationEmailStatus,
    ) -> Result<(), AppError> {
        sqlx::query(invitation_sql::UPDATE_EMAIL_STATUS)
            .bind(token_hash)
            .bind(email_status.as_str())
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn give_up_waiting_emails(&self) -> Result<(), AppError> {
        sqlx::query(invitation_sql::GIVE_UP_WAITING_EMAILS)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn find_invitation(&self, token_hash: &str) -> Result<Option<Invitation>, AppError> {
        let mut connection = self.pool.acquire().await.map_err(AppError::internal)?;
        find_by_token_hash(&mut connection, token_hash).await
    }

    async fn accept(
        &self,
        token_hash: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<UsedInvitation, AppError> {
        // The team or the diagram first, as every write that gives somebody something there, then the
        // invitation again: until then it could be used, revoked or lose its maker's rights.
        let found_invitation = self
            .find_invitation(token_hash)
            .await?
            .filter(|invitation| !invitation.target.is_instance())
            .ok_or(AppError::InvitationNotFound)?;
        let mut transaction = self.begin_use_of(&found_invitation.target).await?;
        let invitation = find_by_token_hash(&mut transaction, token_hash)
            .await?
            .filter(|invitation| invitation.is_open(now) && !invitation.target.is_instance())
            .ok_or(AppError::InvitationNotFound)?;
        let used_invitation = use_invitation(&mut transaction, invitation, user_id, now).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(used_invitation)
    }
}
