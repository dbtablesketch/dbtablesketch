//! Locking the place of a diagram before the diagram itself, in PostgreSQL.

use sqlx::{Postgres, Transaction};

use super::folders::lock_personal_folders;
use super::{PostgresDatabase, lock_diagram};
use crate::error::AppError;

/// What a write on a diagram holds beside the diagram.
#[derive(Clone, Copy, Debug)]
pub(super) enum PlaceLock<'a> {
    /// The diagram's team, when it has one, with a shared lock, so nobody is removed from it until the
    /// write is done.
    Team,
    /// The same, and the folders of whoever owns the diagram.
    TeamAndFolders,
    /// The diagram's team and the team it goes to, each when there is one, alone.
    BothPlaces {
        /// The team the diagram goes to.
        target_team_id: Option<&'a str>,
    },
}

/// The team and the owner of a diagram, one of them `None`.
type PlaceRow = (Option<String>, Option<String>);

/// How often a write starts again because the diagram was moved while it waited.
const PLACE_TRIES: usize = 5;

/// Locks the teams `$1` and `$2` in the order of their ids, so two moves never wait for each other in
/// a circle.
const LOCK_BOTH_TEAMS: &str =
    "SELECT id FROM teams WHERE id = $1 OR id = $2 ORDER BY id FOR UPDATE";

impl PostgresDatabase {
    /// Starts a write that holds the diagram's place first and then the diagram, as deleting a team, a
    /// member or a folder does. A diagram that was moved in between is not in the place held, so the
    /// write starts again. One that does not exist is locked in no place, and the caller refuses it.
    pub(super) async fn begin_in_place_of(
        &self,
        place_lock: PlaceLock<'_>,
        diagram_id: &str,
    ) -> Result<Transaction<'static, Postgres>, AppError> {
        for _ in 0..PLACE_TRIES {
            let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
            let place = read_place(&mut transaction, diagram_id).await?;
            let (team_id, owner_user_id) = place.clone().unwrap_or_default();
            match place_lock {
                PlaceLock::Team | PlaceLock::TeamAndFolders => {
                    sqlx::query("SELECT id FROM teams WHERE id = $1 FOR SHARE")
                        .bind(team_id)
                        .execute(&mut *transaction)
                        .await
                        .map_err(AppError::internal)?;
                }
                PlaceLock::BothPlaces { target_team_id } => {
                    sqlx::query(LOCK_BOTH_TEAMS)
                        .bind(team_id)
                        .bind(target_team_id)
                        .execute(&mut *transaction)
                        .await
                        .map_err(AppError::internal)?;
                }
            }
            if let (PlaceLock::TeamAndFolders, Some(owner_user_id)) = (place_lock, owner_user_id) {
                lock_personal_folders(&mut transaction, &owner_user_id).await?;
            }
            lock_diagram(&mut transaction, diagram_id).await?;
            if read_place(&mut transaction, diagram_id).await? == place {
                return Ok(transaction);
            }
            transaction.rollback().await.map_err(AppError::internal)?;
        }
        Err(AppError::internal(
            "the diagram was moved at every try to lock its place",
        ))
    }
}

/// The place of the diagram as it is now, `None` for no diagram.
async fn read_place(
    transaction: &mut Transaction<'static, Postgres>,
    diagram_id: &str,
) -> Result<Option<PlaceRow>, AppError> {
    sqlx::query_as::<_, PlaceRow>("SELECT team_id, owner_user_id FROM diagrams WHERE id = $1")
        .bind(diagram_id)
        .fetch_optional(&mut **transaction)
        .await
        .map_err(AppError::internal)
}
