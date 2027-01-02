//! The app database (decision D6): SQLite in the data folder by default, PostgreSQL when
//! `DBTABLESKETCH_DATABASE_URL` names one, both through SQLx behind the same ports.

/// The query for every level a person (`$2`) has on a diagram (`$1`), one row for each source that
/// gives one (decision D24, Levels), the same on both databases: owning the personal diagram, being
/// an owner or admin of its team, a direct grant (a guest's too), a grant to a user group the
/// person is in, and one to a group Everyone, whose members are read from `team_members`. Being the
/// instance admin, a public link and a team membership by itself give none. `$row_lock` ends each
/// source's own query. A new source also goes into the list of diagrams (`reached_levels_sql`),
/// the list of who has access (`features/access/grants/access_list.rs`) and everybody who has a level
/// (`people_with_level_sql`).
macro_rules! diagram_levels_sql {
    ($row_lock:literal) => {
        concat!(
            "SELECT level FROM (SELECT 'admin' AS level FROM diagrams \
             WHERE diagrams.id = $1 AND diagrams.owner_user_id = $2",
            $row_lock,
            ") AS owned_diagram \
             UNION ALL SELECT level FROM (SELECT 'admin' AS level FROM diagrams \
             JOIN team_members ON team_members.team_id = diagrams.team_id \
             WHERE diagrams.id = $1 AND team_members.user_id = $2 \
             AND team_members.role IN ('owner', 'admin')",
            $row_lock,
            ") AS team_role \
             UNION ALL SELECT level FROM (SELECT diagram_user_grants.level FROM diagram_user_grants \
             WHERE diagram_user_grants.diagram_id = $1 AND diagram_user_grants.user_id = $2",
            $row_lock,
            ") AS user_grant \
             UNION ALL SELECT level FROM (SELECT diagram_group_grants.level \
             FROM diagram_group_grants \
             JOIN user_group_members \
             ON user_group_members.group_id = diagram_group_grants.group_id \
             WHERE diagram_group_grants.diagram_id = $1 AND user_group_members.user_id = $2",
            $row_lock,
            ") AS group_grant \
             UNION ALL SELECT level FROM (SELECT diagram_group_grants.level \
             FROM diagram_group_grants \
             JOIN user_groups ON user_groups.id = diagram_group_grants.group_id \
             JOIN team_members ON team_members.team_id = user_groups.team_id \
             WHERE diagram_group_grants.diagram_id = $1 AND user_groups.is_everyone \
             AND team_members.user_id = $2",
            $row_lock,
            ") AS everyone_grant",
        )
    };
}

/// The query for a [`UserWithPasswordHashRow`] of each account, before its condition.
macro_rules! select_user_with_password_hash_sql {
    () => {
        "SELECT users.id, users.name, users.email, users.role, users.password_hash, \
         user_avatars.avatar_id FROM users \
         LEFT JOIN user_avatars ON user_avatars.user_id = users.id "
    };
}

/// The query for each diagram the person `$1` has a level on, as `diagram_id`, and the highest one as
/// `level_rank`, from 1 for view to 4 for admin. The levels are worked out once for a whole list:
/// every source of a level that `diagram_levels_sql` knows, for each diagram the person reaches by it.
macro_rules! reached_levels_sql {
    () => {
        "SELECT sources.diagram_id, \
         CAST(MAX(CASE sources.level WHEN 'admin' THEN 4 WHEN 'edit' THEN 3 \
         WHEN 'comment' THEN 2 ELSE 1 END) AS BIGINT) AS level_rank FROM (\
         SELECT diagrams.id AS diagram_id, 'admin' AS level FROM diagrams \
         WHERE diagrams.owner_user_id = $1 \
         UNION ALL SELECT diagrams.id, 'admin' FROM diagrams \
         JOIN team_members ON team_members.team_id = diagrams.team_id \
         WHERE team_members.user_id = $1 AND team_members.role IN ('owner', 'admin') \
         UNION ALL SELECT diagram_user_grants.diagram_id, diagram_user_grants.level \
         FROM diagram_user_grants WHERE diagram_user_grants.user_id = $1 \
         UNION ALL SELECT diagram_group_grants.diagram_id, diagram_group_grants.level \
         FROM diagram_group_grants JOIN user_group_members \
         ON user_group_members.group_id = diagram_group_grants.group_id \
         WHERE user_group_members.user_id = $1 \
         UNION ALL SELECT diagram_group_grants.diagram_id, diagram_group_grants.level \
         FROM diagram_group_grants \
         JOIN user_groups ON user_groups.id = diagram_group_grants.group_id \
         JOIN team_members ON team_members.team_id = user_groups.team_id \
         WHERE user_groups.is_everyone AND team_members.user_id = $1\
         ) AS sources GROUP BY sources.diagram_id"
    };
}

/// The query for the id of everybody who has a level on the diagram `$1`, each once, as `user_id`: by
/// every source that `diagram_levels_sql` knows.
macro_rules! people_with_level_sql {
    () => {
        "SELECT owner_user_id AS user_id FROM diagrams \
         WHERE id = $1 AND owner_user_id IS NOT NULL \
         UNION SELECT team_members.user_id FROM diagrams \
         JOIN team_members ON team_members.team_id = diagrams.team_id \
         WHERE diagrams.id = $1 AND team_members.role IN ('owner', 'admin') \
         UNION SELECT user_id FROM diagram_user_grants WHERE diagram_id = $1 \
         UNION SELECT user_group_members.user_id FROM diagram_group_grants \
         JOIN user_group_members ON user_group_members.group_id = diagram_group_grants.group_id \
         WHERE diagram_group_grants.diagram_id = $1 \
         UNION SELECT team_members.user_id FROM diagram_group_grants \
         JOIN user_groups ON user_groups.id = diagram_group_grants.group_id \
         JOIN team_members ON team_members.team_id = user_groups.team_id \
         WHERE diagram_group_grants.diagram_id = $1 AND user_groups.is_everyone"
    };
}

mod account_deletion_sql;
mod api_token_sql;
mod assistant_sql;
mod audit_sql;
mod avatar_sql;
mod batch_sql;
mod diagram_list_sql;
mod diagram_move_sql;
mod discussion_sql;
mod document_sql;
mod email_confirmation_sql;
mod embed_token_sql;
mod folder_sql;
mod grant_sql;
mod group_sql;
mod idempotency_key_sql;
mod invitation_sql;
mod notification_sql;
mod own_key_sql;
mod password_reset_sql;
mod postgres;
mod proposal_sql;
mod provider_membership_sql;
mod single_sign_on_sql;
mod sqlite;
mod team_sql;
mod user_list_sql;

use std::fmt;
use std::path::PathBuf;
use std::sync::Arc;

pub use postgres::{POSTGRES_MIGRATOR, PostgresDatabase, open_postgres_database};
pub use sqlite::{
    DATABASE_FILE_NAME, SQLITE_BUSY_TIMEOUT, SQLITE_MIGRATOR, SQLITE_URL_PREFIX, SqliteDatabase,
    database_path, open_sqlite_database,
};

use sqlx::migrate::{MigrateError, Migrator};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::config::Settings;
use crate::error::AppError;
use crate::features::access::grants::repository::GrantRepository;
use crate::features::access::level::AccessLevel;
use crate::features::access::repository::AccessRepository;
use crate::features::accounts::repository::{User, UserRepository, UserWithPasswordHash};
use crate::features::api::idempotency::IdempotencyKeyRepository;
use crate::features::api_tokens::repository::ApiTokenRepository;
use crate::features::assistant::own_keys::repository::OwnKeyRepository;
use crate::features::assistant::repository::AssistantSettingsRepository;
use crate::features::assistant::usage::AssistantUsageRepository;
use crate::features::audit::repository::AuditRepository;
use crate::features::auth::repository::{SessionRepository, SetupState};
use crate::features::avatars::repository::AvatarRepository;
use crate::features::diagrams::repository::DiagramRepository;
use crate::features::discussions::repository::DiscussionRepository;
use crate::features::email_confirmation::repository::EmailConfirmationRepository;
use crate::features::embeds::repository::EmbedTokenRepository;
use crate::features::folders::repository::FolderRepository;
use crate::features::health::HealthCheck;
use crate::features::instance::repository::InstanceSettingsRepository;
use crate::features::invitations::repository::InvitationRepository;
use crate::features::live::repository::BatchRepository;
use crate::features::notifications::repository::NotificationRepository;
use crate::features::password_reset::repository::PasswordResetRepository;
use crate::features::proposals::repository::ProposalRepository;
use crate::features::sharing::repository::{
    DiagramAccess, SharedVersion, SharedVersionListEntry, SharingRepository, Visibility,
};
use crate::features::sharing::share_id::ShareId;
use crate::features::single_sign_on::repository::SingleSignOnRepository;
use crate::features::snapshots::repository::SnapshotRepository;
use crate::features::teams::groups::repository::UserGroupRepository;
use crate::features::teams::repository::TeamRepository;
use crate::features::users::repository::InstanceUserRepository;
use crate::features::versions::repository::{StoredVersion, VersionListEntry, VersionRepository};

/// The open app database as the rest of the server sees it: its ports, whichever database is
/// behind them, and a way to close its connections. `AppState` is built from it, so handlers and
/// services never learn which database they use.
#[derive(Clone)]
pub struct AppDatabase {
    /// Whether the database answers, for `GET /api/health`.
    pub health: Arc<dyn HealthCheck>,
    /// Whether the first user exists.
    pub setup: Arc<dyn SetupState>,
    /// Where users are stored.
    pub users: Arc<dyn UserRepository>,
    /// Where the instance admin lists and changes the accounts.
    pub instance_users: Arc<dyn InstanceUserRepository>,
    /// Where people's photos are stored.
    pub avatars: Arc<dyn AvatarRepository>,
    /// Where sign-in sessions are stored.
    pub sessions: Arc<dyn SessionRepository>,
    /// Where the sign-ins at the provider and the connected identities are stored.
    pub single_sign_on: Arc<dyn SingleSignOnRepository>,
    /// Where a person's level on a diagram is read.
    pub access: Arc<dyn AccessRepository>,
    /// Where grants on diagrams are stored.
    pub grants: Arc<dyn GrantRepository>,
    /// Where teams and their members are stored.
    pub teams: Arc<dyn TeamRepository>,
    /// Where the teams' user groups are stored.
    pub user_groups: Arc<dyn UserGroupRepository>,
    /// Where invitations are stored.
    pub invitations: Arc<dyn InvitationRepository>,
    /// Where the links to set a new password are stored.
    pub password_resets: Arc<dyn PasswordResetRepository>,
    /// Where the links to confirm an address are stored.
    pub email_confirmations: Arc<dyn EmailConfirmationRepository>,
    /// Where people's choices about notifications are stored.
    pub notifications: Arc<dyn NotificationRepository>,
    /// Where diagrams are stored.
    pub diagrams: Arc<dyn DiagramRepository>,
    /// Where folders are stored.
    pub folders: Arc<dyn FolderRepository>,
    /// Where the confirmed batches of live editing are stored.
    pub batches: Arc<dyn BatchRepository>,
    /// Where tagged versions of the diagrams are stored.
    pub versions: Arc<dyn VersionRepository>,
    /// Where the diagrams' visibility and share ids are stored.
    pub sharing: Arc<dyn SharingRepository>,
    /// Where the diagrams' discussions are stored.
    pub discussions: Arc<dyn DiscussionRepository>,
    /// Where the proposals for the diagrams are stored.
    pub proposals: Arc<dyn ProposalRepository>,
    /// Where the tokens of private embeds are stored.
    pub embed_tokens: Arc<dyn EmbedTokenRepository>,
    /// Where API tokens are stored.
    pub api_tokens: Arc<dyn ApiTokenRepository>,
    /// Where the keys of requests to the API are stored.
    pub idempotency_keys: Arc<dyn IdempotencyKeyRepository>,
    /// Where the playground's snapshots are stored.
    pub snapshots: Arc<dyn SnapshotRepository>,
    /// Where the instance settings are stored.
    pub instance_settings: Arc<dyn InstanceSettingsRepository>,
    /// Where the assistant's settings are stored.
    pub assistant_settings: Arc<dyn AssistantSettingsRepository>,
    /// Where the numbers of the assistant's use are stored.
    pub assistant_usage: Arc<dyn AssistantUsageRepository>,
    /// Where people's own AI keys are stored.
    pub own_keys: Arc<dyn OwnKeyRepository>,
    /// Where the audit log is read, and old events are deleted.
    pub audit: Arc<dyn AuditRepository>,
    connections: DatabaseConnections,
}

/// The connections an [`AppDatabase`] closes when the server stops.
#[derive(Clone)]
enum DatabaseConnections {
    Sqlite(SqliteDatabase),
    Postgres(PostgresDatabase),
}

impl AppDatabase {
    /// Closes every connection: SQLite folds its write-ahead log back into the file first.
    pub async fn close(&self) {
        match &self.connections {
            DatabaseConnections::Sqlite(database) => database.close().await,
            DatabaseConnections::Postgres(database) => database.close().await,
        }
    }
}

impl From<SqliteDatabase> for AppDatabase {
    fn from(database: SqliteDatabase) -> Self {
        let ports = Arc::new(database.clone());
        Self {
            health: ports.clone(),
            setup: ports.clone(),
            users: ports.clone(),
            instance_users: ports.clone(),
            avatars: ports.clone(),
            sessions: ports.clone(),
            single_sign_on: ports.clone(),
            access: ports.clone(),
            grants: ports.clone(),
            teams: ports.clone(),
            user_groups: ports.clone(),
            invitations: ports.clone(),
            password_resets: ports.clone(),
            email_confirmations: ports.clone(),
            notifications: ports.clone(),
            diagrams: ports.clone(),
            folders: ports.clone(),
            batches: ports.clone(),
            versions: ports.clone(),
            sharing: ports.clone(),
            discussions: ports.clone(),
            proposals: ports.clone(),
            embed_tokens: ports.clone(),
            api_tokens: ports.clone(),
            idempotency_keys: ports.clone(),
            snapshots: ports.clone(),
            instance_settings: ports.clone(),
            assistant_settings: ports.clone(),
            assistant_usage: ports.clone(),
            own_keys: ports.clone(),
            audit: ports,
            connections: DatabaseConnections::Sqlite(database),
        }
    }
}

impl From<PostgresDatabase> for AppDatabase {
    fn from(database: PostgresDatabase) -> Self {
        let ports = Arc::new(database.clone());
        Self {
            health: ports.clone(),
            setup: ports.clone(),
            users: ports.clone(),
            instance_users: ports.clone(),
            avatars: ports.clone(),
            sessions: ports.clone(),
            single_sign_on: ports.clone(),
            access: ports.clone(),
            grants: ports.clone(),
            teams: ports.clone(),
            user_groups: ports.clone(),
            invitations: ports.clone(),
            password_resets: ports.clone(),
            email_confirmations: ports.clone(),
            notifications: ports.clone(),
            diagrams: ports.clone(),
            folders: ports.clone(),
            batches: ports.clone(),
            versions: ports.clone(),
            sharing: ports.clone(),
            discussions: ports.clone(),
            proposals: ports.clone(),
            embed_tokens: ports.clone(),
            api_tokens: ports.clone(),
            idempotency_keys: ports.clone(),
            snapshots: ports.clone(),
            instance_settings: ports.clone(),
            assistant_settings: ports.clone(),
            assistant_usage: ports.clone(),
            own_keys: ports.clone(),
            audit: ports,
            connections: DatabaseConnections::Postgres(database),
        }
    }
}

/// Opens the app database the settings name (SV-07.2) and applies its migrations: the SQLite
/// file, or PostgreSQL after waiting for it to answer (SV-07.7). No error holds a database
/// password.
pub async fn open_app_database(settings: &Settings) -> Result<AppDatabase, DatabaseError> {
    match DatabaseLocation::from_settings(settings) {
        DatabaseLocation::SqliteFile(_) => Ok(open_sqlite_database(settings).await?.into()),
        DatabaseLocation::Postgres(postgres_url) => Ok(open_postgres_database(
            &postgres_url,
            settings.database_connect_wait(),
        )
        .await?
        .into()),
    }
}

/// Times are stored as RFC 3339 text in UTC, in both databases.
fn stored_time(time: OffsetDateTime) -> Result<String, AppError> {
    time.format(&Rfc3339).map_err(AppError::internal)
}

/// Whether a statement failed on a unique index, such as another user's email (AC-01.5). Both
/// drivers read their database's own code: PostgreSQL's `23505`, SQLite's
/// `SQLITE_CONSTRAINT_UNIQUE`.
fn is_unique_violation(error: &sqlx::Error) -> bool {
    matches!(error, sqlx::Error::Database(database_error) if database_error.is_unique_violation())
}

/// A time read back from its RFC 3339 text.
fn read_time(text: &str) -> Result<OffsetDateTime, AppError> {
    OffsetDateTime::parse(text, &Rfc3339).map_err(AppError::internal)
}

/// The highest of the levels [`diagram_levels_sql`] answers, `None` without any.
fn highest_level(levels: Vec<String>) -> Result<Option<AccessLevel>, AppError> {
    let mut highest = None;
    for level in levels {
        let level = AccessLevel::parse(&level)
            .ok_or_else(|| AppError::internal("a stored level is one of the four"))?;
        highest = highest.max(Some(level));
    }
    Ok(highest)
}

/// A diagram's access from its `visibility` and `share_id` columns.
/// A row of [`select_user_with_password_hash_sql`]: `id`, `name`, `email`, `role`, `password_hash` and the
/// id of their photo.
type UserWithPasswordHashRow = (
    String,
    String,
    String,
    String,
    Option<String>,
    Option<String>,
);

/// A user with their password's hash from their row.
fn user_with_password_hash(
    (id, name, email, role, password_hash, avatar_id): UserWithPasswordHashRow,
) -> UserWithPasswordHash {
    UserWithPasswordHash {
        user: User {
            id,
            name,
            email,
            role,
            avatar_id,
        },
        password_hash,
    }
}

fn diagram_access(visibility: &str, share_id: Option<String>) -> Result<DiagramAccess, AppError> {
    Ok(DiagramAccess {
        visibility: Visibility::parse(visibility)
            .ok_or_else(|| AppError::internal("a stored visibility is private or public"))?,
        share_id: share_id.map(ShareId::from_stored),
    })
}

/// A row of a diagram's version list as both adapters select it: `id`, `name`, `note`,
/// `revision`, `created_at` and the author's name (`NULL` once their account is deleted).
type VersionListRow = (String, String, String, i64, String, Option<String>);

/// A row of one version as both adapters select it: [`VersionListRow`]'s columns, then `document`.
type StoredVersionRow = (String, String, String, i64, String, Option<String>, String);

/// A version of the list from its row.
fn version_list_entry(
    (id, name, note, revision, created_at, author_name): VersionListRow,
) -> Result<VersionListEntry, AppError> {
    Ok(VersionListEntry {
        id,
        name,
        note,
        revision,
        created_at: read_time(&created_at)?,
        author_name,
    })
}

/// A version with its document from its row.
fn stored_version(
    (id, name, note, revision, created_at, author_name, document): StoredVersionRow,
) -> Result<StoredVersion, AppError> {
    Ok(StoredVersion {
        entry: version_list_entry((id, name, note, revision, created_at, author_name))?,
        document,
    })
}

/// The version list from its rows, newest `created_at` first, the higher id first on a tie. Sorted
/// on the read times, as `diagram_list_sql::diagram_list_entries` does.
fn version_list_entries(rows: Vec<VersionListRow>) -> Result<Vec<VersionListEntry>, AppError> {
    let mut entries = rows
        .into_iter()
        .map(version_list_entry)
        .collect::<Result<Vec<_>, AppError>>()?;
    entries.sort_by(|first, second| {
        second
            .created_at
            .cmp(&first.created_at)
            .then_with(|| second.id.cmp(&first.id))
    });
    Ok(entries)
}

/// A row of a public diagram's version list as both adapters select it: `id`, `name` and
/// `created_at`, all `NULL` in the one row of a diagram without versions.
type SharedVersionListRow = (Option<String>, Option<String>, Option<String>);

/// A row of one version of a public diagram as both adapters select it: `id`, `name`,
/// `created_at` and `document`.
type SharedVersionRow = (String, String, String, String);

/// A public diagram's version list from its rows, newest `created_at` first, the higher id first on
/// a tie, as [`version_list_entries`] sorts the owner's.
fn shared_version_list_entries(
    rows: Vec<SharedVersionListRow>,
) -> Result<Vec<SharedVersionListEntry>, AppError> {
    let mut entries = Vec::with_capacity(rows.len());
    for row in rows {
        if let (Some(id), Some(name), Some(created_at)) = row {
            entries.push(SharedVersionListEntry {
                id,
                name,
                created_at: read_time(&created_at)?,
            });
        }
    }
    entries.sort_by(|first, second| {
        second
            .created_at
            .cmp(&first.created_at)
            .then_with(|| second.id.cmp(&first.id))
    });
    Ok(entries)
}

/// A public diagram's version with its document from its row.
fn shared_version(
    (id, name, created_at, document): SharedVersionRow,
) -> Result<SharedVersion, AppError> {
    Ok(SharedVersion {
        entry: SharedVersionListEntry {
            id,
            name,
            created_at: read_time(&created_at)?,
        },
        document,
    })
}

/// The schemes of a PostgreSQL database setting.
pub const POSTGRES_URL_PREFIXES: [&str; 2] = ["postgres://", "postgresql://"];

/// What replaces a password in a database address that is shown or logged (SV-07.8).
pub const HIDDEN_PASSWORD: &str = "***";

/// Why the app database could not be opened. Each one names the database (a SQLite file's path,
/// or a PostgreSQL address with its password hidden), for the startup error.
#[derive(Debug, thiserror::Error)]
pub enum DatabaseError {
    /// A folder for the database could not be created.
    #[error("could not create the folder {}: {source}", .path.display())]
    CreateFolder {
        /// The folder.
        path: PathBuf,
        /// Why it failed.
        source: std::io::Error,
    },
    /// The database file could not be opened or created.
    #[error("could not open the app database {}: {source}", .path.display())]
    Open {
        /// The database file.
        path: PathBuf,
        /// Why it failed.
        source: sqlx::Error,
    },
    /// The migrations could not be applied.
    #[error("could not migrate the app database {database}: {source}")]
    Migrate {
        /// The SQLite file's path or the PostgreSQL address with its password hidden.
        database: String,
        /// Why it failed.
        source: MigrateError,
    },
    /// A row of the SQLite file refers to a row that is not there. Startup stops rather than serve
    /// a database that lost data.
    #[error(
        "the app database {} is damaged: a row in {table} refers to a row that does not exist; restore it from a backup",
        .path.display()
    )]
    BrokenReference {
        /// The database file.
        path: PathBuf,
        /// The table with the row.
        table: String,
    },
    /// The database holds a migration newer than any this build has, so a newer version of the
    /// server migrated it (SV-07.3). Startup stops rather than run on a schema it does not know.
    #[error(
        "the app database {database} was migrated by a newer version of DBTableSketch (migration {applied_version}); this build knows migrations up to {newest_known_version} ({newest_known_name})"
    )]
    NewerDatabase {
        /// The SQLite file's path or the PostgreSQL address with its password hidden.
        database: String,
        /// The applied migration this build does not have.
        applied_version: i64,
        /// The newest migration this build has.
        newest_known_version: i64,
        /// Its name, `sessions` for `0003_sessions.sql`.
        newest_known_name: String,
    },
    /// The PostgreSQL URL could not be read. The URL is not shown, since it can hold a password.
    #[error(
        "DBTABLESKETCH_DATABASE_URL is not a valid PostgreSQL URL (postgres://user:password@host:port/database)"
    )]
    InvalidPostgresUrl,
    /// PostgreSQL did not answer within the connect wait (SV-07.7). Names the host, never the
    /// password.
    #[error(
        "could not reach the PostgreSQL database at {host} within {} (the last try: {reason})",
        seconds_text(*.wait_seconds)
    )]
    Unreachable {
        /// The host and port, `db.example.com:5432`.
        host: String,
        /// How long startup tried, `DBTABLESKETCH_DATABASE_CONNECT_SECONDS`.
        wait_seconds: u64,
        /// Why the last try failed, without the URL.
        reason: String,
    },
}

/// `1 second`, `30 seconds`.
fn seconds_text(seconds: u64) -> String {
    if seconds == 1 {
        return "1 second".to_owned();
    }
    format!("{seconds} seconds")
}

/// The error for a failed migration run on `database`: [`DatabaseError::NewerDatabase`] when the
/// database holds a migration newer than the newest in `migrator`, otherwise
/// [`DatabaseError::Migrate`].
fn migration_error(source: MigrateError, migrator: &Migrator, database: String) -> DatabaseError {
    let newest_known = migrator.iter().max_by_key(|migration| migration.version);
    match (source, newest_known) {
        (MigrateError::VersionMissing(applied_version), Some(newest_known))
            if applied_version > newest_known.version =>
        {
            DatabaseError::NewerDatabase {
                database,
                applied_version,
                newest_known_version: newest_known.version,
                newest_known_name: newest_known.description.to_string(),
            }
        }
        (source, _) => DatabaseError::Migrate { database, source },
    }
}

/// Where the app database is, worked out from the settings by [`DatabaseLocation::from_settings`].
/// The settings checked the URL's scheme already, so every value is one of these.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DatabaseLocation {
    /// A SQLite file: `sqlite://<path>`, or `dbtablesketch.sqlite3` in the data folder.
    SqliteFile(PathBuf),
    /// A PostgreSQL database: `postgres://...` or `postgresql://...`.
    Postgres(PostgresUrl),
}

impl DatabaseLocation {
    /// The database the settings name: PostgreSQL for a `postgres://` or `postgresql://` URL,
    /// otherwise the SQLite file of [`database_path`].
    pub fn from_settings(settings: &Settings) -> Self {
        let database_url = settings
            .database_url
            .as_ref()
            .map(|database_url| database_url.value());
        match database_url {
            Some(database_url) if is_postgres_url(database_url) => {
                Self::Postgres(PostgresUrl(database_url.to_owned()))
            }
            _ => Self::SqliteFile(database_path(settings)),
        }
    }

    /// The database kind as the startup line names it: `sqlite` or `postgres`.
    pub fn kind(&self) -> &'static str {
        match self {
            Self::SqliteFile(_) => "sqlite",
            Self::Postgres(_) => "postgres",
        }
    }

    /// The address the startup line shows: the SQLite file's full path, or the PostgreSQL URL with
    /// its password replaced by `***` (SV-07.8).
    pub fn address(&self) -> String {
        match self {
            Self::SqliteFile(path) => std::path::absolute(path)
                .unwrap_or_else(|_| path.clone())
                .display()
                .to_string(),
            Self::Postgres(postgres_url) => redacted_database_address(postgres_url.value()),
        }
    }
}

/// A PostgreSQL URL. It can hold a password, so `Debug` shows only the redacted address.
#[derive(Clone, PartialEq, Eq)]
pub struct PostgresUrl(String);

impl PostgresUrl {
    /// The URL as it was set, for the one place that connects with it.
    pub fn value(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for PostgresUrl {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            formatter,
            "PostgresUrl({})",
            redacted_database_address(&self.0)
        )
    }
}

/// Whether a database URL names PostgreSQL (`postgres://` or `postgresql://`).
pub fn is_postgres_url(database_url: &str) -> bool {
    POSTGRES_URL_PREFIXES
        .iter()
        .any(|prefix| database_url.starts_with(prefix))
}

/// A database URL with the password in its user part replaced by `***`
/// (`postgres://user:***@host:5432/db`), for the startup line and error messages (SV-07.8).
///
/// The user part ends at the last `@` before the query (`?`) or fragment (`#`), so a password
/// with an `@` or `/` that was not percent-encoded is hidden as a whole as well. A URL without
/// `scheme://` or without a password comes back as it is.
pub fn redacted_database_address(database_url: &str) -> String {
    let Some((scheme, after_scheme)) = database_url.split_once("://") else {
        return database_url.to_owned();
    };
    let query_start = after_scheme.find(['?', '#']).unwrap_or(after_scheme.len());
    let Some(user_part_end) = after_scheme[..query_start].rfind('@') else {
        return database_url.to_owned();
    };
    let user_part = &after_scheme[..user_part_end];
    let Some((user_name, _password)) = user_part.split_once(':') else {
        return database_url.to_owned();
    };
    let after_user_part = &after_scheme[user_part_end..];
    format!("{scheme}://{user_name}:{HIDDEN_PASSWORD}{after_user_part}")
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A test password, built at run time (the server-accounts plan's D8).
    fn test_password() -> String {
        "not-a-real-password-".repeat(2)
    }

    // AC: SV-07.8
    #[test]
    fn sv_07_8_the_password_in_a_postgres_url_is_replaced() {
        let password = test_password();
        let address = redacted_database_address(&format!(
            "postgres://dbtablesketch:{password}@db.example.com:5432/dbtablesketch"
        ));
        assert_eq!(
            address,
            "postgres://dbtablesketch:***@db.example.com:5432/dbtablesketch"
        );
    }

    // AC: SV-07.8
    #[test]
    fn sv_07_8_the_password_in_a_postgresql_url_with_a_query_is_replaced() {
        let password = test_password();
        let address = redacted_database_address(&format!(
            "postgresql://ada:{password}@localhost/dbtablesketch?sslmode=require"
        ));
        assert_eq!(
            address,
            "postgresql://ada:***@localhost/dbtablesketch?sslmode=require"
        );
    }

    // AC: SV-07.8
    #[test]
    fn sv_07_8_a_url_without_a_password_is_kept() {
        for database_url in [
            "postgres://db.example.com:5432/dbtablesketch",
            "postgres://ada@db.example.com/dbtablesketch",
            "sqlite://data/dbtablesketch.sqlite3",
        ] {
            assert_eq!(redacted_database_address(database_url), database_url);
        }
    }

    // AC: SV-07.8
    #[test]
    fn sv_07_8_an_escaped_or_unescaped_password_is_hidden_as_a_whole() {
        let password = test_password();
        let escaped = redacted_database_address(&format!(
            "postgres://ada:{password}%40%2F%3A@db.example.com/dbtablesketch"
        ));
        assert_eq!(escaped, "postgres://ada:***@db.example.com/dbtablesketch");
        let unescaped = redacted_database_address(&format!(
            "postgres://ada:{password}@/:@db.example.com/dbtablesketch"
        ));
        assert_eq!(unescaped, "postgres://ada:***@db.example.com/dbtablesketch");
    }

    // AC: SV-07.8
    #[test]
    fn sv_07_8_debug_hides_the_password_of_a_postgres_url() {
        let password = test_password();
        let postgres_url = PostgresUrl(format!("postgres://ada:{password}@localhost/db"));
        let debug_text = format!("{postgres_url:?}");
        assert!(!debug_text.contains(&password), "debug: {debug_text}");
        assert_eq!(debug_text, "PostgresUrl(postgres://ada:***@localhost/db)");
    }
}
