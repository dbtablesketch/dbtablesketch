//! Deleting an account with what belongs to it in PostgreSQL.

use sqlx::PgConnection;

use super::PostgresDatabase;
use super::audit_events::insert_audit_event;
use super::users::lock_and_read_standings;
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

/// Locks every team of the person `$1` and every team on whose diagrams they have a grant, in the
/// order of the ids, so two deletions never wait for each other in a circle.
const LOCK_TEAMS_OF_PERSON: &str = "SELECT id FROM teams \
     WHERE id IN (SELECT team_id FROM team_members WHERE user_id = $1) \
     OR id IN (SELECT diagrams.team_id FROM diagram_user_grants \
     JOIN diagrams ON diagrams.id = diagram_user_grants.diagram_id \
     WHERE diagram_user_grants.user_id = $1) \
     ORDER BY id FOR UPDATE";

/// How many memberships and grants on teams' diagrams the person `$1` has.
const COUNT_TIES_TO_TEAMS: &str = "SELECT \
     (SELECT COUNT(*) FROM team_members WHERE user_id = $1) \
     + (SELECT COUNT(*) FROM diagram_user_grants \
     JOIN diagrams ON diagrams.id = diagram_user_grants.diagram_id \
     WHERE diagram_user_grants.user_id = $1 AND diagrams.team_id IS NOT NULL)";

/// Locks the diagrams of the person `$1`, those they made in teams and those they discussed or are
/// mentioned in, whose threads and messages lose their name: a request that deletes a thread holds its
/// diagram and then takes the same rows in another order.
const LOCK_OWN_DIAGRAMS: &str = "SELECT id FROM diagrams \
     WHERE owner_user_id = $1 OR creator_user_id = $1 \
     OR id IN (SELECT diagram_id FROM discussion_threads \
     WHERE started_by = $1 OR resolved_by = $1) \
     OR id IN (SELECT discussion_threads.diagram_id FROM discussion_messages \
     JOIN discussion_threads ON discussion_threads.id = discussion_messages.thread_id \
     WHERE discussion_messages.author_user_id = $1) \
     OR id IN (SELECT discussion_threads.diagram_id FROM discussion_mentions \
     JOIN discussion_messages ON discussion_messages.id = discussion_mentions.message_id \
     JOIN discussion_threads ON discussion_threads.id = discussion_messages.thread_id \
     WHERE discussion_mentions.user_id = $1) \
     ORDER BY id FOR UPDATE";

/// Locks the diagrams of the team `$1`.
const LOCK_TEAM_DIAGRAMS: &str =
    "SELECT id FROM diagrams WHERE team_id = $1 ORDER BY id FOR UPDATE";

/// How often a deletion starts again because the person came into a team or onto its diagram
/// meanwhile.
const DELETION_TRIES: usize = 5;

/// Judges the deletion of an account by its admin before anything of it is read: who asks and whose
/// account it is, then the confirmation.
async fn judge_deletion_by_admin(
    connection: &mut PgConnection,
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
    connection: &mut PgConnection,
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

impl PostgresDatabase {
    /// What deleting the account would do now (SV-10.5), `None` when there is none.
    pub(super) async fn read_outlook_of_deletion(
        &self,
        user_id: &str,
    ) -> Result<Option<DeletionOutlook>, AppError> {
        let mut connection = self.pool.acquire().await.map_err(AppError::internal)?;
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

    /// Deletes the person in one transaction (AC-02.3, TM-01.9), `false` when there is none. They ask
    /// for it themselves unless an admin does (SV-10.5).
    pub(super) async fn delete_account_with_teams(
        &self,
        user_id: &str,
        by_admin: Option<DeletionByAdmin<'_>>,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        for _ in 0..DELETION_TRIES {
            let is_deleted = self
                .try_to_delete_account(user_id, by_admin, audit_source)
                .await?;
            if let Some(is_deleted) = is_deleted {
                return Ok(is_deleted);
            }
        }
        Err(AppError::internal(
            "the person came into another team at every try to delete their account",
        ))
    }

    /// One try, `None` when the person came into a team or onto its diagram after the lock; nothing
    /// changed then. The last instance admin is refused with 409 `last_admin` (AC-02.5). The locks
    /// are taken as every other request takes them: the one for changes of admins, the teams, the
    /// diagrams, the rows that give a level, and the person last, since a request that holds one of
    /// the others can still have to store a row that names the person.
    async fn try_to_delete_account(
        &self,
        user_id: &str,
        by_admin: Option<DeletionByAdmin<'_>>,
        audit_source: AuditSource<'_>,
    ) -> Result<Option<bool>, AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let asking_user_id = by_admin.map_or(user_id, |deletion| deletion.admin_user_id);
        let accounts = lock_and_read_standings(&mut transaction, [asking_user_id, user_id]).await?;
        match by_admin {
            Some(deletion) => {
                judge_deletion_by_admin(&mut transaction, user_id, deletion, &accounts).await?;
            }
            None => ensure_an_admin_stays(user_id, &accounts)?,
        }
        let locked_team_ids = sqlx::query_scalar::<_, String>(LOCK_TEAMS_OF_PERSON)
            .bind(user_id)
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        // A statement of its own, so it counts the members as they are now that the teams are locked.
        let team_rows =
            sqlx::query_as::<_, TeamOfPersonRow>(account_deletion_sql::SELECT_TEAMS_OF_PERSON)
                .bind(user_id)
                .fetch_all(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        let teams = team_rows
            .into_iter()
            .filter(|(team_id, ..)| locked_team_ids.contains(team_id))
            .map(team_of_person)
            .collect::<Result<Vec<_>, AppError>>()?;
        let named_owners = match by_admin {
            Some(deletion) => read_named_owners(&mut transaction, deletion).await?,
            None => Vec::new(),
        };
        let outcome = judge_account_deletion(teams, &named_owners)?;
        sqlx::query(LOCK_OWN_DIAGRAMS)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        for team_id in &outcome.deleted_team_ids {
            sqlx::query(LOCK_TEAM_DIAGRAMS)
                .bind(team_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        let guest_grants =
            sqlx::query_as::<_, GuestGrantRow>(account_deletion_sql::SELECT_GUEST_GRANTS)
                .bind(user_id)
                .fetch_all(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        // Came onto another team's diagram after the teams were locked.
        if guest_grants
            .iter()
            .any(|(_, team_id, _)| !locked_team_ids.contains(team_id))
        {
            return Ok(None);
        }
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
        // From here on nobody can store a membership or a grant of the person. One that is there now
        // came after the teams were locked, and nothing judged it or wrote its event.
        let is_stored =
            sqlx::query_scalar::<_, String>("SELECT id FROM users WHERE id = $1 FOR UPDATE")
                .bind(user_id)
                .fetch_optional(&mut *transaction)
                .await
                .map_err(AppError::internal)?
                .is_some();
        if !is_stored {
            return Ok(Some(false));
        }
        let new_tie_count = sqlx::query_scalar::<_, i64>(COUNT_TIES_TO_TEAMS)
            .bind(user_id)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if new_tie_count > 0 {
            return Ok(None);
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
        sqlx::query(account_deletion_sql::DELETE_USER)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let event =
            AuditEvent::of_instance(AuditKind::AccountDeleted, user_id, AuditDetails::none());
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(Some(true))
    }
}
