//! The statement of the diagram list and its rows, the same on both databases.

use super::{diagram_access, read_time, stored_time};
use crate::error::AppError;
use crate::features::access::level::AccessLevel;
use crate::features::diagrams::repository::{
    DiagramListEntry, DiagramListFields, DiagramPlace, DiagramPosition,
};

/// The list of the person `$1` in one place, or one diagram of it, as [`DiagramListRow`]s. `$place`
/// picks the diagrams.
/// A diagram without a level joins nothing, so no list can hold one (DM-06.2).
macro_rules! diagram_list_sql {
    ($place:literal) => {
        concat!(
            "SELECT diagrams.id, diagrams.revision, diagrams.name, diagrams.description, \
             diagrams.dialect, diagrams.table_count, diagrams.created_at, diagrams.updated_at, \
             (SELECT diagram_thumbnails.revision FROM diagram_thumbnails \
             WHERE diagram_thumbnails.diagram_id = diagrams.id), \
             EXISTS (SELECT 1 FROM diagram_favorites \
             WHERE diagram_favorites.diagram_id = diagrams.id \
             AND diagram_favorites.user_id = $1), \
             diagrams.visibility, diagrams.share_id, levels.level_rank, diagrams.folder_id, \
             diagrams.is_locked \
             FROM diagrams JOIN (",
            reached_levels_sql!(),
            ") AS levels \
             ON levels.diagram_id = diagrams.id WHERE ",
            $place
        )
    };
}

const LIST_PERSONAL: &str = diagram_list_sql!("diagrams.owner_user_id = $1");

const LIST_TEAM: &str = diagram_list_sql!("diagrams.team_id = $2");

const LIST_SHARED: &str = diagram_list_sql!(
    "(diagrams.owner_user_id IS NULL OR diagrams.owner_user_id <> $1) \
     AND NOT EXISTS (SELECT 1 FROM team_members \
     WHERE team_members.team_id = diagrams.team_id AND team_members.user_id = $1)"
);

const ONE_PERSONAL: &str = diagram_list_sql!(
    "diagrams.id = $2 AND levels.diagram_id = $2 AND diagrams.owner_user_id = $1"
);

const ONE_OF_TEAM: &str =
    diagram_list_sql!("diagrams.id = $2 AND levels.diagram_id = $2 AND diagrams.team_id = $3");

/// The statement for the diagram `$2` when it is in the team whose id it takes as `$3`, or without a
/// team among the person's own. A diagram of another place, one without a level and one that does not
/// exist all have no row.
pub(super) fn one_in_place_statement(team_id: Option<&str>) -> &'static str {
    match team_id {
        Some(_) => ONE_OF_TEAM,
        None => ONE_PERSONAL,
    }
}

/// One page of a place, the newest made first and of two made at the same time the higher id: at most
/// `$4` diagrams that come after the time `$2` and the id `$3`, which [`page_start`] makes. The times
/// are compared without their `Z`, since only then `10:00:00`, `10:00:00.5` and `10:00:00.51` are in
/// the order of time as text. `$collation` makes the database compare byte by byte.
macro_rules! diagram_page_sql {
    ($place:literal, $collation:literal) => {
        concat!(
            diagram_list_sql!($place),
            " AND (rtrim(diagrams.created_at, 'Z')",
            $collation,
            ", diagrams.id",
            $collation,
            ") < ($2, $3) ORDER BY rtrim(diagrams.created_at, 'Z')",
            $collation,
            " DESC, diagrams.id",
            $collation,
            " DESC LIMIT $4"
        )
    };
}

/// The statements of one database that read a page.
pub(super) struct PageStatements {
    personal: &'static str,
    of_team: &'static str,
}

impl PageStatements {
    /// The statement for the team whose id it takes as `$5`, or without a team for the person's own
    /// diagrams.
    pub(super) fn of_place(&self, team_id: Option<&str>) -> &'static str {
        match team_id {
            Some(_) => self.of_team,
            None => self.personal,
        }
    }
}

/// SQLite compares text byte by byte unless told otherwise.
pub(super) const SQLITE_PAGE: PageStatements = PageStatements {
    personal: diagram_page_sql!("diagrams.owner_user_id = $1", ""),
    of_team: diagram_page_sql!("diagrams.team_id = $5", ""),
};

/// PostgreSQL compares by the language of the database unless told otherwise.
pub(super) const POSTGRES_PAGE: PageStatements = PageStatements {
    personal: diagram_page_sql!("diagrams.owner_user_id = $1", " COLLATE \"C\""),
    of_team: diagram_page_sql!("diagrams.team_id = $5", " COLLATE \"C\""),
};

/// Later than the time of any diagram.
const AFTER_EVERY_TIME: &str = "9999-12-31T23:59:60";

/// The time and the id a page comes after, as [`diagram_page_sql`] compares them; without a position
/// the page is the first one.
pub(super) fn page_start(after: Option<&DiagramPosition>) -> Result<(String, &str), AppError> {
    let Some(position) = after else {
        return Ok((AFTER_EVERY_TIME.to_owned(), ""));
    };
    let created_at = stored_time(position.created_at)?;
    Ok((
        created_at.trim_end_matches('Z').to_owned(),
        position.id.as_str(),
    ))
}

/// The statement for this place and the team's id it takes as `$2`, if it takes one.
pub(super) fn list_statement(place: DiagramPlace<'_>) -> (&'static str, Option<&str>) {
    match place {
        DiagramPlace::Personal => (LIST_PERSONAL, None),
        DiagramPlace::Team(team_id) => (LIST_TEAM, Some(team_id)),
        DiagramPlace::Shared => (LIST_SHARED, None),
    }
}

/// A row of the list: `id`, `revision`, `name`, `description`, `dialect`, `table_count`,
/// `created_at`, `updated_at`, the stored thumbnail's revision (`NULL` without one), whether the
/// person marked it as a favorite, `visibility`, `share_id` (`NULL` while private), the person's level,
/// from 1 for view to 4 for admin, the folder's id (`NULL` for none) and whether the diagram is locked.
pub(super) type DiagramListRow = (
    String,
    i64,
    String,
    String,
    String,
    i64,
    String,
    String,
    Option<i64>,
    bool,
    String,
    Option<String>,
    i64,
    Option<String>,
    bool,
);

/// The list from its rows, newest `updated_at` first, the newer id first on a tie. Sorted on the
/// read times rather than in SQL, since RFC 3339 text with fractions of a second of different
/// lengths (`10:00:00Z`, `10:00:00.5Z`) does not sort as text in time order.
pub(super) fn diagram_list_entries(
    rows: Vec<DiagramListRow>,
) -> Result<Vec<DiagramListEntry>, AppError> {
    let mut entries = rows
        .into_iter()
        .map(diagram_list_entry)
        .collect::<Result<Vec<_>, AppError>>()?;
    entries.sort_by(|first, second| {
        second
            .updated_at
            .cmp(&first.updated_at)
            .then_with(|| second.id.cmp(&first.id))
    });
    Ok(entries)
}

/// The entry of one row of the list.
pub(super) fn diagram_list_entry(
    (
        id,
        revision,
        name,
        description,
        dialect,
        table_count,
        created_at,
        updated_at,
        thumbnail_revision,
        is_favorite,
        visibility,
        share_id,
        level_rank,
        folder_id,
        is_locked,
    ): DiagramListRow,
) -> Result<DiagramListEntry, AppError> {
    Ok(DiagramListEntry {
        id,
        revision,
        list_fields: DiagramListFields {
            name,
            description,
            dialect,
            table_count,
            is_locked,
        },
        created_at: read_time(&created_at)?,
        updated_at: read_time(&updated_at)?,
        thumbnail_revision,
        is_favorite,
        access: diagram_access(&visibility, share_id)?,
        level: ranked_level(level_rank)?,
        folder_id,
    })
}

fn ranked_level(level_rank: i64) -> Result<AccessLevel, AppError> {
    match level_rank {
        1 => Ok(AccessLevel::View),
        2 => Ok(AccessLevel::Comment),
        3 => Ok(AccessLevel::Edit),
        4 => Ok(AccessLevel::Admin),
        _ => Err(AppError::internal("a level's rank is 1 to 4")),
    }
}

#[cfg(test)]
mod tests {
    use sqlx::{Connection, Row, SqliteConnection};

    use super::*;
    use crate::infrastructure::db::SQLITE_MIGRATOR;

    // AC: DM-06.2
    #[tokio::test]
    async fn dm_06_2_no_list_reads_every_diagram_of_the_instance() {
        let mut connection = SqliteConnection::connect("sqlite::memory:")
            .await
            .expect("a database in memory opens");
        SQLITE_MIGRATOR
            .run(&mut connection)
            .await
            .expect("the migrations run");
        let lists = [
            DiagramPlace::Personal,
            DiagramPlace::Team("team"),
            DiagramPlace::Shared,
        ]
        .map(|place| list_statement(place).0);
        let pages = [None, Some("team")].map(|team_id| SQLITE_PAGE.of_place(team_id));
        for statement in lists.into_iter().chain(pages) {
            // A value that is not bound is NULL, which changes no plan.
            let plan_statement = format!("EXPLAIN QUERY PLAN {statement}");
            let query = sqlx::query(sqlx::AssertSqlSafe(plan_statement)).bind("person");
            let steps: Vec<String> = query
                .fetch_all(&mut connection)
                .await
                .expect("the plan is read")
                .iter()
                .map(|step| step.get("detail"))
                .collect();
            assert!(
                steps
                    .iter()
                    .any(|step| step.starts_with("SEARCH diagrams USING")),
                "{statement}: {steps:?}"
            );
            for table_name in ["diagrams", "diagram_user_grants", "diagram_group_grants"] {
                let full_scan = format!("SCAN {table_name}");
                assert!(
                    !steps.iter().any(
                        |step| *step == full_scan || step.starts_with(&format!("{full_scan} "))
                    ),
                    "{statement} reads all of {table_name}: {steps:?}"
                );
            }
        }
    }
}
