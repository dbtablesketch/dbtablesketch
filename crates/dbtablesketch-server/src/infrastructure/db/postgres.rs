//! The PostgreSQL app database: its connections, its migrations and the ports it implements, with
//! the SQLite adapter's behavior value for value (decision D3 of the server-postgres plan).

mod account_deletion;
mod api_tokens;
mod assistant;
mod audit_events;
mod avatars;
mod batches;
mod diagram_moves;
mod discussions;
mod documents;
mod email_confirmations;
mod embed_tokens;
mod folders;
mod grants;
mod groups;
mod idempotency_keys;
mod invitations;
mod notifications;
mod own_keys;
mod password_resets;
mod place_locks;
mod proposals;
mod provider_memberships;
mod single_sign_on;
mod teams;
mod users;

use std::net::IpAddr;
use std::str::FromStr;
use std::time::Duration;

use async_trait::async_trait;
use rustls::CertificateError;
use sqlx::migrate::Migrator;
use sqlx::postgres::{PgConnectOptions, PgPoolOptions};
use sqlx::{PgConnection, PgPool, Postgres, Transaction};
use time::OffsetDateTime;

use self::audit_events::{insert_audit_event, insert_diagram_event};
use self::discussions::keep_last_places;
use self::documents::read_removed_objects;
use self::idempotency_keys::give_key_what_it_made;
use self::invitations::find_by_token_hash;
use self::place_locks::PlaceLock;
use self::users::lock_admin_changes;
use super::diagram_list_sql::{
    DiagramListRow, POSTGRES_PAGE, diagram_list_entries, diagram_list_entry, list_statement,
    one_in_place_statement, page_start,
};
use super::document_sql::{self, missing_batches};
use super::email_confirmation_sql;
use super::user_list_sql;
use super::{
    DatabaseError, PostgresUrl, SharedVersionListRow, SharedVersionRow, StoredVersionRow,
    UserWithPasswordHashRow, VersionListRow, diagram_access, grant_sql, highest_level,
    invitation_sql, is_unique_violation, migration_error, read_time, redacted_database_address,
    shared_version, shared_version_list_entries, stored_time, stored_version, team_sql,
    user_with_password_hash, version_list_entries,
};
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::access::repository::{AccessRepository, PersonOnDiagram};
use crate::features::accounts::repository::{
    NewUser, PasswordSetter, ProfileUpdate, User, UserRepository, UserWithPasswordHash,
};
use crate::features::api::idempotency::{KeyedRequest, MadeByKey};
use crate::features::audit::event::{
    AccountWay, AuditDetails, AuditEvent, AuditSource, SignInFailure,
};
use crate::features::audit::kind::AuditKind;
use crate::features::auth::repository::{
    NewSession, SessionRepository, SetupState, SignInAttempt, SignedInWith, StoredSession,
};
use crate::features::diagrams::place::{MoveCheck, MoveOutlook};
use crate::features::diagrams::repository::{
    CreateOutcome, DiagramChange, DiagramListEntry, DiagramPlace, DiagramPosition,
    DiagramRepository, NewDiagram, SaveOutcome, StoredDiagram, ThumbnailOutcome,
};
use crate::features::diagrams::service::diagram_not_found;
use crate::features::health::HealthCheck;
use crate::features::instance::repository::{InstanceSettingsRepository, SettingChangesReader};
use crate::features::sharing::repository::{
    NewShareIdOutcome, ShareImage, ShareImageOutcome, SharedDiagram, SharedVersion,
    SharedVersionListEntry, SharingRepository, Visibility,
};
use crate::features::sharing::share_id::ShareId;
use crate::features::single_sign_on::team_memberships::ProviderVisit;
use crate::features::snapshots::repository::{
    NewSnapshot, OpenSnapshotOutcome, SnapshotRepository, StoredSnapshot,
};
use crate::features::snapshots::snapshot_id::SnapshotId;
use crate::features::teams::role::{RoleCheck, TeamRole};
use crate::features::versions::repository::{
    NewVersion, StoredVersion, TagOutcome, VersionAuthor, VersionListEntry, VersionRepository,
};

/// The PostgreSQL migrations from `migrations/postgres/`, built into the binary: the same versions
/// and names as the SQLite ones (SV-07.4). sqlx runs each one in a transaction of its own
/// (SV-07.3).
pub static POSTGRES_MIGRATOR: Migrator = sqlx::migrate!("./migrations/postgres");

/// How long startup waits between two tries to reach PostgreSQL (SV-07.7).
const CONNECT_RETRY_INTERVAL: Duration = Duration::from_secs(1);

/// How many connections requests share.
const POSTGRES_CONNECTIONS: u32 = 10;

/// The open PostgreSQL app database: one pool, since PostgreSQL takes many writers at once.
#[derive(Clone)]
pub struct PostgresDatabase {
    pool: PgPool,
}

impl PostgresDatabase {
    /// The connections the repositories use.
    pub fn pool(&self) -> &PgPool {
        &self.pool
    }

    /// Closes every connection.
    pub async fn close(&self) {
        self.pool.close().await;
    }

    /// Starts a write on a diagram for a person who needs a level on it, refused as
    /// [`check_level_for_write`] does.
    async fn begin_checked_write(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
    ) -> Result<Transaction<'static, Postgres>, AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        check_level_for_write(&mut transaction, level_check, diagram_id).await?;
        Ok(transaction)
    }

    /// Starts a write that the log of the diagram's team tells about (row A4), refused as
    /// [`LevelCheck::judge`] does. The team is locked before the diagram: the event refers to the
    /// team, and whoever holds the team, to delete it or to remove a member, waits for its diagrams.
    async fn begin_administering_write(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
    ) -> Result<Transaction<'static, Postgres>, AppError> {
        let mut transaction = self.begin_in_place_of(PlaceLock::Team, diagram_id).await?;
        check_level_for_write(&mut transaction, level_check, diagram_id).await?;
        Ok(transaction)
    }

    /// Starts making a diagram in a team, refused as [`RoleCheck::judge`] does (row B2). The team is
    /// locked with a shared lock, so nobody is removed from it and no default level changes until
    /// the diagram has its grants.
    async fn begin_diagram_in_team(
        &self,
        creator_user_id: &str,
        team_id: &str,
    ) -> Result<Transaction<'static, Postgres>, AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        sqlx::query("SELECT id FROM teams WHERE id = $1 FOR SHARE")
            .bind(team_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let role = sqlx::query_scalar::<_, String>(team_sql::SELECT_ROLE)
            .bind(team_id)
            .bind(creator_user_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        RoleCheck::new(creator_user_id, TeamRole::Member)
            .judge(role.as_deref().map(team_sql::stored_role).transpose()?)?;
        Ok(transaction)
    }
}

/// Locks the diagram's row, so writes on one diagram run one after the other.
async fn lock_diagram(
    transaction: &mut Transaction<'static, Postgres>,
    diagram_id: &str,
) -> Result<(), AppError> {
    sqlx::query("SELECT id FROM diagrams WHERE id = $1 FOR UPDATE")
        .bind(diagram_id)
        .execute(&mut **transaction)
        .await
        .map_err(AppError::internal)?;
    Ok(())
}

/// Asks for a level on a diagram inside a write's transaction, refused as [`LevelCheck::judge`]
/// does. First the diagram's row is locked, so writes on one diagram run one after the other and
/// never wait for each other in a circle. Then every row that gives the person a level is read with
/// a shared lock: a request that takes one away either came first, and this finds it gone, or waits
/// until this write is done.
async fn check_level_for_write(
    transaction: &mut Transaction<'static, Postgres>,
    level_check: LevelCheck<'_>,
    diagram_id: &str,
) -> Result<(), AppError> {
    lock_diagram(transaction, diagram_id).await?;
    let levels = sqlx::query_scalar::<_, String>(diagram_levels_sql!(" FOR SHARE"))
        .bind(diagram_id)
        .bind(level_check.user_id)
        .fetch_all(&mut **transaction)
        .await
        .map_err(AppError::internal)?;
    level_check.judge(highest_level(levels)?)?;
    Ok(())
}

/// Connects to the PostgreSQL database at `postgres_url`, trying again every second until
/// `connect_wait` has passed (SV-07.7), since a database started next to the server can take a
/// while to answer, then applies every migration from `migrations/postgres/`. Runs before the
/// server listens; a database migrated by a newer version is an error. No error names the
/// password: an invalid URL is not shown at all, an unreachable database names only its host and
/// port, and a failed migration names the address with its password hidden.
pub async fn open_postgres_database(
    postgres_url: &PostgresUrl,
    connect_wait: Duration,
) -> Result<PostgresDatabase, DatabaseError> {
    let connect_options = PgConnectOptions::from_str(postgres_url.value())
        .map_err(|_| DatabaseError::InvalidPostgresUrl)?;
    let host = format!(
        "{}:{}",
        connect_options.get_host(),
        connect_options.get_port()
    );
    let pool_options = PgPoolOptions::new()
        .max_connections(POSTGRES_CONNECTIONS)
        .acquire_timeout(connect_wait);

    let mut last_failure = String::from("no answer");
    let tries = async {
        loop {
            match pool_options
                .clone()
                .connect_with(connect_options.clone())
                .await
            {
                Ok(pool) => return pool,
                Err(error) => {
                    last_failure = connect_failure_reason(&error);
                    tracing::debug!(%host, reason = %last_failure, "PostgreSQL did not answer yet");
                    tokio::time::sleep(CONNECT_RETRY_INTERVAL).await;
                }
            }
        }
    };
    let pool = match tokio::time::timeout(connect_wait, tries).await {
        Ok(pool) => pool,
        Err(_) => {
            return Err(DatabaseError::Unreachable {
                host,
                wait_seconds: connect_wait.as_secs(),
                reason: last_failure,
            });
        }
    };

    if let Err(source) = POSTGRES_MIGRATOR.run(&pool).await {
        pool.close().await;
        return Err(migration_error(
            source,
            &POSTGRES_MIGRATOR,
            redacted_database_address(postgres_url.value()),
        ));
    }
    Ok(PostgresDatabase { pool })
}

/// Why one try to connect failed, in words that never hold the URL or the password: the server's
/// own message (`password authentication failed for user "ada"`), what is wrong with its
/// certificate, the network error, or the kind of failure.
fn connect_failure_reason(error: &sqlx::Error) -> String {
    match error {
        sqlx::Error::Database(database_error) => database_error.message().to_owned(),
        sqlx::Error::Io(io_error) => io_failure_reason(io_error),
        sqlx::Error::Tls(tls_error) => format!("the TLS connection failed: {tls_error}"),
        sqlx::Error::PoolTimedOut => "no answer".to_owned(),
        _ => "the connection failed".to_owned(),
    }
}

/// Why reading or writing failed while connecting. A TLS handshake reports a certificate it
/// refuses this way too, as a rustls error inside the I/O error.
fn io_failure_reason(io_error: &std::io::Error) -> String {
    if io_error.kind() == std::io::ErrorKind::NotFound {
        return "a certificate or key file the address names was not found, or its socket"
            .to_owned();
    }
    let tls_error = io_error
        .get_ref()
        .and_then(|source| source.downcast_ref::<rustls::Error>());
    match tls_error {
        Some(rustls::Error::InvalidCertificate(CertificateError::UnknownIssuer)) => {
            "the database's certificate is not signed by an authority this server trusts; \
             `sslrootcert` in the address names the certificate of another one"
                .to_owned()
        }
        Some(rustls::Error::InvalidCertificate(
            CertificateError::NotValidForName | CertificateError::NotValidForNameContext { .. },
        )) => "the database's certificate is for another host name".to_owned(),
        _ => io_error.to_string(),
    }
}

#[async_trait]
impl HealthCheck for PostgresDatabase {
    async fn database_answers(&self) -> bool {
        sqlx::query("SELECT 1").execute(&self.pool).await.is_ok()
    }
}

#[async_trait]
impl SetupState for PostgresDatabase {
    async fn has_any_user(&self) -> Result<bool, AppError> {
        sqlx::query_scalar::<_, bool>("SELECT EXISTS (SELECT 1 FROM users)")
            .fetch_one(&self.pool)
            .await
            .map_err(AppError::internal)
    }
}

/// Stores a member with the event of their account, `None` when somebody has the email.
async fn insert_member(
    connection: &mut PgConnection,
    new_user: NewUser,
    way: AccountWay,
    client_address: IpAddr,
) -> Result<Option<User>, AppError> {
    let created_at = stored_time(new_user.created_at)?;
    let email_confirmed_at = new_user.email_confirmed_at.map(stored_time).transpose()?;
    // `ON CONFLICT DO NOTHING` with no target covers the unique index on `lower(email)`, so an
    // email that differs only in case is skipped in the same statement as the insert (AC-01.3).
    let inserted = sqlx::query(
        "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at, \
         email_confirmed_at) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT DO NOTHING",
    )
    .bind(&new_user.id)
    .bind(&new_user.name)
    .bind(&new_user.email)
    .bind(&new_user.password_hash)
    .bind(&new_user.role)
    .bind(&created_at)
    .bind(&created_at)
    .bind(&email_confirmed_at)
    .execute(&mut *connection)
    .await
    .map_err(AppError::internal)?;
    if inserted.rows_affected() == 0 {
        return Ok(None);
    }
    let source =
        AuditSource::by_user(&new_user.id, new_user.created_at).from_address(client_address);
    let details = AuditDetails::way(way);
    let event = AuditEvent::of_instance(AuditKind::AccountCreated, &new_user.id, details);
    insert_audit_event(&mut *connection, source, event).await?;
    Ok(Some(User {
        id: new_user.id,
        name: new_user.name,
        email: new_user.email,
        role: new_user.role,
        avatar_id: None,
    }))
}

#[async_trait]
impl UserRepository for PostgresDatabase {
    async fn create_first_user(
        &self,
        new_user: NewUser,
        client_address: IpAddr,
    ) -> Result<Option<User>, AppError> {
        let created_at = stored_time(new_user.created_at)?;
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        // Two setups at the same time could both see no user under PostgreSQL's default isolation
        // and both insert one. This lock mode conflicts with itself, so the second setup waits
        // until the first commits, and its insert then sees the first user (SV-03.5).
        sqlx::query("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE")
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let inserted = sqlx::query(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             SELECT $1, $2, $3, $4, $5, $6, $7 WHERE NOT EXISTS (SELECT 1 FROM users)",
        )
        .bind(&new_user.id)
        .bind(&new_user.name)
        .bind(&new_user.email)
        .bind(&new_user.password_hash)
        .bind(&new_user.role)
        .bind(&created_at)
        .bind(&created_at)
        .execute(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        if inserted.rows_affected() == 0 {
            return Ok(None);
        }
        let source =
            AuditSource::by_user(&new_user.id, new_user.created_at).from_address(client_address);
        let details = AuditDetails::way(AccountWay::Setup);
        let event = AuditEvent::of_instance(AuditKind::AccountCreated, &new_user.id, details);
        insert_audit_event(&mut transaction, source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(Some(User {
            id: new_user.id,
            name: new_user.name,
            email: new_user.email,
            role: new_user.role,
            avatar_id: None,
        }))
    }

    async fn create_member(
        &self,
        new_user: NewUser,
        way: AccountWay,
        client_address: IpAddr,
    ) -> Result<Option<User>, AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let created_user = insert_member(&mut transaction, new_user, way, client_address).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(created_user)
    }

    async fn create_member_by_instance_invitation(
        &self,
        new_user: NewUser,
        token_hash: &str,
        client_address: IpAddr,
    ) -> Result<Option<User>, AppError> {
        let now = new_user.created_at;
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        // Its maker is judged as they are now, and nobody takes the role away meanwhile.
        lock_admin_changes(&mut transaction).await?;
        let invitation = find_by_token_hash(&mut transaction, token_hash)
            .await?
            .filter(|invitation| invitation.is_open(now) && invitation.target.is_instance())
            .ok_or(AppError::InvitationNotFound)?;
        let used = sqlx::query(invitation_sql::DELETE_USED)
            .bind(&invitation.id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if used.rows_affected() == 0 {
            return Err(AppError::InvitationNotFound);
        }
        let way = AccountWay::Invitation;
        let created_user = insert_member(&mut transaction, new_user, way, client_address).await?;
        if created_user.is_some() {
            transaction.commit().await.map_err(AppError::internal)?;
        }
        Ok(created_user)
    }

    async fn find_by_email(&self, email: &str) -> Result<Option<UserWithPasswordHash>, AppError> {
        // The unique index `users_email_lower` is on `lower(email)`.
        let row = sqlx::query_as::<_, UserWithPasswordHashRow>(concat!(
            select_user_with_password_hash_sql!(),
            "WHERE lower(users.email) = lower($1)"
        ))
        .bind(email.trim())
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(row.map(user_with_password_hash))
    }

    async fn find_with_password_hash(
        &self,
        user_id: &str,
    ) -> Result<Option<UserWithPasswordHash>, AppError> {
        let row = sqlx::query_as::<_, UserWithPasswordHashRow>(concat!(
            select_user_with_password_hash_sql!(),
            "WHERE users.id = $1"
        ))
        .bind(user_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(row.map(user_with_password_hash))
    }

    async fn update_profile(
        &self,
        user_id: &str,
        name: &str,
        email: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<ProfileUpdate, AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let is_new_email = sqlx::query_scalar::<_, bool>(
            "SELECT lower(email) <> lower($1) FROM users WHERE id = $2 FOR NO KEY UPDATE",
        )
        .bind(email)
        .bind(user_id)
        .fetch_optional(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        let Some(is_new_email) = is_new_email else {
            return Ok(ProfileUpdate::NotFound);
        };
        // The unique index on the email refuses another user's email inside this statement, so
        // two changes at the same time cannot both store it (AC-01.5).
        let updated = sqlx::query_as::<_, (String, String, String, String, Option<String>)>(
            "UPDATE users SET name = $1, email = $2, updated_at = $3, email_confirmed_at = \
             CASE WHEN lower(email) = lower($2) THEN email_confirmed_at END WHERE id = $4 \
             RETURNING id, name, email, role, \
             (SELECT avatar_id FROM user_avatars WHERE user_avatars.user_id = users.id)",
        )
        .bind(name)
        .bind(email)
        .bind(stored_time(audit_source.at)?)
        .bind(user_id)
        .fetch_one(&mut *transaction)
        .await;
        let (id, name, email, role, avatar_id) = match updated {
            Ok(row) => row,
            Err(error) if is_unique_violation(&error) => return Ok(ProfileUpdate::EmailTaken),
            Err(error) => return Err(AppError::internal(error)),
        };
        if is_new_email {
            for delete_links in email_confirmation_sql::DELETE_LINKS_TO_EARLIER_ADDRESS {
                sqlx::query(delete_links)
                    .bind(user_id)
                    .execute(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
            }
            let event =
                AuditEvent::of_instance(AuditKind::EmailChanged, user_id, AuditDetails::none());
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(ProfileUpdate::Updated(User {
            id,
            name,
            email,
            role,
            avatar_id,
        }))
    }

    async fn set_password_hash(
        &self,
        user_id: &str,
        password_hash: &str,
        setter: PasswordSetter<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        let kept_session_token_hash = setter.kept_session_token_hash();
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        // The sessions before the person, as deleting an account locks them, so that the two never
        // wait for each other in a circle.
        end_sessions(&mut transaction, user_id, kept_session_token_hash).await?;
        let is_stored =
            sqlx::query_scalar::<_, String>("SELECT id FROM users WHERE id = $1 FOR UPDATE")
                .bind(user_id)
                .fetch_optional(&mut *transaction)
                .await
                .map_err(AppError::internal)?
                .is_some();
        if !is_stored {
            return Ok(false);
        }
        sqlx::query("UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3")
            .bind(password_hash)
            .bind(stored_time(audit_source.at)?)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        // Once more, for a session that started before the person was locked.
        end_sessions(&mut transaction, user_id, kept_session_token_hash).await?;
        insert_audit_event(&mut transaction, audit_source, setter.audit_event(user_id)).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
    }

    async fn delete_account(
        &self,
        user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        self.delete_account_with_teams(user_id, None, audit_source)
            .await
    }
}

/// Stores a session with the event of the sign-in that starts it, and locks its person until the
/// transaction ends. A suspended account is refused (`account_suspended`).
async fn insert_session(
    connection: &mut PgConnection,
    new_session: &NewSession,
    sign_in: Option<SignInAttempt<'_>>,
) -> Result<(), AppError> {
    let created_at = stored_time(new_session.created_at)?;
    let recorded = sqlx::query(user_list_sql::RECORD_SIGN_IN)
        .bind(&created_at)
        .bind(&new_session.user_id)
        .execute(&mut *connection)
        .await
        .map_err(AppError::internal)?;
    if recorded.rows_affected() == 0 {
        let person_count = sqlx::query_scalar::<_, i64>(user_list_sql::COUNT_PERSON)
            .bind(&new_session.user_id)
            .fetch_one(connection)
            .await
            .map_err(AppError::internal)?;
        return Err(user_list_sql::sign_in_refusal(person_count));
    }
    sqlx::query(
        "INSERT INTO sessions (token_hash, user_id, created_at, last_used_at, expires_at, \
         signed_in_with) VALUES ($1, $2, $3, $4, $5, $6)",
    )
    .bind(&new_session.token_hash)
    .bind(&new_session.user_id)
    .bind(&created_at)
    .bind(&created_at)
    .bind(stored_time(new_session.expires_at)?)
    .bind(new_session.signed_in_with.as_str())
    .execute(&mut *connection)
    .await
    .map_err(AppError::internal)?;
    if let Some(sign_in) = sign_in {
        let details = AuditDetails::way(sign_in.way);
        let event = AuditEvent::of_instance(AuditKind::SignedIn, &new_session.user_id, details);
        insert_audit_event(connection, sign_in.audit_source, event).await?;
    }
    Ok(())
}

#[async_trait]
impl SessionRepository for PostgresDatabase {
    async fn create_session(
        &self,
        new_session: NewSession,
        sign_in: Option<SignInAttempt<'_>>,
    ) -> Result<(), AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        insert_session(&mut transaction, &new_session, sign_in).await?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn create_provider_session(
        &self,
        new_session: NewSession,
        sign_in: Option<SignInAttempt<'_>>,
        visit: ProviderVisit<'_>,
    ) -> Result<bool, AppError> {
        self.store_provider_session(&new_session, sign_in, visit)
            .await
    }

    async fn record_failed_sign_in(
        &self,
        user_id: &str,
        sign_in: SignInAttempt<'_>,
        failure: SignInFailure,
    ) -> Result<(), AppError> {
        let mut connection = self.pool.acquire().await.map_err(AppError::internal)?;
        let details = AuditDetails::failed_sign_in(sign_in.way, failure);
        let event = AuditEvent::of_instance(AuditKind::SignInFailed, user_id, details);
        insert_audit_event(&mut connection, sign_in.audit_source, event).await
    }

    async fn find_session(&self, token_hash: &str) -> Result<Option<StoredSession>, AppError> {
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
                Option<String>,
                Option<String>,
            ),
        >(
            "SELECT users.id, users.name, users.email, users.role, sessions.last_used_at, \
             sessions.expires_at, sessions.signed_in_with, sessions.signed_in_again_at, \
             user_avatars.avatar_id \
             FROM sessions JOIN users ON users.id = sessions.user_id \
             LEFT JOIN user_avatars ON user_avatars.user_id = users.id \
             WHERE sessions.token_hash = $1",
        )
        .bind(token_hash)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        let Some((
            id,
            name,
            email,
            role,
            last_used_at,
            expires_at,
            signed_in_with,
            signed_in_again_at,
            avatar_id,
        )) = row
        else {
            return Ok(None);
        };
        Ok(Some(StoredSession {
            user: User {
                id,
                name,
                email,
                role,
                avatar_id,
            },
            last_used_at: read_time(&last_used_at)?,
            expires_at: read_time(&expires_at)?,
            signed_in_with: SignedInWith::parse(&signed_in_with)
                .ok_or_else(|| AppError::internal("a stored session has a known way"))?,
            signed_in_again_at: signed_in_again_at.as_deref().map(read_time).transpose()?,
        }))
    }

    async fn renew_session(
        &self,
        token_hash: &str,
        last_used_at: OffsetDateTime,
        expires_at: OffsetDateTime,
    ) -> Result<(), AppError> {
        sqlx::query("UPDATE sessions SET last_used_at = $1, expires_at = $2 WHERE token_hash = $3")
            .bind(stored_time(last_used_at)?)
            .bind(stored_time(expires_at)?)
            .bind(token_hash)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn delete_session(&self, token_hash: &str) -> Result<(), AppError> {
        sqlx::query("DELETE FROM sessions WHERE token_hash = $1")
            .bind(token_hash)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn delete_user_sessions(
        &self,
        user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let ended_session_count = end_sessions(&mut transaction, user_id, "").await?;
        if ended_session_count > 0 {
            let kind = AuditKind::SignedOutEverywhere;
            let event = AuditEvent::of_instance(kind, user_id, AuditDetails::none());
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        transaction.commit().await.map_err(AppError::internal)
    }
}

/// Ends the user's sessions but the one with the kept token hash, inside the transaction of what ends
/// them, and answers how many. An empty hash keeps none.
async fn end_sessions(
    connection: &mut PgConnection,
    user_id: &str,
    kept_token_hash: &str,
) -> Result<u64, AppError> {
    let deleted = sqlx::query("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2")
        .bind(user_id)
        .bind(kept_token_hash)
        .execute(connection)
        .await
        .map_err(AppError::internal)?;
    Ok(deleted.rows_affected())
}

#[async_trait]
impl AccessRepository for PostgresDatabase {
    async fn find_level(
        &self,
        user_id: &str,
        diagram_id: &str,
    ) -> Result<Option<AccessLevel>, AppError> {
        let levels = sqlx::query_scalar::<_, String>(diagram_levels_sql!(""))
            .bind(diagram_id)
            .bind(user_id)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?;
        highest_level(levels)
    }

    async fn find_person(
        &self,
        user_id: &str,
        diagram_id: &str,
    ) -> Result<Option<PersonOnDiagram>, AppError> {
        let person = sqlx::query_as::<_, (String, bool, Option<String>)>(
            grant_sql::SELECT_PERSON_ON_DIAGRAM,
        )
        .bind(diagram_id)
        .bind(user_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(person.map(|(name, is_guest, avatar_id)| PersonOnDiagram {
            name,
            is_guest,
            avatar_id,
        }))
    }

    async fn is_diagram_there(&self, diagram_id: &str) -> Result<bool, AppError> {
        sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM diagrams WHERE id = $1)")
            .bind(diagram_id)
            .fetch_one(&self.pool)
            .await
            .map_err(AppError::internal)
    }
}

impl PostgresDatabase {
    /// Stores a new diagram, and gives the key of the request that made it the diagram in the same
    /// transaction.
    async fn store_new_diagram(
        &self,
        new_diagram: NewDiagram,
        keyed_request: Option<&KeyedRequest>,
    ) -> Result<CreateOutcome, AppError> {
        let created_at = stored_time(new_diagram.created_at)?;
        let list_fields = &new_diagram.list_fields;
        let creator_user_id = new_diagram.creator_user_id.as_str();
        let team_id = new_diagram.team_id.as_deref();
        let owner_user_id = match team_id {
            Some(_) => None,
            None => Some(creator_user_id),
        };
        let mut transaction = match team_id {
            Some(team_id) => self.begin_diagram_in_team(creator_user_id, team_id).await?,
            None => self.pool.begin().await.map_err(AppError::internal)?,
        };
        // An id any user's diagram has already changes no row (decision D2).
        let inserted = sqlx::query(
            "INSERT INTO diagrams (id, owner_user_id, team_id, creator_user_id, revision, \
             name, description, dialect, table_count, is_locked, created_at, updated_at) \
             VALUES ($1, $2, $3, $4, 1, $5, $6, $7, $8, $9, $10, $10) \
             ON CONFLICT (id) DO NOTHING",
        )
        .bind(&new_diagram.id)
        .bind(owner_user_id)
        .bind(team_id)
        .bind(creator_user_id)
        .bind(&list_fields.name)
        .bind(&list_fields.description)
        .bind(&list_fields.dialect)
        .bind(list_fields.table_count)
        .bind(list_fields.is_locked)
        .bind(&created_at)
        .execute(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        if inserted.rows_affected() == 0 {
            return Ok(CreateOutcome::AlreadyExists);
        }
        sqlx::query(document_sql::INSERT_DOCUMENT)
            .bind(&new_diagram.id)
            .bind(&new_diagram.document)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if let Some(team_id) = team_id {
            for (statement, second_value) in [
                (grant_sql::INSERT_DEFAULT_GRANTS, team_id),
                (grant_sql::INSERT_CREATOR_GRANT, creator_user_id),
            ] {
                sqlx::query(statement)
                    .bind(&new_diagram.id)
                    .bind(second_value)
                    .execute(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
            }
        }
        // The last lock it takes, so it never waits for whoever deletes the key.
        if let Some(keyed_request) = keyed_request {
            let made = MadeByKey::Diagram(new_diagram.id.clone());
            give_key_what_it_made(&mut transaction, keyed_request, &made).await?;
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(CreateOutcome::Created {
            revision: 1,
            updated_at: new_diagram.created_at,
        })
    }
}

#[async_trait]
impl DiagramRepository for PostgresDatabase {
    async fn create(&self, new_diagram: NewDiagram) -> Result<CreateOutcome, AppError> {
        self.store_new_diagram(new_diagram, None).await
    }

    async fn create_for_key(
        &self,
        new_diagram: NewDiagram,
        keyed_request: &KeyedRequest,
    ) -> Result<CreateOutcome, AppError> {
        self.store_new_diagram(new_diagram, Some(keyed_request))
            .await
    }

    async fn find(&self, diagram_id: &str) -> Result<Option<StoredDiagram>, AppError> {
        self.read_diagram(document_sql::SELECT_DIAGRAM, diagram_id)
            .await
    }

    async fn save(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        base_revision: i64,
        change: &DiagramChange,
    ) -> Result<SaveOutcome, AppError> {
        let list_fields = &change.list_fields;
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        let removed_objects =
            read_removed_objects(&mut transaction, diagram_id, &change.objects).await?;
        // One conditional statement: of two saves from the same base revision only the first
        // finds it (decision D5).
        let saved = sqlx::query_as::<_, (i64, String, Option<String>)>(
            "UPDATE diagrams SET name = $1, description = $2, dialect = $3, table_count = $4, \
             is_locked = $5, revision = revision + 1, updated_at = $6 \
             WHERE id = $7 AND revision = $8 AND (NOT is_locked OR $9) \
             RETURNING revision, visibility, share_id",
        )
        .bind(&list_fields.name)
        .bind(&list_fields.description)
        .bind(&list_fields.dialect)
        .bind(list_fields.table_count)
        .bind(list_fields.is_locked)
        .bind(stored_time(change.updated_at)?)
        .bind(diagram_id)
        .bind(base_revision)
        .bind(change.is_same_but_for_lock)
        .fetch_optional(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        let Some((revision, visibility, share_id)) = saved else {
            // No row changed: another save moved the revision on, or the diagram is locked.
            let stored_revision =
                sqlx::query_scalar::<_, i64>("SELECT revision FROM diagrams WHERE id = $1")
                    .bind(diagram_id)
                    .fetch_one(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
            if stored_revision == base_revision {
                return Ok(SaveOutcome::Locked);
            }
            return Ok(SaveOutcome::RevisionConflict { stored_revision });
        };
        sqlx::query(document_sql::REPLACE_DOCUMENT)
            .bind(&change.document)
            .bind(revision)
            .bind(diagram_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        keep_last_places(&mut transaction, diagram_id, &removed_objects).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(SaveOutcome::Saved {
            revision,
            updated_at: change.updated_at,
            access: diagram_access(&visibility, share_id)?,
        })
    }

    async fn delete(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let mut transaction = self
            .begin_administering_write(level_check, diagram_id)
            .await?;
        insert_diagram_event(
            &mut transaction,
            audit_source,
            AuditKind::DiagramDeleted,
            diagram_id,
            AuditDetails::none(),
        )
        .await?;
        sqlx::query("DELETE FROM diagrams WHERE id = $1")
            .bind(diagram_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn move_to_place(
        &self,
        move_check: MoveCheck<'_>,
        diagram_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        self.move_diagram(move_check, diagram_id, audit_source)
            .await
    }

    async fn read_move_outlook(
        &self,
        move_check: MoveCheck<'_>,
        diagram_id: &str,
    ) -> Result<MoveOutlook, AppError> {
        self.read_outlook_of_move(move_check, diagram_id).await
    }

    async fn list(
        &self,
        user_id: &str,
        place: DiagramPlace<'_>,
    ) -> Result<Vec<DiagramListEntry>, AppError> {
        let (statement, team_id) = list_statement(place);
        let mut query = sqlx::query_as::<_, DiagramListRow>(statement).bind(user_id);
        if let Some(team_id) = team_id {
            query = query.bind(team_id);
        }
        let rows = query
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?;
        diagram_list_entries(rows)
    }

    async fn list_page(
        &self,
        user_id: &str,
        team_id: Option<&str>,
        after: Option<&DiagramPosition>,
        most: i64,
    ) -> Result<Vec<DiagramListEntry>, AppError> {
        let (after_time, after_id) = page_start(after)?;
        let mut query = sqlx::query_as::<_, DiagramListRow>(POSTGRES_PAGE.of_place(team_id))
            .bind(user_id)
            .bind(after_time)
            .bind(after_id)
            .bind(most);
        if let Some(team_id) = team_id {
            query = query.bind(team_id);
        }
        let rows = query
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?;
        rows.into_iter().map(diagram_list_entry).collect()
    }

    async fn find_in_place(
        &self,
        user_id: &str,
        team_id: Option<&str>,
        diagram_id: &str,
    ) -> Result<Option<DiagramListEntry>, AppError> {
        let mut query = sqlx::query_as::<_, DiagramListRow>(one_in_place_statement(team_id))
            .bind(user_id)
            .bind(diagram_id);
        if let Some(team_id) = team_id {
            query = query.bind(team_id);
        }
        let row = query
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)?;
        row.map(diagram_list_entry).transpose()
    }

    async fn set_favorite(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        is_favorite: bool,
        now: OffsetDateTime,
    ) -> Result<(), AppError> {
        // The primary key keeps a second mark from adding a row.
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        if is_favorite {
            sqlx::query(
                "INSERT INTO diagram_favorites (diagram_id, user_id, created_at) \
                 VALUES ($1, $2, $3) ON CONFLICT (diagram_id, user_id) DO NOTHING",
            )
            .bind(diagram_id)
            .bind(level_check.user_id)
            .bind(stored_time(now)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        } else {
            sqlx::query("DELETE FROM diagram_favorites WHERE diagram_id = $1 AND user_id = $2")
                .bind(diagram_id)
                .bind(level_check.user_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn save_thumbnail(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        revision: i64,
        image: Vec<u8>,
        updated_at: OffsetDateTime,
    ) -> Result<ThumbnailOutcome, AppError> {
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        // One statement: a stored thumbnail is replaced only by one of its own revision or a newer
        // one, so a slow upload never replaces a newer thumbnail (SV-06.13).
        let stored = sqlx::query(
            "INSERT INTO diagram_thumbnails (diagram_id, revision, image, updated_at) \
             VALUES ($1, $2, $3, $4) \
             ON CONFLICT (diagram_id) DO UPDATE SET revision = excluded.revision, \
             image = excluded.image, updated_at = excluded.updated_at \
             WHERE diagram_thumbnails.revision <= excluded.revision",
        )
        .bind(diagram_id)
        .bind(revision)
        .bind(image)
        .bind(stored_time(updated_at)?)
        .execute(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        if stored.rows_affected() == 0 {
            // No row changed: a newer thumbnail is stored.
            let stored_revision = sqlx::query_scalar::<_, i64>(
                "SELECT revision FROM diagram_thumbnails WHERE diagram_id = $1",
            )
            .bind(diagram_id)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
            return Ok(ThumbnailOutcome::Outdated { stored_revision });
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(ThumbnailOutcome::Saved)
    }

    async fn find_thumbnail(&self, diagram_id: &str) -> Result<Option<Vec<u8>>, AppError> {
        sqlx::query_scalar::<_, Vec<u8>>(
            "SELECT image FROM diagram_thumbnails WHERE diagram_id = $1",
        )
        .bind(diagram_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)
    }
}

#[async_trait]
impl SharingRepository for PostgresDatabase {
    async fn make_public(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        new_share_id: &ShareId,
        audit_source: AuditSource<'_>,
    ) -> Result<ShareId, AppError> {
        let mut transaction = self
            .begin_administering_write(level_check, diagram_id)
            .await?;
        // One statement: of two requests at once, the second finds and keeps the first one's share
        // id (SH-01.1).
        let share_id = sqlx::query_scalar::<_, String>(
            "UPDATE diagrams SET visibility = 'public', share_id = COALESCE(share_id, $1) \
             WHERE id = $2 RETURNING share_id",
        )
        .bind(new_share_id.as_str())
        .bind(diagram_id)
        .fetch_one(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        // One that was public keeps the share id it had.
        if share_id == new_share_id.as_str() {
            insert_diagram_event(
                &mut transaction,
                audit_source,
                AuditKind::DiagramVisibilityChanged,
                diagram_id,
                AuditDetails::visibility(Visibility::Private, Visibility::Public),
            )
            .await?;
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(ShareId::from_stored(share_id))
    }

    async fn make_private(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        // The share image goes with the share id, in one transaction (SH-04.3). An upload that is
        // storing an image finished before this one started, so its image goes too.
        let mut transaction = self
            .begin_administering_write(level_check, diagram_id)
            .await?;
        let made_private = sqlx::query(
            "UPDATE diagrams SET visibility = 'private', share_id = NULL \
             WHERE id = $1 AND visibility = 'public'",
        )
        .bind(diagram_id)
        .execute(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        if made_private.rows_affected() > 0 {
            insert_diagram_event(
                &mut transaction,
                audit_source,
                AuditKind::DiagramVisibilityChanged,
                diagram_id,
                AuditDetails::visibility(Visibility::Public, Visibility::Private),
            )
            .await?;
        }
        sqlx::query("DELETE FROM diagram_share_images WHERE diagram_id = $1")
            .bind(diagram_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn replace_share_id(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        new_share_id: &ShareId,
        audit_source: AuditSource<'_>,
    ) -> Result<NewShareIdOutcome, AppError> {
        // The share image goes with the old share id, as when the diagram is made private.
        let mut transaction = self
            .begin_administering_write(level_check, diagram_id)
            .await?;
        let replaced = sqlx::query(
            "UPDATE diagrams SET share_id = $1 WHERE id = $2 AND visibility = 'public'",
        )
        .bind(new_share_id.as_str())
        .bind(diagram_id)
        .execute(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        if replaced.rows_affected() == 0 {
            return Ok(NewShareIdOutcome::Private);
        }
        sqlx::query("DELETE FROM diagram_share_images WHERE diagram_id = $1")
            .bind(diagram_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        insert_diagram_event(
            &mut transaction,
            audit_source,
            AuditKind::DiagramShareLinkReplaced,
            diagram_id,
            AuditDetails::none(),
        )
        .await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(NewShareIdOutcome::Replaced)
    }

    async fn find_shared(&self, share_id: &ShareId) -> Result<Option<SharedDiagram>, AppError> {
        let diagram = self
            .read_diagram(document_sql::SELECT_SHARED_DIAGRAM, share_id.as_str())
            .await?;
        Ok(diagram.map(|diagram| SharedDiagram {
            revision: diagram.revision,
            document: diagram.document,
            updated_at: diagram.updated_at,
        }))
    }

    async fn save_share_image(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        revision: i64,
        share_image: ShareImage,
    ) -> Result<ShareImageOutcome, AppError> {
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        // One statement: the visibility check, and a stored image replaced only by one of its own
        // revision or a newer one (SH-04.2).
        let stored = sqlx::query(
            "INSERT INTO diagram_share_images (diagram_id, revision, image, content_hash) \
             SELECT id, $1, $2, $3 FROM diagrams WHERE id = $4 AND visibility = 'public' \
             ON CONFLICT (diagram_id) DO UPDATE SET revision = excluded.revision, \
             image = excluded.image, content_hash = excluded.content_hash \
             WHERE diagram_share_images.revision <= excluded.revision",
        )
        .bind(revision)
        .bind(share_image.image)
        .bind(share_image.content_hash)
        .bind(diagram_id)
        .execute(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        if stored.rows_affected() == 0 {
            // No row changed: the diagram is private, or a newer image is stored.
            let stored_revision = sqlx::query_scalar::<_, i64>(
                "SELECT revision FROM diagram_share_images WHERE diagram_id = $1",
            )
            .bind(diagram_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
            return Ok(match stored_revision {
                Some(stored_revision) => ShareImageOutcome::Outdated { stored_revision },
                None => ShareImageOutcome::Private,
            });
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(ShareImageOutcome::Saved)
    }

    async fn find_share_image(&self, share_id: &ShareId) -> Result<Option<ShareImage>, AppError> {
        let row = sqlx::query_as::<_, (Vec<u8>, String)>(
            "SELECT diagram_share_images.image, diagram_share_images.content_hash \
             FROM diagram_share_images \
             JOIN diagrams ON diagrams.id = diagram_share_images.diagram_id \
             WHERE diagrams.share_id = $1 AND diagrams.visibility = 'public'",
        )
        .bind(share_id.as_str())
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(row.map(|(image, content_hash)| ShareImage {
            image,
            content_hash,
        }))
    }

    async fn list_shared_versions(
        &self,
        share_id: &ShareId,
    ) -> Result<Option<Vec<SharedVersionListEntry>>, AppError> {
        // One statement: no row when the share id opens nothing, and one row of `NULL`s for a
        // public diagram without versions.
        let rows = sqlx::query_as::<_, SharedVersionListRow>(
            "SELECT diagram_versions.id, diagram_versions.name, diagram_versions.created_at \
             FROM diagrams \
             LEFT JOIN diagram_versions ON diagram_versions.diagram_id = diagrams.id \
             WHERE diagrams.share_id = $1 AND diagrams.visibility = 'public'",
        )
        .bind(share_id.as_str())
        .fetch_all(&self.pool)
        .await
        .map_err(AppError::internal)?;
        if rows.is_empty() {
            return Ok(None);
        }
        shared_version_list_entries(rows).map(Some)
    }

    async fn find_shared_version(
        &self,
        share_id: &ShareId,
        version_id: &str,
    ) -> Result<Option<SharedVersion>, AppError> {
        let row = sqlx::query_as::<_, SharedVersionRow>(
            "SELECT diagram_versions.id, diagram_versions.name, diagram_versions.created_at, \
             diagram_versions.document \
             FROM diagram_versions \
             JOIN diagrams ON diagrams.id = diagram_versions.diagram_id \
             WHERE diagram_versions.id = $1 AND diagrams.share_id = $2 \
             AND diagrams.visibility = 'public'",
        )
        .bind(version_id)
        .bind(share_id.as_str())
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        row.map(shared_version).transpose()
    }
}

#[async_trait]
impl VersionRepository for PostgresDatabase {
    async fn tag(
        &self,
        level_check: LevelCheck<'_>,
        new_version: NewVersion,
    ) -> Result<TagOutcome, AppError> {
        let Some(revision) = new_version.revision else {
            return self.tag_newest_document(level_check, &new_version).await;
        };
        let tagged = self
            .tag_document(level_check, &new_version, revision, None)
            .await?;
        if let Some(outcome) = tagged {
            return Ok(outcome);
        }
        // Batches are run between two transactions, so that no other write waits for them.
        let diagram = self
            .read_diagram(document_sql::SELECT_DIAGRAM, &new_version.diagram_id)
            .await?
            .ok_or_else(diagram_not_found)?;
        if diagram.revision != revision {
            return Ok(TagOutcome::RevisionConflict {
                stored_revision: diagram.revision,
            });
        }
        self.tag_document(level_check, &new_version, revision, Some(&diagram.document))
            .await?
            .ok_or_else(missing_batches)
    }

    async fn list(&self, diagram_id: &str) -> Result<Vec<VersionListEntry>, AppError> {
        let rows = sqlx::query_as::<_, VersionListRow>(
            "SELECT diagram_versions.id, diagram_versions.name, diagram_versions.note, \
             diagram_versions.revision, diagram_versions.created_at, users.name \
             FROM diagram_versions \
             LEFT JOIN users ON users.id = diagram_versions.author_user_id \
             WHERE diagram_versions.diagram_id = $1",
        )
        .bind(diagram_id)
        .fetch_all(&self.pool)
        .await
        .map_err(AppError::internal)?;
        version_list_entries(rows)
    }

    async fn find(
        &self,
        diagram_id: &str,
        version_id: &str,
    ) -> Result<Option<StoredVersion>, AppError> {
        let row = sqlx::query_as::<_, StoredVersionRow>(
            "SELECT diagram_versions.id, diagram_versions.name, diagram_versions.note, \
             diagram_versions.revision, diagram_versions.created_at, users.name, \
             diagram_versions.document \
             FROM diagram_versions \
             LEFT JOIN users ON users.id = diagram_versions.author_user_id \
             WHERE diagram_versions.id = $1 AND diagram_versions.diagram_id = $2",
        )
        .bind(version_id)
        .bind(diagram_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        row.map(stored_version).transpose()
    }

    async fn find_author(
        &self,
        diagram_id: &str,
        version_id: &str,
    ) -> Result<Option<VersionAuthor>, AppError> {
        let author_user_id = sqlx::query_scalar::<_, Option<String>>(
            "SELECT author_user_id FROM diagram_versions WHERE id = $1 AND diagram_id = $2",
        )
        .bind(version_id)
        .bind(diagram_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(author_user_id.map(|user_id| VersionAuthor { user_id }))
    }

    async fn delete(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        version_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        let mut transaction = self
            .begin_administering_write(level_check, diagram_id)
            .await?;
        let deleted_version_author = sqlx::query_scalar::<_, Option<String>>(
            "DELETE FROM diagram_versions WHERE id = $1 AND diagram_id = $2 \
             RETURNING author_user_id",
        )
        .bind(version_id)
        .bind(diagram_id)
        .fetch_optional(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        let Some(author_user_id) = deleted_version_author else {
            return Ok(false);
        };
        // One's own version is row A3, which the log is not about.
        if author_user_id.as_deref() != Some(level_check.user_id) {
            insert_diagram_event(
                &mut transaction,
                audit_source,
                AuditKind::DiagramVersionDeleted,
                diagram_id,
                AuditDetails::version(version_id, author_user_id.as_deref()),
            )
            .await?;
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
    }
}

#[async_trait]
impl InstanceSettingsRepository for PostgresDatabase {
    async fn read_all(&self) -> Result<Vec<(String, String)>, AppError> {
        sqlx::query_as::<_, (String, String)>(
            "SELECT key, value FROM instance_settings ORDER BY key",
        )
        .fetch_all(&self.pool)
        .await
        .map_err(AppError::internal)
    }

    async fn save(
        &self,
        values: Vec<(String, String)>,
        read_changes: &SettingChangesReader<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let updated_at = stored_time(audit_source.at)?;
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        // Of two saves at once the second reads what the first one stored.
        sqlx::query("LOCK TABLE instance_settings IN SHARE ROW EXCLUSIVE MODE")
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let stored_rows = sqlx::query_as::<_, (String, String)>(
            "SELECT key, value FROM instance_settings ORDER BY key",
        )
        .fetch_all(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        for change in read_changes(&stored_rows) {
            let event =
                AuditEvent::of_instance(AuditKind::SettingChanged, &change.key, change.details);
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        for (key, value) in &values {
            sqlx::query(
                "INSERT INTO instance_settings (key, value, updated_at) VALUES ($1, $2, $3) \
                 ON CONFLICT (key) DO UPDATE SET value = excluded.value, \
                 updated_at = excluded.updated_at",
            )
            .bind(key)
            .bind(value)
            .bind(&updated_at)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        }
        transaction.commit().await.map_err(AppError::internal)
    }
}

#[async_trait]
impl SnapshotRepository for PostgresDatabase {
    async fn create(&self, new_snapshot: NewSnapshot) -> Result<(), AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        sqlx::query("INSERT INTO snapshots (id, created_at, expires_at) VALUES ($1, $2, $3)")
            .bind(new_snapshot.id.as_str())
            .bind(stored_time(new_snapshot.created_at)?)
            .bind(stored_time(new_snapshot.expires_at)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        sqlx::query("INSERT INTO snapshot_documents (snapshot_id, document) VALUES ($1, $2)")
            .bind(new_snapshot.id.as_str())
            .bind(new_snapshot.document)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn open(
        &self,
        snapshot_id: &SnapshotId,
        enforced_at: Option<OffsetDateTime>,
        new_expires_at: OffsetDateTime,
    ) -> Result<OpenSnapshotOutcome, AppError> {
        let row = sqlx::query_as::<_, (String, String, Option<String>)>(
            "SELECT snapshots.created_at, snapshots.expires_at, snapshot_documents.document \
             FROM snapshots \
             LEFT JOIN snapshot_documents ON snapshot_documents.snapshot_id = snapshots.id \
             WHERE snapshots.id = $1",
        )
        .bind(snapshot_id.as_str())
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        let Some((created_at, expires_at, document)) = row else {
            return Ok(OpenSnapshotOutcome::NotFound);
        };
        let expires_at = read_time(&expires_at)?;
        let is_past_its_date = enforced_at.is_some_and(|enforced_at| expires_at <= enforced_at);
        let Some(document) = document.filter(|_| !is_past_its_date) else {
            return Ok(OpenSnapshotOutcome::Expired);
        };
        sqlx::query("UPDATE snapshots SET expires_at = $1 WHERE id = $2")
            .bind(stored_time(new_expires_at)?)
            .bind(snapshot_id.as_str())
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(OpenSnapshotOutcome::Opened(StoredSnapshot {
            document,
            created_at: read_time(&created_at)?,
        }))
    }

    async fn delete_expired_documents(&self, now: OffsetDateTime) -> Result<(), AppError> {
        // Expiry dates are whole seconds, so with `now` in whole seconds too they compare as text.
        let now = now.replace_nanosecond(0).map_err(AppError::internal)?;
        sqlx::query(
            "DELETE FROM snapshot_documents \
             WHERE snapshot_id IN (SELECT id FROM snapshots WHERE expires_at <= $1)",
        )
        .bind(stored_time(now)?)
        .execute(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(())
    }
}
