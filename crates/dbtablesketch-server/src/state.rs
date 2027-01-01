//! The state every handler reads with `State`.

use std::sync::{Arc, LazyLock};

use crate::assets::{AppAssets, EmbeddedApp};
use crate::features::access::access_changes::AccessChanges;
use crate::features::access::grants::repository::GrantRepository;
use crate::features::access::repository::AccessRepository;
use crate::features::accounts::repository::UserRepository;
use crate::features::after_answer::AfterAnswerTasks;
use crate::features::api::idempotency::IdempotencyKeyRepository;
use crate::features::api::request_limit::RequestLimiter;
use crate::features::api_tokens::repository::ApiTokenRepository;
use crate::features::api_tokens::service::API_TOKEN_USE_CAPACITY;
use crate::features::assistant::open_answers::OpenAnswers;
use crate::features::assistant::own_keys::repository::OwnKeyRepository;
use crate::features::assistant::provider::AssistantProvider;
use crate::features::assistant::repository::AssistantSettingsRepository;
use crate::features::assistant::settings::GivenAssistantSettings;
use crate::features::assistant::usage::AssistantUsageRepository;
use crate::features::audit::repository::AuditRepository;
use crate::features::auth::clock::{Clock, Timer};
use crate::features::auth::guards::RememberedSetupState;
use crate::features::auth::password::PasswordHasher;
use crate::features::auth::repository::{SessionRepository, SetupState};
use crate::features::auth::session_service::FAILED_SIGN_IN_EVENT_CAPACITY;
use crate::features::auth::setup_service::SetupToken;
use crate::features::auth::sign_in_limit::SignInLimiter;
use crate::features::avatars::change_limit::AvatarChangeLimit;
use crate::features::avatars::repository::AvatarRepository;
use crate::features::diagram_making::import_places::ImportPlaces;
use crate::features::diagrams::repository::DiagramRepository;
use crate::features::diagrams::routes::DEFAULT_MAX_DIAGRAM_BYTES;
use crate::features::discussions::repository::DiscussionRepository;
use crate::features::email::mail_queue::MailQueue;
use crate::features::email::mail_sender::MailSender;
use crate::features::email::settings::GivenEmailSettings;
use crate::features::email_confirmation::mail_limit::ConfirmationMailLimit;
use crate::features::email_confirmation::repository::EmailConfirmationRepository;
use crate::features::embeds::repository::EmbedTokenRepository;
use crate::features::folders::repository::FolderRepository;
use crate::features::health::HealthCheck;
use crate::features::instance::repository::InstanceSettingsRepository;
use crate::features::invitations::mail_limits::InvitationMailLimits;
use crate::features::invitations::repository::InvitationRepository;
use crate::features::live::open_diagrams::OpenDiagrams;
use crate::features::live::repository::BatchRepository;
use crate::features::notifications::repository::NotificationRepository;
use crate::features::password_reset::repository::PasswordResetRepository;
use crate::features::password_reset::requests::PasswordResetRequests;
use crate::features::proposals::repository::ProposalRepository;
use crate::features::sharing::repository::SharingRepository;
use crate::features::single_sign_on::provider::OpenIdProvider;
use crate::features::single_sign_on::repository::SingleSignOnRepository;
use crate::features::single_sign_on::settings::GivenSingleSignOnSettings;
use crate::features::snapshots::repository::SnapshotRepository;
use crate::features::snapshots::snapshot_limit::SnapshotLimiter;
use crate::features::teams::groups::repository::UserGroupRepository;
use crate::features::teams::repository::TeamRepository;
use crate::features::update_check::build::{InstallMethod, RunningBuild, running_build};
use crate::features::update_check::service::UpdateCheckState;
use crate::features::update_check::source::{ReleaseSource, user_agent};
use crate::features::users::repository::InstanceUserRepository;
use crate::features::versions::repository::VersionRepository;
use crate::infrastructure::argon2_hasher::Argon2PasswordHasher;
use crate::infrastructure::assistant_providers::ProviderOfEachKind;
use crate::infrastructure::assistant_providers::http_client::ProviderHttpClient;
use crate::infrastructure::db::AppDatabase;
use crate::infrastructure::github_releases::{GITHUB_API_URL, GithubReleases};
use crate::infrastructure::instance_key::InstanceKey;
use crate::infrastructure::openid_provider::HttpOpenIdProvider;
use crate::infrastructure::smtp_sender::SmtpSender;
use crate::infrastructure::system_clock::{SystemClock, TokioTimer};

/// What the handlers share, cloned into each request. The ports are `Arc<dyn Trait + Send + Sync>`
/// fields, read through `FromRef` sub-states once a feature needs only one of them.
#[derive(Clone)]
pub struct AppState {
    /// The app's built files, served for every path outside `/api/`.
    pub assets: Arc<dyn AppAssets>,
    /// Whether the app database answers, for `GET /api/health`.
    pub health: Arc<dyn HealthCheck>,
    /// Whether the first user exists, for the redirect to `/setup` and the setup guard.
    pub setup: Arc<dyn SetupState>,
    /// Where users are stored.
    pub users: Arc<dyn UserRepository>,
    /// Where the instance admin lists and changes the accounts (SV-10).
    pub instance_users: Arc<dyn InstanceUserRepository>,
    /// Where people's photos are stored (AC-07).
    pub avatars: Arc<dyn AvatarRepository>,
    /// The changes each account made to its photo, shared by every request (AC-07.4).
    pub avatar_change_limit: Arc<AvatarChangeLimit>,
    /// How passwords are hashed and checked (argon2id).
    pub password_hasher: Arc<dyn PasswordHasher>,
    /// Where the current time comes from.
    pub clock: Arc<dyn Clock>,
    /// How an answer that takes long waits (AI-11.5).
    pub timer: Arc<dyn Timer>,
    /// Where sign-in sessions are stored.
    pub sessions: Arc<dyn SessionRepository>,
    /// Where the sign-ins at the provider and the connected identities are stored (TM-08).
    pub single_sign_on: Arc<dyn SingleSignOnRepository>,
    /// Where a person's level on a diagram is read (TM-03).
    pub access: Arc<dyn AccessRepository>,
    /// Where changes of levels and ended sessions are told (RT-04.3): the live connections.
    pub access_changes: Arc<dyn AccessChanges>,
    /// Where grants on diagrams are stored (TM-04).
    pub grants: Arc<dyn GrantRepository>,
    /// Where teams and their members are stored (TM-01, TM-02).
    pub teams: Arc<dyn TeamRepository>,
    /// Where the teams' user groups are stored (TM-05).
    pub user_groups: Arc<dyn UserGroupRepository>,
    /// Where invitations are stored (TM-01.2).
    pub invitations: Arc<dyn InvitationRepository>,
    /// The mails each person's invitations sent, shared by every request (TM-09.5).
    pub invitation_mail_limits: Arc<InvitationMailLimits>,
    /// Where the links to set a new password are stored (AC-05).
    pub password_resets: Arc<dyn PasswordResetRepository>,
    /// The requests for such a link that count or wait, shared by every request (AC-05.6).
    pub password_reset_requests: Arc<PasswordResetRequests>,
    /// Where the links to confirm an address are stored, and whether it is (AC-06.1).
    pub email_confirmations: Arc<dyn EmailConfirmationRepository>,
    /// The confirmation mails of each account, shared by every request (AC-06.1).
    pub confirmation_mail_limit: Arc<ConfirmationMailLimit>,
    /// Where people's choices about notifications are stored (AC-06.5).
    pub notifications: Arc<dyn NotificationRepository>,
    /// Where diagrams are stored (SV-06).
    pub diagrams: Arc<dyn DiagramRepository>,
    /// Where folders are stored (DM-02).
    pub folders: Arc<dyn FolderRepository>,
    /// Where the confirmed batches of live editing are stored (RT-04).
    pub batches: Arc<dyn BatchRepository>,
    /// The diagrams that people edit now, shared by every request (RT-04).
    pub open_diagrams: Arc<OpenDiagrams>,
    /// Where tagged versions of the diagrams are stored (VH-01).
    pub versions: Arc<dyn VersionRepository>,
    /// Where the diagrams' visibility and share ids are stored (SH-01).
    pub sharing: Arc<dyn SharingRepository>,
    /// Where the diagrams' discussions are stored (DS-01).
    pub discussions: Arc<dyn DiscussionRepository>,
    /// Where the proposals for the diagrams are stored (PR-01).
    pub proposals: Arc<dyn ProposalRepository>,
    /// Where the tokens of private embeds are stored (SH-05).
    pub embed_tokens: Arc<dyn EmbedTokenRepository>,
    /// Where API tokens are stored (AP-01).
    pub api_tokens: Arc<dyn ApiTokenRepository>,
    /// Where the keys of requests to the API are stored (AP-06.6).
    pub idempotency_keys: Arc<dyn IdempotencyKeyRepository>,
    /// The last uses of API tokens that wait to be stored, shared by every request (AP-01.8).
    pub api_token_uses: Arc<AfterAnswerTasks>,
    /// The requests to `/v1` that count towards the admin's limit, shared by every request (AP-10.4).
    pub api_request_limiter: Arc<RequestLimiter>,
    /// The places of the imports that run now, shared by every request (AP-10.6).
    pub import_places: Arc<ImportPlaces>,
    /// Where the playground's snapshots are stored (PG-07).
    pub snapshots: Arc<dyn SnapshotRepository>,
    /// Where the instance settings are stored (SV-05).
    pub instance_settings: Arc<dyn InstanceSettingsRepository>,
    /// Where the assistant's settings are stored (AI-01).
    pub assistant_settings: Arc<dyn AssistantSettingsRepository>,
    /// Where the numbers of the assistant's use are stored (AI-11.8).
    pub assistant_usage: Arc<dyn AssistantUsageRepository>,
    /// Where people's own AI keys are stored (AI-13).
    pub own_keys: Arc<dyn OwnKeyRepository>,
    /// Where the audit log is read, and old events are deleted (SV-12).
    pub audit: Arc<dyn AuditRepository>,
    /// The key the instance's secrets are encrypted with (`DBTABLESKETCH_SECRET_KEY` or `secret.key`,
    /// SV-11.3).
    pub instance_key: InstanceKey,
    /// The email settings the environment gives (`DBTABLESKETCH_SMTP_*`), which win over the stored
    /// ones (SV-11.3).
    pub given_email_settings: Arc<GivenEmailSettings>,
    /// How mails are sent (SV-11.4): SMTP.
    pub mail_sender: Arc<dyn MailSender>,
    /// The mails that wait to be sent, shared by every request (SV-11.6).
    pub mail_queue: Arc<MailQueue>,
    /// The single sign-on settings the environment gives (`DBTABLESKETCH_SSO_*`), which win over the
    /// stored ones (TM-08.1).
    pub given_single_sign_on_settings: Arc<GivenSingleSignOnSettings>,
    /// The assistant's settings the environment gives (`DBTABLESKETCH_ASSISTANT_*`), which win over the
    /// stored ones (AI-01.3).
    pub given_assistant_settings: Arc<GivenAssistantSettings>,
    /// How the assistant's provider is asked (AI-11).
    pub assistant_provider: Arc<dyn AssistantProvider>,
    /// The assistant's answers that are open now, shared by every request (AI-11.7).
    pub open_answers: Arc<OpenAnswers>,
    /// The provider people sign in at, shared by every request, since it keeps what it read.
    pub openid_provider: Arc<dyn OpenIdProvider>,
    /// The address people open the server at (`DBTABLESKETCH_PUBLIC_URL`), when it is set.
    pub public_url: Option<String>,
    /// Where a modified build's source code is (`DBTABLESKETCH_SOURCE_URL`), when it is set
    /// (SV-09.3).
    pub source_url: Option<String>,
    /// The secret setup asks for (`DBTABLESKETCH_SETUP_TOKEN`), when it is set (SV-03.6).
    pub setup_token: Option<SetupToken>,
    /// The failed sign-ins of the last 15 minutes, shared by every request (SV-04.11).
    pub sign_in_limiter: Arc<SignInLimiter>,
    /// The events of failed sign-ins that wait to be stored, shared by every request (SV-12.2).
    pub failed_sign_in_events: Arc<AfterAnswerTasks>,
    /// The snapshots each client address made in the last hour, shared by every request (PG-07.3).
    pub snapshot_limiter: Arc<SnapshotLimiter>,
    /// Whether the client address comes from `X-Forwarded-For` (`DBTABLESKETCH_TRUST_PROXY`,
    /// SV-04.12).
    pub trust_proxy: bool,
    /// The largest diagram document the diagram and snapshot routes take, in bytes
    /// (`DBTABLESKETCH_MAX_DIAGRAM_BYTES`, SV-05.8).
    pub max_diagram_bytes: usize,
    /// Where published releases come from (SV-08.3): GitHub's Releases API.
    pub release_source: Arc<dyn ReleaseSource>,
    /// The build the server runs, its version and channel (SV-08.5).
    pub running_build: RunningBuild,
    /// How the server was installed (`DBTABLESKETCH_INSTALL_METHOD`, SV-08.6).
    pub install_method: InstallMethod,
    /// The last update check's outcome, kept in memory (SV-08.3, SV-08.7).
    pub update_check: Arc<UpdateCheckState>,
}

/// The GitHub adapter, built once per process: building it reads the system's CA roots, and the
/// state is built again for every request in some tests.
static GITHUB_RELEASES: LazyLock<Arc<GithubReleases>> = LazyLock::new(|| {
    Arc::new(GithubReleases::new(
        GITHUB_API_URL.to_owned(),
        user_agent(&running_build()),
    ))
});

impl AppState {
    /// The state over an open app database (SQLite or PostgreSQL, through the same ports), with the
    /// given app files, the argon2id hasher and the system clock.
    pub fn with_database(assets: Arc<dyn AppAssets>, database: impl Into<AppDatabase>) -> Self {
        let database = database.into();
        let open_diagrams = Arc::new(OpenDiagrams::default());
        Self {
            assets,
            health: database.health,
            setup: Arc::new(RememberedSetupState::new(database.setup)),
            users: database.users,
            instance_users: database.instance_users,
            avatars: database.avatars,
            avatar_change_limit: Arc::new(AvatarChangeLimit::default()),
            password_hasher: Arc::new(Argon2PasswordHasher::default()),
            clock: Arc::new(SystemClock),
            timer: Arc::new(TokioTimer),
            sessions: database.sessions,
            single_sign_on: database.single_sign_on,
            access: database.access,
            access_changes: open_diagrams.access_changes(),
            grants: database.grants,
            teams: database.teams,
            user_groups: database.user_groups,
            invitations: database.invitations,
            invitation_mail_limits: Arc::new(InvitationMailLimits::default()),
            password_resets: database.password_resets,
            password_reset_requests: Arc::new(PasswordResetRequests::default()),
            email_confirmations: database.email_confirmations,
            confirmation_mail_limit: Arc::new(ConfirmationMailLimit::default()),
            notifications: database.notifications,
            diagrams: database.diagrams,
            folders: database.folders,
            batches: database.batches,
            open_diagrams,
            versions: database.versions,
            sharing: database.sharing,
            discussions: database.discussions,
            proposals: database.proposals,
            embed_tokens: database.embed_tokens,
            api_tokens: database.api_tokens,
            idempotency_keys: database.idempotency_keys,
            api_token_uses: Arc::new(AfterAnswerTasks::new(API_TOKEN_USE_CAPACITY)),
            api_request_limiter: Arc::new(RequestLimiter::default()),
            import_places: Arc::new(ImportPlaces::default()),
            snapshots: database.snapshots,
            instance_settings: database.instance_settings,
            assistant_settings: database.assistant_settings,
            assistant_usage: database.assistant_usage,
            own_keys: database.own_keys,
            audit: database.audit,
            instance_key: InstanceKey::of_this_process(),
            given_email_settings: Arc::new(GivenEmailSettings::default()),
            mail_sender: Arc::new(SmtpSender::default()),
            mail_queue: Arc::new(MailQueue::default()),
            given_single_sign_on_settings: Arc::new(GivenSingleSignOnSettings::default()),
            given_assistant_settings: Arc::new(GivenAssistantSettings::default()),
            assistant_provider: Arc::new(ProviderOfEachKind::new(ProviderHttpClient::new(
                user_agent(&running_build()),
            ))),
            open_answers: Arc::new(OpenAnswers::default()),
            openid_provider: Arc::new(HttpOpenIdProvider::default()),
            public_url: None,
            source_url: None,
            setup_token: None,
            sign_in_limiter: Arc::new(SignInLimiter::default()),
            failed_sign_in_events: Arc::new(AfterAnswerTasks::new(FAILED_SIGN_IN_EVENT_CAPACITY)),
            snapshot_limiter: Arc::new(SnapshotLimiter::default()),
            trust_proxy: false,
            max_diagram_bytes: DEFAULT_MAX_DIAGRAM_BYTES,
            release_source: GITHUB_RELEASES.clone(),
            running_build: running_build(),
            install_method: InstallMethod::Binary,
            update_check: Arc::new(UpdateCheckState::default()),
        }
    }

    /// The same state with the instance key.
    pub fn with_instance_key(self, instance_key: InstanceKey) -> Self {
        Self {
            instance_key,
            ..self
        }
    }

    /// The same state with the email settings of the environment (`DBTABLESKETCH_SMTP_*`).
    pub fn with_given_email_settings(self, given_email_settings: GivenEmailSettings) -> Self {
        Self {
            given_email_settings: Arc::new(given_email_settings),
            ..self
        }
    }

    /// The same state with the single sign-on settings of the environment (`DBTABLESKETCH_SSO_*`).
    pub fn with_given_single_sign_on_settings(
        self,
        given_single_sign_on_settings: GivenSingleSignOnSettings,
    ) -> Self {
        Self {
            given_single_sign_on_settings: Arc::new(given_single_sign_on_settings),
            ..self
        }
    }

    /// The same state with the assistant's settings of the environment (`DBTABLESKETCH_ASSISTANT_*`).
    pub fn with_given_assistant_settings(
        self,
        given_assistant_settings: GivenAssistantSettings,
    ) -> Self {
        Self {
            given_assistant_settings: Arc::new(given_assistant_settings),
            ..self
        }
    }

    /// The same state with the public URL setting (`DBTABLESKETCH_PUBLIC_URL`).
    pub fn with_public_url(self, public_url: Option<String>) -> Self {
        Self { public_url, ..self }
    }

    /// The same state with the source URL setting (`DBTABLESKETCH_SOURCE_URL`, SV-09.3).
    pub fn with_source_url(self, source_url: Option<String>) -> Self {
        Self { source_url, ..self }
    }

    /// The same state with the setup token setting (`DBTABLESKETCH_SETUP_TOKEN`).
    pub fn with_setup_token(self, setup_token: Option<SetupToken>) -> Self {
        Self {
            setup_token,
            ..self
        }
    }

    /// The same state with the trust proxy setting (`DBTABLESKETCH_TRUST_PROXY`).
    pub fn with_trust_proxy(self, trust_proxy: bool) -> Self {
        Self {
            trust_proxy,
            ..self
        }
    }

    /// The same state with the diagram size bound (`DBTABLESKETCH_MAX_DIAGRAM_BYTES`, SV-05.8).
    pub fn with_max_diagram_bytes(self, max_diagram_bytes: usize) -> Self {
        Self {
            max_diagram_bytes,
            ..self
        }
    }

    /// The same state with the install method (`DBTABLESKETCH_INSTALL_METHOD`, SV-08.6).
    pub fn with_install_method(self, install_method: InstallMethod) -> Self {
        Self {
            install_method,
            ..self
        }
    }

    /// Whether the session cookie has `Secure`: only when the public URL is `https://`, so a
    /// local instance over plain HTTP still signs in (SV-04.4).
    pub fn has_secure_cookies(&self) -> bool {
        self.public_url
            .as_deref()
            .is_some_and(|public_url| public_url.starts_with("https://"))
    }

    /// Where every source link in server mode points (SV-09.3, D1): the source URL setting when
    /// it is set, else the running build's own source (SV-09.1).
    pub fn source_link(&self) -> String {
        match &self.source_url {
            Some(source_url) => source_url.clone(),
            None => self.running_build.source_code_link(),
        }
    }

    /// The state the binary runs with: the open app database and the app's build embedded in it.
    pub fn with_embedded_app(database: impl Into<AppDatabase>) -> Self {
        Self::with_database(Arc::new(EmbeddedApp::new()), database)
    }
}
