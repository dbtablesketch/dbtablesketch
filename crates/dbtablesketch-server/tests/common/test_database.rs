//! A real app database for one test: SQLite in a fresh data folder by default, or a PostgreSQL
//! database of its own when `DBTABLESKETCH_TEST_DATABASE_URL` is set, so one test list runs on
//! both databases (SV-07.5). Tests read and change rows through it with `?` placeholders, which it
//! numbers (`$1`, `$2`) for PostgreSQL.

use std::collections::BTreeMap;
use std::net::{IpAddr, Ipv4Addr};
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use dbtablesketch_server::config::{LogFormat, LogLevel, SecretSetting, Settings};
use dbtablesketch_server::features::assistant::settings::GivenAssistantSettings;
use dbtablesketch_server::features::email::settings::GivenEmailSettings;
use dbtablesketch_server::features::single_sign_on::settings::GivenSingleSignOnSettings;
use dbtablesketch_server::infrastructure::db::{
    AppDatabase, DatabaseLocation, POSTGRES_MIGRATOR, SQLITE_MIGRATOR, open_postgres_database,
    open_sqlite_database,
};
use dbtablesketch_server::state::AppState;
use sqlx::postgres::PgRow;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions, SqliteRow};
use sqlx::{AssertSqlSafe, Connection, PgConnection, PgPool, Row, SqlitePool};

use super::{fixture_assets, fresh_data_folder};

/// The variable that runs the database tests on PostgreSQL: a `postgres://` URL of a role that may
/// create databases. Each test creates a database of its own there and drops it when it is done.
pub const TEST_DATABASE_URL_VARIABLE: &str = "DBTABLESKETCH_TEST_DATABASE_URL";

/// The prefix of every database the tests create on PostgreSQL.
pub const TEST_DATABASE_NAME_PREFIX: &str = "dbtablesketch_test_";

/// The tests that open a real database without [`test_database`], so they run on SQLite in both
/// passes: each is about SQLite itself (its file, WAL mode, the data folder) or about the binary
/// on its default database (address, signals, startup warnings). As `file::test_name`.
pub const SQLITE_ONLY_TESTS: &[&str] = &[
    "binary::a_server_whose_port_is_taken_starts_on_another_one",
    "binary::sv_01_1_the_api_and_the_app_answer_on_the_address_from_the_flags",
    "binary::sv_01_1_the_api_and_the_app_answer_on_the_address_from_the_environment",
    "binary::sv_01_8_a_first_run_creates_the_default_data_folder_and_redirects_to_setup",
    "binary::sv_01_10_the_startup_line_names_the_version_the_address_and_the_data_folder",
    "binary::sv_07_8_the_startup_line_names_the_sqlite_database_and_its_file",
    "binary::sv_01_9_sigterm_finishes_the_request_in_flight_and_exits_0",
    "binary::sv_01_9_ctrl_c_finishes_the_request_in_flight_and_exits_0",
    "binary::sv_03_6_without_a_setup_token_the_binary_warns_at_startup_until_a_user_exists",
    "binary::sv_03_6_with_a_setup_token_the_binary_does_not_warn_or_log_the_token",
    "binary::sv_11_3_the_binary_makes_its_key_once_and_refuses_a_broken_one",
    "database_choice::sv_07_2_no_database_url_picks_dbtablesketch_sqlite3_in_the_data_folder",
    "database_choice::sv_07_2_a_sqlite_url_picks_the_sqlite_file_at_its_path",
    "first_run::a_missing_data_folder_gets_its_database_then_pages_redirect_to_setup",
    "first_run::the_database_opens_again_in_wal_mode_with_its_migrations",
    "migrations::sv_07_1_a_first_start_creates_the_sqlite_file_in_wal_mode_with_every_migration",
    "teams_migration::sv_07_3_a_sqlite_file_with_a_broken_reference_is_refused",
];

/// The variable that names a file each [`test_database`] appends one line to: the test's name and
/// the database kind it opened, so CI can check that every database test ran on PostgreSQL
/// (SV-07.5, `scripts/ci/server-tests-on-both-databases.ts`).
pub const TEST_DATABASE_RECORD_VARIABLE: &str = "DBTABLESKETCH_TEST_DATABASE_RECORD";

/// The tests of the database test files that open no database at all, so the record has no line
/// for them in either pass. As `file::test_name`.
pub const TESTS_WITHOUT_A_DATABASE: &[&str] = &[
    // Settings parsing only.
    "database_choice::sv_07_2_postgres_and_postgresql_urls_pick_postgresql",
    "database_choice::sv_07_7_the_connect_wait_comes_from_the_settings_file_too",
    "database_choice::sv_07_7_the_connect_wait_is_30_seconds_unless_set",
    "reset_password::sv_04_15_the_settings_come_before_or_after_the_subcommand",
    // The binary stops on its database URL before it opens a database.
    "database_choice::sv_07_2_an_invalid_database_url_is_named_without_its_password",
    "database_choice::sv_07_2_any_other_database_url_stops_the_binary_with_exit_code_2_naming_the_setting",
    // The binary never reaches its PostgreSQL host.
    "database_choice::sv_07_7_an_unreachable_postgresql_stops_the_binary_naming_the_host_never_the_password",
    // The router over fake ports.
    "first_run::a_failing_setup_check_answers_internal_instead_of_the_app",
    "first_run::setup_api_and_app_files_are_never_redirected",
    "sign_in_limit::serve_gives_every_request_its_connection_address",
    // The client address read from a request's headers alone.
    "sign_in_limit::an_ipv6_address_counts_by_its_first_64_bits_and_a_mapped_one_as_ipv4",
    "sign_in_limit::with_trust_proxy_the_last_of_several_forwarded_lines_counts",
    // The described tools of `/mcp` alone.
    "mcp_tool_list::mc_07_1_each_tool_says_what_it_takes_and_what_can_go_wrong",
    "proposals_of_accounts::pr_07_2_the_tools_of_mcp_only_send_and_read_proposals",
    // The migration files and migrators, read without a database.
    "migrations::sv_07_3_every_migration_runs_in_a_transaction",
    "migrations::sv_07_4_a_migration_only_one_folder_has_is_named",
    "migrations::sv_07_4_both_migration_folders_hold_the_same_files",
    "migrations::sv_07_4_both_migrators_have_the_same_versions_and_names",
    // The router over fake ports, and a router with one route that reads a body.
    "v1_errors::ap_09_2_before_setup_every_path_waits_for_it",
    "v1_errors::ap_09_3_a_wrong_body_is_refused_without_being_quoted",
    // The router's tables of routes alone.
    "proposal_rights::pr_07_1_reading_needs_view_ones_own_deletion_comment_and_a_decision_edit",
    "proposals_of_accounts::pr_07_2_the_table_of_v1_only_sends_and_reads_proposals",
    // The golden answers and the API's description, read as files.
    "v1_schema::ap_04_2_no_golden_answer_has_a_field_of_the_drawing",
    "v1_schema_markdown::ap_04_3_the_description_has_both_forms",
    // Requests made of diagrams that are files, and a provider inside the test.
    "assistant_requests::ai_06_1_the_request_for_each_kind_of_provider_is_the_golden_one",
    "assistant_requests::ai_06_1_the_instructions_end_with_the_contract_for_a_diagram_that_is_there",
    "assistant_requests::ai_06_3_a_schema_that_is_too_long_gives_the_names_and_the_selected_tables_in_full",
    "assistant_requests::ai_06_3_no_schema_is_cut_when_the_selection_is_too_long_too",
    "assistant_requests::ai_06_4_no_text_of_the_diagram_stands_outside_the_marks",
    "assistant_requests::ai_06_4_each_request_has_marks_of_its_own",
    "assistant_requests::ai_06_1_a_chat_is_sent_in_turns_and_whole_messages_up_to_its_bound",
    "assistant_requests::ai_06_1_the_last_message_is_the_persons_and_not_too_long",
    // Long answers of a provider inside the test, and the tools over diagrams that are files.
    "assistant_long_answers::ai_03_5_an_answer_cut_at_every_1000th_character_gives_its_whole_parts_only",
    "assistant_long_answers::ai_03_6_parts_that_came_back_count_for_the_bounds",
    "assistant_long_answers::ai_03_5_the_model_reads_the_tables_it_made_before",
    // The tools of a model over diagrams that are files.
    "assistant_tools::ai_06_5_there_are_four_tools_and_none_takes_an_address_or_a_diagram",
    "assistant_tools::ai_06_5_an_address_a_diagrams_id_or_another_tool_is_an_error_for_the_model",
    "assistant_tools::ai_06_3_read_tables_gives_tables_of_this_diagram_within_the_bound",
    "assistant_tools::ai_06_5_findings_and_layouts_have_the_tables_the_diagram_has",
    // The password hasher alone.
    "sessions::the_argon2id_dummy_hash_is_made_once_and_matches_no_password",
];

/// A unique name per database the tests open in one run.
static DATABASE_COUNT: AtomicUsize = AtomicUsize::new(0);

/// Which database the tests run on.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TestDatabaseKind {
    Sqlite,
    Postgres,
}

/// The pool the test reads and changes rows through: SQLite's writer or PostgreSQL's pool.
#[derive(Clone)]
enum TestConnections {
    Sqlite(SqlitePool),
    Postgres(PgPool),
}

impl TestConnections {
    fn kind(&self) -> TestDatabaseKind {
        match self {
            TestConnections::Sqlite(_) => TestDatabaseKind::Sqlite,
            TestConnections::Postgres(_) => TestDatabaseKind::Postgres,
        }
    }

    async fn close(&self) {
        match self {
            TestConnections::Sqlite(pool) => pool.close().await,
            TestConnections::Postgres(pool) => pool.close().await,
        }
    }

    /// Runs a statement with `?` placeholders bound to `values`; the number of rows it changed.
    async fn execute(&self, sql: &'static str, values: &[&str]) -> u64 {
        match self {
            TestConnections::Sqlite(pool) => {
                let mut query = sqlx::query(sql);
                for value in values {
                    query = query.bind(*value);
                }
                query
                    .execute(pool)
                    .await
                    .expect("the statement runs")
                    .rows_affected()
            }
            TestConnections::Postgres(pool) => {
                let numbered = numbered_placeholders(sql);
                let mut query = sqlx::query(AssertSqlSafe(numbered));
                for value in values {
                    query = query.bind(*value);
                }
                query
                    .execute(pool)
                    .await
                    .expect("the statement runs")
                    .rows_affected()
            }
        }
    }

    /// Every row a query of text columns answers, each row's columns in order.
    async fn text_rows(&self, sql: &'static str, values: &[&str]) -> Vec<Vec<String>> {
        match self {
            TestConnections::Sqlite(pool) => {
                let mut query = sqlx::query(sql);
                for value in values {
                    query = query.bind(*value);
                }
                let rows = query.fetch_all(pool).await.expect("the query runs");
                rows.iter().map(sqlite_row_texts).collect()
            }
            TestConnections::Postgres(pool) => {
                let numbered = numbered_placeholders(sql);
                let mut query = sqlx::query(AssertSqlSafe(numbered));
                for value in values {
                    query = query.bind(*value);
                }
                let rows = query.fetch_all(pool).await.expect("the query runs");
                rows.iter().map(postgres_row_texts).collect()
            }
        }
    }
}

/// A PostgreSQL database created for one test, dropped when the test is done.
struct CreatedPostgresDatabase {
    /// The URL from `DBTABLESKETCH_TEST_DATABASE_URL`, connected to again to drop the database.
    server_url: String,
    /// `dbtablesketch_test_<process>_<number>_<nanoseconds>`.
    database_name: String,
}

/// A real app database for one test, opened through the server's own openers with its
/// migrations, and the settings that open it again.
pub struct TestDatabase {
    /// A fresh data folder, and the test database's URL on PostgreSQL.
    pub settings: Settings,
    /// The open database's ports.
    pub database: AppDatabase,
    connections: TestConnections,
    created_postgres_database: Option<CreatedPostgresDatabase>,
}

/// Which database this run's database tests use: PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL`
/// is set, otherwise SQLite.
pub fn test_database_kind() -> TestDatabaseKind {
    match test_database_server_url() {
        Some(_) => TestDatabaseKind::Postgres,
        None => TestDatabaseKind::Sqlite,
    }
}

/// `DBTABLESKETCH_TEST_DATABASE_URL` when it is set and not empty.
fn test_database_server_url() -> Option<String> {
    let server_url = std::env::var(TEST_DATABASE_URL_VARIABLE).ok()?;
    if server_url.is_empty() {
        return None;
    }
    assert!(
        server_url.starts_with("postgres://") || server_url.starts_with("postgresql://"),
        "{TEST_DATABASE_URL_VARIABLE} must be a postgres:// or postgresql:// URL"
    );
    Some(server_url)
}

/// A fresh, migrated app database for the test named `test_name`: SQLite in a new data folder,
/// or a new PostgreSQL database when `DBTABLESKETCH_TEST_DATABASE_URL` is set.
pub async fn test_database(test_name: &str) -> TestDatabase {
    let (settings, created_postgres_database) = new_test_database(test_name).await;
    let (database, connections) = open_test_database(&settings).await;
    record_test_database(connections.kind());
    TestDatabase {
        settings,
        database,
        connections,
        created_postgres_database,
    }
}

/// A database for one test as an older version of the server left it, with only that version's
/// migrations: the test fills and reads it, then [`OldTestDatabase::upgrade`] starts this version.
pub struct OldTestDatabase {
    settings: Settings,
    connections: TestConnections,
    created_postgres_database: Option<CreatedPostgresDatabase>,
}

/// A fresh database with the migrations up to `last_migration` only, of the same kind as
/// [`test_database`]'s.
pub async fn old_test_database(test_name: &str, last_migration: i64) -> OldTestDatabase {
    let (settings, created_postgres_database) = new_test_database(test_name).await;
    let connections = match DatabaseLocation::from_settings(&settings) {
        DatabaseLocation::SqliteFile(path) => {
            std::fs::create_dir_all(&settings.data_dir).expect("the data folder is created");
            let options = SqliteConnectOptions::new()
                .filename(path)
                .create_if_missing(true)
                .foreign_keys(true);
            let pool = SqlitePoolOptions::new()
                .max_connections(1)
                .connect_with(options)
                .await
                .expect("the old SQLite database opens");
            SQLITE_MIGRATOR
                .run_to(last_migration, &pool)
                .await
                .expect("the old migrations run");
            TestConnections::Sqlite(pool)
        }
        DatabaseLocation::Postgres(postgres_url) => {
            let pool = PgPool::connect(postgres_url.value())
                .await
                .unwrap_or_else(|error| {
                    panic!("the old PostgreSQL database opens: {}", error_kind(&error))
                });
            POSTGRES_MIGRATOR
                .run_to(last_migration, &pool)
                .await
                .expect("the old migrations run");
            TestConnections::Postgres(pool)
        }
    };
    record_test_database(connections.kind());
    OldTestDatabase {
        settings,
        connections,
        created_postgres_database,
    }
}

impl OldTestDatabase {
    /// As [`TestDatabase::execute`].
    pub async fn execute(&self, sql: &'static str, values: &[&str]) -> u64 {
        self.connections.execute(sql, values).await
    }

    /// As [`TestDatabase::text_rows`].
    pub async fn text_rows(&self, sql: &'static str, values: &[&str]) -> Vec<Vec<String>> {
        self.connections.text_rows(sql, values).await
    }

    /// Closes the database and opens it with the server's own opener, which applies the later
    /// migrations, as the first start after an upgrade does.
    pub async fn upgrade(self) -> TestDatabase {
        self.connections.close().await;
        let (database, connections) = open_test_database(&self.settings).await;
        TestDatabase {
            settings: self.settings,
            database,
            connections,
            created_postgres_database: self.created_postgres_database,
        }
    }
}

/// The settings of a server on the SQLite file in `data_dir`.
pub fn sqlite_settings(data_dir: PathBuf) -> Settings {
    Settings {
        host: IpAddr::V4(Ipv4Addr::LOCALHOST),
        port: 8080,
        public_url: None,
        source_url: None,
        setup_token: None,
        trust_proxy: false,
        data_dir,
        database_url: None,
        database_connect_seconds: 30,
        max_diagram_bytes: 64 * 1024 * 1024,
        secret_key: None,
        email: GivenEmailSettings::default(),
        single_sign_on: GivenSingleSignOnSettings::default(),
        assistant: GivenAssistantSettings::default(),
        log_format: LogFormat::Text,
        log_level: LogLevel::Info,
    }
}

/// The settings of a new, empty database for one test, and the PostgreSQL database made for it.
async fn new_test_database(test_name: &str) -> (Settings, Option<CreatedPostgresDatabase>) {
    let database_number = DATABASE_COUNT.fetch_add(1, Ordering::SeqCst);
    let data_dir = fresh_data_folder(&format!("{test_name}-{database_number}"));
    let mut settings = sqlite_settings(data_dir);
    let created_postgres_database = match test_database_server_url() {
        Some(server_url) => {
            let created = create_postgres_database(server_url, database_number).await;
            settings.database_url = Some(SecretSetting::new(url_with_database_name(
                &created.server_url,
                &created.database_name,
            )));
            Some(created)
        }
        None => None,
    };
    (settings, created_postgres_database)
}

/// Appends this test's record line to the file `DBTABLESKETCH_TEST_DATABASE_RECORD` names; does
/// nothing when it is unset. Each line is one append, so parallel test processes do not mix lines.
fn record_test_database(kind: TestDatabaseKind) {
    let Some(record_path) = std::env::var_os(TEST_DATABASE_RECORD_VARIABLE) else {
        return;
    };
    if record_path.is_empty() {
        return;
    }
    let mut record_file = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&record_path)
        .expect("the test database record opens");
    std::io::Write::write_all(&mut record_file, test_database_record_line(kind).as_bytes())
        .expect("the test database record line is written");
}

/// `<test binary>::<test name>\t<sqlite|postgres>\n` for the running test. The test's name is its
/// thread's: libtest runs each test on a thread named after it, and `#[tokio::test]` runs the
/// test's body on that thread.
pub fn test_database_record_line(kind: TestDatabaseKind) -> String {
    let binary_name = std::env::current_exe()
        .ok()
        .and_then(|executable| {
            executable
                .file_stem()
                .map(|stem| stem.to_string_lossy().into_owned())
        })
        .map(|stem| test_binary_name(&stem).to_owned())
        .unwrap_or_default();
    let thread = std::thread::current();
    let test_name = thread.name().unwrap_or_default();
    let kind_name = match kind {
        TestDatabaseKind::Sqlite => "sqlite",
        TestDatabaseKind::Postgres => "postgres",
    };
    format!("{binary_name}::{test_name}\t{kind_name}\n")
}

/// A test binary's file stem without the `-<hash>` cargo adds: `sign_in_limit-0123456789abcdef`
/// becomes `sign_in_limit`.
pub fn test_binary_name(file_stem: &str) -> &str {
    match file_stem.rsplit_once('-') {
        Some((binary_name, hash))
            if hash.len() == 16 && hash.chars().all(|character| character.is_ascii_hexdigit()) =>
        {
            binary_name
        }
        _ => file_stem,
    }
}

/// Opens the database `settings` name with the server's opener for it (migrations included).
async fn open_test_database(settings: &Settings) -> (AppDatabase, TestConnections) {
    match DatabaseLocation::from_settings(settings) {
        DatabaseLocation::SqliteFile(_) => {
            let database = open_sqlite_database(settings)
                .await
                .expect("the SQLite test database opens");
            let connections = TestConnections::Sqlite(database.writer().clone());
            (database.into(), connections)
        }
        DatabaseLocation::Postgres(postgres_url) => {
            let database = open_postgres_database(&postgres_url, settings.database_connect_wait())
                .await
                .unwrap_or_else(|error| panic!("the PostgreSQL test database opens: {error}"));
            let connections = TestConnections::Postgres(database.pool().clone());
            (database.into(), connections)
        }
    }
}

/// Creates `dbtablesketch_test_<process>_<number>_<nanoseconds>` on the server of `server_url`.
async fn create_postgres_database(
    server_url: String,
    database_number: usize,
) -> CreatedPostgresDatabase {
    let nanoseconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|since_epoch| since_epoch.subsec_nanos())
        .unwrap_or(0);
    let database_name = format!(
        "{TEST_DATABASE_NAME_PREFIX}{}_{database_number}_{nanoseconds}",
        std::process::id()
    );
    let mut connection = PgConnection::connect(&server_url)
        .await
        .unwrap_or_else(|error| {
            panic!(
                "{TEST_DATABASE_URL_VARIABLE} answers: {}",
                error_kind(&error)
            )
        });
    // The name holds only the prefix, digits and underscores.
    sqlx::query(AssertSqlSafe(format!("CREATE DATABASE {database_name}")))
        .execute(&mut connection)
        .await
        .unwrap_or_else(|error| {
            panic!(
                "the test database {database_name} is created: {}",
                error_kind(&error)
            )
        });
    let _ = connection.close().await;
    CreatedPostgresDatabase {
        server_url,
        database_name,
    }
}

/// What went wrong, without the URL: the server's own message or the kind of failure.
fn error_kind(error: &sqlx::Error) -> String {
    match error {
        sqlx::Error::Database(database_error) => database_error.message().to_owned(),
        sqlx::Error::Io(io_error) => io_error.to_string(),
        _ => "the connection failed".to_owned(),
    }
}

/// `server_url` with its database replaced by `database_name`, its query kept:
/// `postgres://ada:secret@localhost:5432/postgres?sslmode=disable` becomes
/// `postgres://ada:secret@localhost:5432/<database_name>?sslmode=disable`.
pub fn url_with_database_name(server_url: &str, database_name: &str) -> String {
    let (scheme, after_scheme) = server_url
        .split_once("://")
        .expect("the test database URL has a scheme");
    let query_start = after_scheme.find(['?', '#']).unwrap_or(after_scheme.len());
    let host_start = after_scheme[..query_start]
        .rfind('@')
        .map_or(0, |at| at + 1);
    let path_start = after_scheme[host_start..query_start]
        .find('/')
        .map_or(query_start, |slash| host_start + slash);
    format!(
        "{scheme}://{}/{database_name}{}",
        &after_scheme[..path_start],
        &after_scheme[query_start..]
    )
}

/// The password in a database URL's user part, as written there, for tests that check it is shown
/// nowhere.
pub fn database_url_password(database_url: &str) -> Option<String> {
    let (_, after_scheme) = database_url.split_once("://")?;
    let query_start = after_scheme.find(['?', '#']).unwrap_or(after_scheme.len());
    let user_part_end = after_scheme[..query_start].rfind('@')?;
    let (_, password) = after_scheme[..user_part_end].split_once(':')?;
    Some(password.to_owned()).filter(|password| !password.is_empty())
}

/// `?` placeholders numbered for PostgreSQL: `$1`, `$2` and so on, in order.
pub fn numbered_placeholders(sql: &str) -> String {
    let mut numbered = String::with_capacity(sql.len() + 8);
    let mut placeholder_number = 0;
    for character in sql.chars() {
        if character == '?' {
            placeholder_number += 1;
            numbered.push_str(&format!("${placeholder_number}"));
        } else {
            numbered.push(character);
        }
    }
    numbered
}

/// A transaction a test holds open (`TestDatabase::execute_uncommitted`).
pub enum OpenTestTransaction {
    Sqlite(sqlx::Transaction<'static, sqlx::Sqlite>),
    Postgres(sqlx::Transaction<'static, sqlx::Postgres>),
}

impl OpenTestTransaction {
    /// Runs another statement in it, as [`TestDatabase::execute`] does.
    pub async fn execute(&mut self, sql: &'static str, values: &[&str]) {
        match self {
            OpenTestTransaction::Sqlite(transaction) => {
                let mut query = sqlx::query(sql);
                for value in values {
                    query = query.bind(*value);
                }
                query.execute(&mut **transaction).await.map(|_| ())
            }
            OpenTestTransaction::Postgres(transaction) => {
                let mut query = sqlx::query(AssertSqlSafe(numbered_placeholders(sql)));
                for value in values {
                    query = query.bind(*value);
                }
                query.execute(&mut **transaction).await.map(|_| ())
            }
        }
        .expect("the statement runs");
    }

    pub async fn commit(self) {
        match self {
            OpenTestTransaction::Sqlite(transaction) => transaction.commit().await,
            OpenTestTransaction::Postgres(transaction) => transaction.commit().await,
        }
        .expect("the transaction commits");
    }
}

impl TestDatabase {
    /// Which database this is.
    pub fn kind(&self) -> TestDatabaseKind {
        self.connections.kind()
    }

    /// The state over this database with the fixture build, the argon2id hasher and the system
    /// clock.
    pub fn state(&self) -> AppState {
        AppState::with_database(fixture_assets(), self.database.clone())
    }

    /// The database's address as the startup line shows it: the SQLite file's path, or the
    /// PostgreSQL URL with its password hidden.
    pub fn address(&self) -> String {
        DatabaseLocation::from_settings(&self.settings).address()
    }

    /// The password in the PostgreSQL URL, for tests that check it is shown nowhere; `None` on
    /// SQLite.
    pub fn database_password(&self) -> Option<String> {
        self.settings
            .database_url
            .as_ref()
            .and_then(|database_url| database_url_password(database_url.value()))
    }

    /// The variables that point the binary at this database: its data folder and, on PostgreSQL,
    /// its URL.
    pub fn binary_environment(&self) -> Vec<(&'static str, String)> {
        let mut environment = vec![(
            "DBTABLESKETCH_DATA_DIR",
            self.settings.data_dir.display().to_string(),
        )];
        if let Some(database_url) = &self.settings.database_url {
            environment.push((
                "DBTABLESKETCH_DATABASE_URL",
                database_url.value().to_owned(),
            ));
        }
        environment
    }

    /// Closes the database and opens it again from the same settings, as a restart does.
    pub async fn reopen(&mut self) {
        self.database.close().await;
        let (database, connections) = open_test_database(&self.settings).await;
        self.database = database;
        self.connections = connections;
    }

    /// Runs a statement with `?` placeholders bound to `values`; the number of rows it changed.
    pub async fn execute(&self, sql: &'static str, values: &[&str]) -> u64 {
        self.connections.execute(sql, values).await
    }

    /// Runs a statement as [`TestDatabase::execute`] does in a transaction that stays open, as the
    /// one of a request that is not done yet.
    pub async fn execute_uncommitted(
        &self,
        sql: &'static str,
        values: &[&str],
    ) -> OpenTestTransaction {
        match &self.connections {
            TestConnections::Sqlite(pool) => {
                let mut transaction = pool.begin().await.expect("a transaction starts");
                let mut query = sqlx::query(sql);
                for value in values {
                    query = query.bind(*value);
                }
                query
                    .execute(&mut *transaction)
                    .await
                    .expect("the statement runs");
                OpenTestTransaction::Sqlite(transaction)
            }
            TestConnections::Postgres(pool) => {
                let mut transaction = pool.begin().await.expect("a transaction starts");
                let numbered = numbered_placeholders(sql);
                let mut query = sqlx::query(AssertSqlSafe(numbered));
                for value in values {
                    query = query.bind(*value);
                }
                query
                    .execute(&mut *transaction)
                    .await
                    .expect("the statement runs");
                OpenTestTransaction::Postgres(transaction)
            }
        }
    }

    /// Holds a diagram's row in a transaction of its own, so every write on the diagram waits for it.
    /// On PostgreSQL the writes go on in the order they came to wait: the row is locked and not
    /// updated, since those that wait for an updated row race for its new version. On SQLite the one
    /// connection that writes is held, and given to who asked first.
    pub async fn hold_diagram(&self, diagram_id: &str) -> OpenTestTransaction {
        let holding_sql = match self.kind() {
            TestDatabaseKind::Sqlite => "SELECT id FROM diagrams WHERE id = ?",
            TestDatabaseKind::Postgres => "SELECT id FROM diagrams WHERE id = ? FOR UPDATE",
        };
        self.execute_uncommitted(holding_sql, &[diagram_id]).await
    }

    /// Waits until this many writes wait for what [`TestDatabase::hold_diagram`] holds. PostgreSQL
    /// tells who waits for a lock. Nothing tells who waits for SQLite's connection, so there each
    /// write gets a moment to come to it.
    pub async fn wait_for_waiting_writes(&self, write_count: u32) {
        if self.kind() == TestDatabaseKind::Sqlite {
            tokio::time::sleep(Duration::from_millis(200) * write_count).await;
            return;
        }
        let started_at = Instant::now();
        while self
            .count(
                "SELECT COUNT(*) FROM pg_stat_activity \
                 WHERE datname = current_database() AND wait_event_type = 'Lock'",
                &[],
            )
            .await
            < i64::from(write_count)
        {
            assert!(
                started_at.elapsed() < Duration::from_secs(20),
                "{write_count} writes wait for the held diagram"
            );
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    }

    /// Adds a trigger that refuses every `DELETE` on `users` (decision D2 of the delete-account plan),
    /// so deleting an account fails after everything else of it is deleted.
    pub async fn refuse_user_deletes(&self) {
        let statements: &[&'static str] = match self.kind() {
            TestDatabaseKind::Sqlite => {
                &["CREATE TRIGGER refuse_user_delete BEFORE DELETE ON users \
                 BEGIN SELECT RAISE(ABORT, 'refused by the test'); END"]
            }
            TestDatabaseKind::Postgres => &[
                "CREATE FUNCTION refuse_user_delete() RETURNS trigger LANGUAGE plpgsql AS \
                 $$ BEGIN RAISE EXCEPTION 'refused by the test'; END $$",
                "CREATE TRIGGER refuse_user_delete BEFORE DELETE ON users \
                 FOR EACH ROW EXECUTE FUNCTION refuse_user_delete()",
            ],
        };
        for statement in statements {
            self.execute(statement, &[]).await;
        }
    }

    /// Whether the database refuses a statement, by a constraint for example.
    pub async fn refuses(&self, sql: &'static str) -> bool {
        match &self.connections {
            TestConnections::Sqlite(pool) => sqlx::query(sql).execute(pool).await.is_err(),
            TestConnections::Postgres(pool) => sqlx::query(sql).execute(pool).await.is_err(),
        }
    }

    /// The number a `SELECT COUNT(*) ...` with `?` placeholders bound to `values` answers.
    pub async fn count(&self, sql: &'static str, values: &[&str]) -> i64 {
        match &self.connections {
            TestConnections::Sqlite(pool) => {
                let mut query = sqlx::query_scalar::<_, i64>(sql);
                for value in values {
                    query = query.bind(*value);
                }
                query.fetch_one(pool).await.expect("the count runs")
            }
            TestConnections::Postgres(pool) => {
                let numbered = numbered_placeholders(sql);
                let mut query = sqlx::query_scalar::<_, i64>(AssertSqlSafe(numbered));
                for value in values {
                    query = query.bind(*value);
                }
                query.fetch_one(pool).await.expect("the count runs")
            }
        }
    }

    /// Every row a query of text columns answers, each row's columns in order.
    pub async fn text_rows(&self, sql: &'static str, values: &[&str]) -> Vec<Vec<String>> {
        self.connections.text_rows(sql, values).await
    }

    /// Every row of every table, by the table's name, each row as one text with all its columns and
    /// the rows in the order of these texts, to tell whether a request changed anything.
    pub async fn contents(&self) -> BTreeMap<String, Vec<String>> {
        let table_names_sql = match self.kind() {
            TestDatabaseKind::Sqlite => {
                "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
            }
            TestDatabaseKind::Postgres => {
                "SELECT CAST(table_name AS TEXT) FROM information_schema.tables \
                 WHERE table_schema = 'public'"
            }
        };
        let mut contents = BTreeMap::new();
        for table_name_row in self.text_rows(table_names_sql, &[]).await {
            let table_name = table_name_row[0].clone();
            let mut rows = self.table_rows(&table_name).await;
            rows.sort();
            contents.insert(table_name, rows);
        }
        contents
    }

    /// Every row of one table as text. The name comes from the database itself.
    async fn table_rows(&self, table_name: &str) -> Vec<String> {
        match &self.connections {
            TestConnections::Sqlite(pool) => {
                let quoted_columns: Vec<String> = self
                    .text_rows("SELECT name FROM pragma_table_info(?)", &[table_name])
                    .await
                    .iter()
                    .map(|column_row| format!("quote(\"{}\")", column_row[0]))
                    .collect();
                let row_text = quoted_columns.join(" || ', ' || ");
                sqlx::query_scalar(AssertSqlSafe(format!(
                    "SELECT {row_text} FROM \"{table_name}\""
                )))
                .fetch_all(pool)
                .await
                .expect("the table is read")
            }
            TestConnections::Postgres(pool) => sqlx::query_scalar(AssertSqlSafe(format!(
                "SELECT CAST(stored_row AS TEXT) FROM \"{table_name}\" AS stored_row"
            )))
            .fetch_all(pool)
            .await
            .expect("the table is read"),
        }
    }

    /// The first column of the one row a query of text columns answers.
    pub async fn text(&self, sql: &'static str, values: &[&str]) -> String {
        let rows = self.text_rows(sql, values).await;
        assert_eq!(rows.len(), 1, "one row for {sql}");
        rows[0][0].clone()
    }
}

fn sqlite_row_texts(row: &SqliteRow) -> Vec<String> {
    (0..row.len())
        .map(|column| row.try_get::<String, _>(column).expect("a text column"))
        .collect()
}

fn postgres_row_texts(row: &PgRow) -> Vec<String> {
    (0..row.len())
        .map(|column| row.try_get::<String, _>(column).expect("a text column"))
        .collect()
}

impl Drop for CreatedPostgresDatabase {
    /// Drops the test's PostgreSQL database, ending its connections first (`WITH (FORCE)`,
    /// PostgreSQL 13 and later). Runs on a thread of its own, since a test's runtime cannot wait on
    /// another. A database left by a test that was killed is harmless in CI's throwaway container;
    /// on a laptop, `dbtablesketch_test_` names them.
    fn drop(&mut self) {
        let server_url = self.server_url.clone();
        let database_name = self.database_name.clone();
        let dropping = std::thread::spawn(move || {
            let runtime = tokio::runtime::Builder::new_current_thread()
                .enable_all()
                .build()
                .expect("a runtime to drop the test database");
            runtime.block_on(async {
                let Ok(mut connection) = PgConnection::connect(&server_url).await else {
                    return;
                };
                let _ = sqlx::query(AssertSqlSafe(format!(
                    "DROP DATABASE IF EXISTS {} WITH (FORCE)",
                    database_name
                )))
                .execute(&mut connection)
                .await;
                let _ = connection.close().await;
            });
        });
        let _ = dropping.join();
    }
}
