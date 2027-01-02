//! Deleting an account with what belongs to it in SQLite.

use sqlx::SqliteConnection;

use super::SqliteDatabase;
use super::audit_events::insert_audit_event;
use super::users::read_standings;
use crate::error::AppError;
use crate::features::accounts::check_deletion_confirmation;
use crate::features::audit::event::{AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::features::teams::account_deletion::{NamedOwner, TeamFate, judge_account_deletion};
use crate::features::teams::role::TeamRole;
use crate::features::users::admin_count::{
    AccountChange, AccountStanding, ensure_an_admin_stays, judge_account_change,
};
use crate::features::users::repository::{DeletionByAdmin, DeletionOutlook, OwnerlessTeam};
use crate::infrastructure::db::account_deletion_sql::{
    self, GuestGrantRow, TeamOfPersonRow, other_members, team_of_person,
};
use crate::infrastructure::db::grant_sql::stored_level;
use crate::infrastructure::db::team_sql::{self, stored_role};
use crate::infrastructure::db::{invitation_sql, user_list_sql};

/// Judges the deletion of an account by its admin before anything of it is read: who asks and whose
/// account it is, then the confirmation.
async fn judge_deletion_by_admin(
    connection: &mut SqliteConnection,
    user_id: &str,
    deletion: DeletionByAdmin<'_>,
    accounts: &[AccountStanding],
) -> Result<(), AppError> {
    judge_account_change(
        deletion.admin_user_id,
        user_id,
        AccountChange::Delete,
        accounts,
    )?;
    let email = sqlx::query_scalar::<_, String>(account_deletion_sql::SELECT_EMAIL)
        .bind(user_id)
        .fetch_one(connection)
        .await
        .map_err(AppError::internal)?;
    check_deletion_confirmation(
        deletion.confirmation,
        &email,
        "Type the email of the account to confirm.",
    )
}

/// The people the admin names as owners, with the role each has in the team now.
async fn read_named_owners(
    connection: &mut SqliteConnection,
    deletion: DeletionByAdmin<'_>,
) -> Result<Vec<NamedOwner>, AppError> {
    let mut named_owners = Vec::with_capacity(deletion.new_owners.len());
    for (team_id, user_id) in deletion.new_owners {
        let role = sqlx::query_scalar::<_, String>(team_sql::SELECT_ROLE)
            .bind(team_id)
            .bind(user_id)
            .fetch_optional(&mut *connection)
            .await
            .map_err(AppError::internal)?;
        named_owners.push(NamedOwner {
            team_id: team_id.clone(),
            user_id: user_id.clone(),
            role: role.as_deref().map(stored_role).transpose()?,
        });
    }
    Ok(named_owners)
}

impl SqliteDatabase {
    /// What deleting the account would do now (SV-10.5), `None` when there is none.
    pub(super) async fn read_outlook_of_deletion(
        &self,
        user_id: &str,
    ) -> Result<Option<DeletionOutlook>, AppError> {
        let mut connection = self.readers.acquire().await.map_err(AppError::internal)?;
        let person_count = sqlx::query_scalar::<_, i64>(user_list_sql::COUNT_PERSON)
            .bind(user_id)
            .fetch_one(&mut *connection)
            .await
            .map_err(AppError::internal)?;
        if person_count == 0 {
            return Ok(None);
        }
        let personal_diagram_count =
            sqlx::query_scalar::<_, i64>(account_deletion_sql::COUNT_PERSONAL_DIAGRAMS)
                .bind(user_id)
                .fetch_one(&mut *connection)
                .await
                .map_err(AppError::internal)?;
        let team_rows =
            sqlx::query_as::<_, TeamOfPersonRow>(account_deletion_sql::SELECT_TEAMS_OF_PERSON)
                .bind(user_id)
                .fetch_all(&mut *connection)
                .await
                .map_err(AppError::internal)?;
        let mut outlook = DeletionOutlook {
            personal_diagram_count,
            deleted_team_count: 0,
            ownerless_teams: Vec::new(),
        };
        for team_row in team_rows {
            let team = team_of_person(team_row)?;
            match team.fate() {
                TeamFate::Goes => outlook.deleted_team_count += 1,
                TeamFate::NeedsOwner => {
                    let member_rows = sqlx::query_as::<_, (String, String)>(
                        account_deletion_sql::SELECT_OTHER_MEMBERS,
                    )
                    .bind(&team.id)
                    .bind(user_id)
                    .fetch_all(&mut *connection)
                    .await
                    .map_err(AppError::internal)?;
                    outlook.ownerless_teams.push(OwnerlessTeam {
                        id: team.id,
                        name: team.name,
                        other_members: other_members(member_rows),
                    });
                }
                TeamFate::Stays => {}
            }
        }
        Ok(Some(outlook))
    }

    /// Deletes the person in one transaction (AC-02.3, TM-01.9), `false` when there is none and 409
    /// `last_admin` for the last instance admin (AC-02.5). They
    /// ask for it themselves unless an admin does (SV-10.5). The one
    /// writer connection belongs to it until it ends, so nobody joins or leaves a team in between.
    pub(super) async fn delete_account_with_teams(
        &self,
        user_id: &str,
        by_admin: Option<DeletionByAdmin<'_>>,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
        let asking_user_id = by_admin.map_or(user_id, |deletion| deletion.admin_user_id);
        let accounts = read_standings(&mut transaction, [asking_user_id, user_id]).await?;
        match by_admin {
            Some(deletion) => {
                judge_deletion_by_admin(&mut transaction, user_id, deletion, &accounts).await?;
            }
            None => ensure_an_admin_stays(user_id, &accounts)?,
        }
        let team_rows =
            sqlx::query_as::<_, TeamOfPersonRow>(account_deletion_sql::SELECT_TEAMS_OF_PERSON)
                .bind(user_id)
                .fetch_all(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        let teams = team_rows
            .into_iter()
            .map(team_of_person)
            .collect::<Result<Vec<_>, AppError>>()?;
        let named_owners = match by_admin {
            Some(deletion) => read_named_owners(&mut transaction, deletion).await?,
            None => Vec::new(),
        };
        let outcome = judge_account_deletion(teams, &named_owners)?;
        let guest_grants =
            sqlx::query_as::<_, GuestGrantRow>(account_deletion_sql::SELECT_GUEST_GRANTS)
                .bind(user_id)
                .fetch_all(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        for (diagram_id, team_id, level) in &guest_grants {
            let details = AuditDetails::level_of_user(user_id, Some(stored_level(level)?), None);
            let event =
                AuditEvent::of_team(AuditKind::DiagramGuestLeft, team_id, diagram_id, details);
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        for statement in account_deletion_sql::DELETE_OWN_ROWS {
            sqlx::query(statement)
                .bind(user_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        for new_owner in &outcome.new_owners {
            sqlx::query(team_sql::UPDATE_ROLE)
                .bind(TeamRole::Owner.as_str())
                .bind(&new_owner.team_id)
                .bind(&new_owner.user_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
            let event = AuditEvent::of_team(
                AuditKind::MemberRoleChanged,
                &new_owner.team_id,
                &new_owner.user_id,
                AuditDetails::role(Some(new_owner.old_role), Some(TeamRole::Owner)),
            );
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        for team in &outcome.left_teams {
            for statement in team_sql::END_MEMBERSHIP {
                sqlx::query(statement)
                    .bind(&team.id)
                    .bind(user_id)
                    .execute(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
            }
            let details = AuditDetails::role(Some(team.role), None);
            let event = AuditEvent::of_team(AuditKind::MemberLeft, &team.id, user_id, details);
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        for team_id in &outcome.deleted_team_ids {
            for statement in team_sql::DELETE_TEAM {
                sqlx::query(statement)
                    .bind(team_id)
                    .execute(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
            }
            let event =
                AuditEvent::of_instance(AuditKind::TeamDeleted, team_id, AuditDetails::none());
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        if by_admin.is_some() {
            sqlx::query(invitation_sql::DELETE_OF_INSTANCE_FOR_PERSON)
                .bind(user_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        sqlx::query(account_deletion_sql::FORGET_MENTIONS)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let deleted = sqlx::query(account_deletion_sql::DELETE_USER)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if deleted.rows_affected() == 0 {
            return Ok(false);
        }
        let event =
            AuditEvent::of_instance(AuditKind::AccountDeleted, user_id, AuditDetails::none());
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
    }
}
