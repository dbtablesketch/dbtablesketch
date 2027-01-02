//! The `dbtablesketch` binary (SV-01): loads the settings (exit 2 on a bad one, SV-01.6), opens the
//! app database (exit 1 when it cannot), listens on `host:port`, writes the startup line
//! (SV-01.10), warns while anyone can set the server up (SV-03.6) and serves the app and the API until SIGTERM or Ctrl+C, then finishes the requests
//! in flight and exits 0 (SV-01.9). `dbtablesketch reset-password` resets a user's password
//! instead (SV-04.15): it opens the same database, never listens, and exits 1 when the reset fails.
//! `dbtablesketch healthcheck` asks the running server's health endpoint instead (SV-02.5): it
//! never opens the database, prints nothing on success and exits 1 on any failure, a bad setting
//! included, since Docker keeps exit code 2 for itself.

use std::collections::HashMap;
use std::io::{BufRead, IsTerminal};
use std::net::SocketAddr;
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::FromRef;
use dbtablesketch_server::assets::INDEX_FILE;
use dbtablesketch_server::config::{
    ResetPasswordArguments, SETTINGS_ERROR_EXIT_CODE, ServerCommand, Settings, SettingsError,
    load_startup,
};
use dbtablesketch_server::features::accounts::reset_password::PasswordResetService;
use dbtablesketch_server::features::api::idempotency::IdempotencyService;
use dbtablesketch_server::features::api_tokens::daily_clean_up::start_daily_token_clean_ups;
use dbtablesketch_server::features::assistant::daily_clean_up::start_daily_usage_clean_ups;
use dbtablesketch_server::features::assistant::service::AssistantSettingsService;
use dbtablesketch_server::features::audit::daily_clean_up::start_daily_clean_ups;
use dbtablesketch_server::features::auth::setup_service::SetupToken;
use dbtablesketch_server::features::diagram_making::without_quoted_inputs;
use dbtablesketch_server::features::email::service::EmailSettingsService;
use dbtablesketch_server::features::invitations::service::InvitationService;
use dbtablesketch_server::features::live::service::LiveService;
use dbtablesketch_server::features::live::upkeep::start_live_upkeep;
use dbtablesketch_server::features::single_sign_on::settings_service::SingleSignOnSettingsService;
use dbtablesketch_server::features::update_check::build::{INSTALL_METHOD_VARIABLE, InstallMethod};
use dbtablesketch_server::features::update_check::daily_check::start_daily_checks;
use dbtablesketch_server::healthcheck::{HEALTHCHECK_TIMEOUT, check_health, healthcheck_address};
use dbtablesketch_server::infrastructure::db::{AppDatabase, DatabaseLocation, open_app_database};
use dbtablesketch_server::infrastructure::instance_key::{InstanceKey, InstanceKeyError};
use dbtablesketch_server::logging::log_subscriber;
use dbtablesketch_server::state::AppState;
use dbtablesketch_server::{SHUTDOWN_GRACE_PERIOD, ServeOutcome, build_router, serve};
use tokio::net::TcpListener;

/// The message of the startup line, which tests look for.
const STARTUP_MESSAGE: &str = "listening";

/// The subcommand that checks a running server's health (SV-02.5).
const HEALTHCHECK_SUBCOMMAND: &str = "healthcheck";

/// The startup warning while no user exists and no setup token is set (SV-03.6).
const NO_SETUP_TOKEN_WARNING: &str =
    "No setup token is set: anyone who can reach this server can set it up.";

/// How long writing the open diagrams may take when the server stops (SV-01.9 asks for an exit within
/// 10 seconds, of which the requests in flight take up to 8). What is not written is no loss.
const DOCUMENT_WRITE_PERIOD: Duration = Duration::from_secs(1);

/// How long a stopping server waits for what is stored behind an answer and is not yet: the events of
/// failed sign-ins and the last uses of API tokens.
const AFTER_ANSWER_PATIENCE: Duration = Duration::from_secs(1);

#[tokio::main]
async fn main() -> ExitCode {
    // Variables whose name or value is not Unicode cannot be settings, so they are left out.
    let environment: HashMap<String, String> = std::env::vars_os()
        .filter_map(|(name, value)| Some((name.into_string().ok()?, value.into_string().ok()?)))
        .collect();
    let arguments: Vec<_> = std::env::args_os().collect();
    // A health check exits 1 on any failure, since Docker keeps exit code 2 for itself. The
    // command is not known until the arguments parse, so a failed parse looks for its name.
    let is_healthcheck = arguments
        .iter()
        .skip(1)
        .any(|argument| argument == HEALTHCHECK_SUBCOMMAND);
    let startup = match load_startup(arguments, &environment) {
        Ok(startup) => startup,
        // clap prints its own errors, `--help` and `--version`, and exits (2 on a usage error).
        Err(SettingsError::Usage(error)) if is_healthcheck && error.use_stderr() => {
            let _ = error.print();
            return ExitCode::FAILURE;
        }
        Err(SettingsError::Usage(error)) => error.exit(),
        Err(error) => {
            eprintln!("dbtablesketch: {error}");
            if is_healthcheck {
                return ExitCode::FAILURE;
            }
            return ExitCode::from(SETTINGS_ERROR_EXIT_CODE);
        }
    };
    let settings = startup.settings;
    // The server logs to stdout; `reset-password` keeps stdout for its result and `healthcheck`
    // keeps it empty.
    let subscriber = match startup.command {
        ServerCommand::Serve => {
            log_subscriber(settings.log_format, settings.log_level, std::io::stdout)
        }
        ServerCommand::ResetPassword(_) | ServerCommand::Healthcheck => {
            log_subscriber(settings.log_format, settings.log_level, std::io::stderr)
        }
    };
    if let Err(error) = tracing::subscriber::set_global_default(subscriber) {
        eprintln!("dbtablesketch: the logs cannot be set up: {error}");
        return ExitCode::FAILURE;
    }
    std::panic::set_hook(without_quoted_inputs(std::panic::take_hook()));
    let outcome = match &startup.command {
        ServerCommand::Serve => run(&settings, &environment).await,
        ServerCommand::ResetPassword(arguments) => reset_password(&settings, arguments).await,
        ServerCommand::Healthcheck => healthcheck(&settings).await,
    };
    match outcome {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("dbtablesketch: {message}");
            ExitCode::FAILURE
        }
    }
}

/// Opens the database, listens and serves until the shutdown signal, with the install method from
/// the environment (SV-08.6) and the daily update check running beside it (SV-08.4). An error is
/// the message the binary prints before it exits with code 1.
async fn run(settings: &Settings, environment: &HashMap<String, String>) -> Result<(), String> {
    let instance_key = instance_key(settings)?;
    let database = open_database(settings).await?;
    let setup_token = settings
        .setup_token
        .as_ref()
        .map(|setup_token| SetupToken::new(setup_token.value()));
    let state = AppState::with_embedded_app(database.clone())
        .with_instance_key(instance_key)
        .with_given_email_settings(settings.email.clone())
        .with_given_single_sign_on_settings(settings.single_sign_on.clone())
        .with_given_assistant_settings(settings.assistant.clone())
        .with_public_url(settings.public_url.clone())
        .with_source_url(settings.source_url.clone())
        .with_setup_token(setup_token)
        .with_trust_proxy(settings.trust_proxy)
        .with_max_diagram_bytes(settings.max_diagram_bytes)
        .with_install_method(InstallMethod::from_environment_value(
            environment.get(INSTALL_METHOD_VARIABLE).map(String::as_str),
        ));
    let requested_address = SocketAddr::new(settings.host, settings.port);
    let listener = TcpListener::bind(requested_address)
        .await
        .map_err(|error| format!("cannot listen on {requested_address}: {error}"))?;
    let address = listener
        .local_addr()
        .map_err(|error| format!("cannot read the listen address: {error}"))?;
    let data_dir = std::path::absolute(&settings.data_dir).unwrap_or(settings.data_dir.clone());
    let database_location = DatabaseLocation::from_settings(settings);
    tracing::info!(
        version = env!("CARGO_PKG_VERSION"),
        address = %address,
        data_dir = %data_dir.display(),
        database = database_location.kind(),
        database_address = %database_location.address(),
        "{STARTUP_MESSAGE}"
    );
    let is_open_to_anyone =
        state.setup_token.is_none() && matches!(state.setup.has_any_user().await, Ok(false));
    if is_open_to_anyone {
        tracing::warn!("{NO_SETUP_TOKEN_WARNING}");
    }
    if let Ok(Some(problem)) = EmailSettingsService::from_ref(&state).problem().await {
        tracing::warn!(
            problem = problem.code(),
            "email is turned on and cannot work with its settings, so no mail is sent"
        );
    }
    if let Ok(Some(problem)) = SingleSignOnSettingsService::from_ref(&state)
        .problem()
        .await
    {
        tracing::warn!(
            problem = problem.code(),
            "a sign-in provider is set and cannot work with its settings, so nobody can sign in there"
        );
    }
    if let Ok(Some(problem)) = AssistantSettingsService::from_ref(&state).problem().await {
        tracing::warn!(
            problem = problem.code(),
            "the assistant is turned on and cannot work with its settings, so it counts as off"
        );
    }
    if state.assets.file(INDEX_FILE).is_none() {
        tracing::warn!("this server was built without the app: page paths answer 503");
    }
    // The mails that waited when the last server stopped are gone (TM-09.4).
    if let Err(error) = InvitationService::from_ref(&state)
        .give_up_waiting_emails()
        .await
    {
        tracing::warn!(%error, "invitations whose mail was lost may still show it as waiting");
    }
    // Nobody finishes what the last server was making when it stopped (AP-06.6).
    if let Err(error) = IdempotencyService::from_ref(&state)
        .free_left_running()
        .await
    {
        tracing::warn!(%error, "requests that the last server left unfinished may still count as running");
    }
    let daily_checks = start_daily_checks(&state);
    let live_upkeep = start_live_upkeep(&state);
    let live_service = LiveService::from_ref(&state);
    let daily_clean_ups = start_daily_clean_ups(&state);
    let daily_token_clean_ups = start_daily_token_clean_ups(&state);
    let daily_usage_clean_ups = start_daily_usage_clean_ups(&state);
    let password_reset_requests = Arc::clone(&state.password_reset_requests);
    let failed_sign_in_events = Arc::clone(&state.failed_sign_in_events);
    let api_token_uses = Arc::clone(&state.api_token_uses);
    let mail_queue = Arc::clone(&state.mail_queue);
    let stopping_service = live_service.clone();
    let open_answers = Arc::clone(&state.open_answers);
    let shutdown = async move {
        shutdown_signal().await;
        stopping_service.stop_connections();
        // Requests in flight, which could go on for minutes (AI-11.7).
        open_answers.stop();
    };
    let serving = async {
        let served = serve(listener, build_router(state), shutdown).await;
        // Also when it ended without a signal, or the connections would be waited for forever.
        live_service.stop_connections();
        served
    };
    // Live connections are no requests in flight: they get the same time beside those.
    let (served, ()) = tokio::join!(
        serving,
        live_service.connections_ended(SHUTDOWN_GRACE_PERIOD)
    );
    // The daily tasks stop with the server, before the database closes (SV-01.9, SV-08.4).
    daily_checks.abort();
    daily_clean_ups.abort();
    daily_token_clean_ups.abort();
    daily_usage_clean_ups.abort();
    // Before the mail queue, which they put mails into, and before the database closes.
    password_reset_requests.stop().await;
    // Mails wait only in memory, so those left are lost: nothing waits for a mail server here.
    let lost_mail_count = mail_queue.stop();
    if lost_mail_count > 0 {
        tracing::warn!(lost_mail_count, "stopped with mails that were not sent");
    }
    live_upkeep.abort();
    // Beside each other, or a stop could take longer than SV-01.9 allows. An event and a last use are
    // one short write each, so those left are stored rather than lost.
    let (written, (), ()) = tokio::join!(
        tokio::time::timeout(DOCUMENT_WRITE_PERIOD, live_service.write_documents()),
        failed_sign_in_events.stop(AFTER_ANSWER_PATIENCE),
        api_token_uses.stop(AFTER_ANSWER_PATIENCE)
    );
    if written.is_err() {
        tracing::warn!("stopped before every open diagram was written, which loses no change");
    }
    let outcome = served.map_err(|error| format!("the server stopped: {error}"))?;
    match outcome {
        ServeOutcome::Finished => tracing::info!("every request answered"),
        ServeOutcome::GracePeriodOver => tracing::warn!(
            grace_period_seconds = SHUTDOWN_GRACE_PERIOD.as_secs(),
            "requests still running after the grace period were dropped"
        ),
    }
    database.close().await;
    tracing::info!("stopped");
    Ok(())
}

/// The key that encrypts the instance's secrets (SV-11.3): the setting, else `secret.key` in the data
/// folder. A file that holds no key stops the start. One that cannot be made does not, since only a
/// password entered on a page needs it: the server then has a key until it stops.
fn instance_key(settings: &Settings) -> Result<InstanceKey, String> {
    if let Some(secret_key) = &settings.secret_key {
        return Ok(secret_key.clone());
    }
    match InstanceKey::load_or_create(&settings.data_dir) {
        Ok(instance_key) => Ok(instance_key),
        Err(error @ InstanceKeyError::Create { .. }) => {
            tracing::warn!(
                %error,
                "passwords entered on a page are lost when the server stops: set DBTABLESKETCH_SECRET_KEY"
            );
            Ok(InstanceKey::of_this_process())
        }
        Err(error) => Err(error.to_string()),
    }
}

/// Opens the app database the settings name (SV-07.2): the SQLite file, or PostgreSQL after
/// waiting for it to answer (SV-07.7). An error is the message the binary prints before it exits
/// with code 1; none holds a database password.
async fn open_database(settings: &Settings) -> Result<AppDatabase, String> {
    open_app_database(settings)
        .await
        .map_err(|error| error.to_string())
}

/// `healthcheck` (SV-02.5): asks the health endpoint at the settings' address. An error is the
/// one line the binary prints before it exits with code 1.
async fn healthcheck(settings: &Settings) -> Result<(), String> {
    let address = healthcheck_address(settings);
    check_health(address, HEALTHCHECK_TIMEOUT)
        .await
        .map_err(|problem| format!("the server at {address} {problem}"))
}

/// `reset-password` (SV-04.15): finds the user first, so an unknown email stops before any
/// prompt, then reads the new password, resets it and signs the user out everywhere. An error is
/// the message the binary prints before it exits with code 1.
async fn reset_password(
    settings: &Settings,
    arguments: &ResetPasswordArguments,
) -> Result<(), String> {
    let database = open_database(settings).await?;
    let state = AppState::with_embedded_app(database.clone());
    let password_reset = PasswordResetService::from_ref(&state);
    let outcome = async {
        let user = password_reset
            .user_with_email(&arguments.email)
            .await
            .map_err(|error| error.to_string())?;
        let new_password = read_new_password(arguments.is_password_from_stdin)?;
        password_reset
            .reset_password(&user, new_password)
            .await
            .map_err(|error| error.to_string())?;
        Ok::<_, String>(user)
    }
    .await;
    database.close().await;
    let user = outcome?;
    println!(
        "Reset the password of {} and signed out its sessions.",
        user.email
    );
    Ok(())
}

/// The new password: the first line of standard input with `--password-stdin` (see
/// [`password_of_line`]), otherwise asked twice on the terminal without echo.
fn read_new_password(is_password_from_stdin: bool) -> Result<String, String> {
    if is_password_from_stdin {
        let mut line = String::new();
        std::io::stdin()
            .lock()
            .read_line(&mut line)
            .map_err(|error| {
                format!("cannot read the new password from standard input: {error}")
            })?;
        return Ok(password_of_line(&line).to_owned());
    }
    if !std::io::stdin().is_terminal() {
        return Err(
            "standard input is not a terminal: pass --password-stdin to read the new password from it"
                .to_owned(),
        );
    }
    let new_password = rpassword::prompt_password("New password: ")
        .map_err(|error| format!("cannot read the new password: {error}"))?;
    let repeated_password = rpassword::prompt_password("Repeat the new password: ")
        .map_err(|error| format!("cannot read the new password: {error}"))?;
    if new_password != repeated_password {
        return Err("The passwords do not match.".to_owned());
    }
    Ok(new_password)
}

/// Completes on Ctrl+C (SIGINT) or, on Unix, SIGTERM, and logs which one arrived.
async fn shutdown_signal() {
    let ctrl_c = async {
        if let Err(error) = tokio::signal::ctrl_c().await {
            tracing::error!(%error, "cannot listen for Ctrl+C");
            std::future::pending::<()>().await;
        }
    };
    #[cfg(unix)]
    let terminate = async {
        use tokio::signal::unix::{SignalKind, signal};
        match signal(SignalKind::terminate()) {
            Ok(mut terminate_signal) => {
                terminate_signal.recv().await;
            }
            Err(error) => {
                tracing::error!(%error, "cannot listen for SIGTERM");
                std::future::pending::<()>().await;
            }
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();
    let signal_name = tokio::select! {
        () = ctrl_c => "Ctrl+C",
        () = terminate => "SIGTERM",
    };
    tracing::info!(
        signal = signal_name,
        "shutting down: no new connections, finishing the requests in flight"
    );
}

/// A line of standard input without its line ending and without the byte order mark that Windows
/// PowerShell puts before what it sends from a console in UTF-8. Nobody sees either, and with one of
/// them kept the password would not work at the sign-in. Nothing else is trimmed.
fn password_of_line(line: &str) -> &str {
    let line = line.strip_prefix('\u{feff}').unwrap_or(line);
    let Some(without_newline) = line.strip_suffix('\n') else {
        return line;
    };
    without_newline
        .strip_suffix('\r')
        .unwrap_or(without_newline)
}

#[cfg(test)]
mod tests {
    use super::password_of_line;

    // AC: SV-04.15
    #[test]
    fn sv_04_15_the_line_ending_of_either_system_is_no_part_of_the_password() {
        for line in ["new password", "new password\n", "new password\r\n"] {
            assert_eq!(password_of_line(line), "new password", "{line:?}");
        }
    }

    // AC: SV-04.15
    #[test]
    fn sv_04_15_the_byte_order_mark_of_windows_powershell_is_no_part_of_the_password() {
        for line in ["\u{feff}new password\r\n", "\u{feff}new password"] {
            assert_eq!(password_of_line(line), "new password", "{line:?}");
        }
    }

    // AC: SV-04.15
    #[test]
    fn sv_04_15_spaces_and_letters_of_any_language_stay_in_the_password() {
        assert_eq!(password_of_line(" pässwörd পাস \r\n"), " pässwörd পাস ");
        assert_eq!(password_of_line("\n"), "");
    }
}
