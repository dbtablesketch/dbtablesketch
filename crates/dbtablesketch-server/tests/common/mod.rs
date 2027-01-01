//! What the router tests share: the app's fixture build, fakes of the ports (database, password
//! hasher, clock, release source) and a state that serves them. Each test binary uses only some of these.
#![allow(dead_code)]

pub mod account_requests;
pub mod assistant_answers;
pub mod assistant_server;
pub mod assistant_steps;
pub mod audit_log;
pub mod audited_requests;
pub mod avatar_steps;
pub mod captured_logs;
pub mod clock_advancing_timer;
pub mod clock_timer;
pub mod diagram_requests;
pub mod discussion_mails;
pub mod discussion_steps;
pub mod document_answers;
pub mod email_server;
pub mod embed_requests;
pub mod fake_assistant_provider;
pub mod fake_openid_provider;
pub mod fake_smtp_server;
pub mod instance_requests;
pub mod invitation_steps;
pub mod inviting_server;
pub mod keeping_sender;
pub mod limit_steps;
pub mod live_client;
pub mod mailing_server;
pub mod mcp_answers;
pub mod mcp_requests;
pub mod notification_steps;
pub mod openapi_answers;
pub mod own_key_steps;
pub mod proposal_steps;
pub mod provider_answers;
pub mod provider_questions;
pub mod provider_sign_in;
pub mod public_library;
pub mod recorded_access_changes;
mod running_server;
pub mod sharing_server;
pub mod signed_in_routes;
pub mod single_sign_on_server;
pub mod team_requests;
pub mod team_server;
mod test_database;
pub mod user_requests;
pub mod v1_diagrams;
pub mod v1_new_diagrams;
pub mod v1_proposals;
pub mod v1_requests;
pub mod word_reading_provider;

#[allow(unused_imports)]
pub use running_server::*;
#[allow(unused_imports)]
pub use test_database::*;

use std::collections::{HashMap, VecDeque};
use std::net::IpAddr;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use dbtablesketch_server::assets::EmbeddedFolder;
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::access::grants::access_list::StoredAccess;
use dbtablesketch_server::features::access::grants::repository::{GrantRepository, Grantee};
use dbtablesketch_server::features::access::level::{AccessLevel, LevelCheck};
use dbtablesketch_server::features::access::repository::{AccessRepository, PersonOnDiagram};
use dbtablesketch_server::features::accounts::repository::{
    NewUser, PasswordSetter, ProfileUpdate, User, UserRepository, UserWithPasswordHash,
};
use dbtablesketch_server::features::after_answer::AfterAnswerTasks;
use dbtablesketch_server::features::api::idempotency::{
    IdempotencyKeyRepository, KeyState, KeyedRequest,
};
use dbtablesketch_server::features::api::request_limit::RequestLimiter;
use dbtablesketch_server::features::api_tokens::repository::{
    ApiTokenRepository, FoundApiToken, NewApiToken, StoredApiToken, TeamApiToken,
    api_token_not_found,
};
use dbtablesketch_server::features::api_tokens::service::API_TOKEN_USE_CAPACITY;
use dbtablesketch_server::features::assistant::failure::LastFailure;
use dbtablesketch_server::features::assistant::open_answers::OpenAnswers;
use dbtablesketch_server::features::assistant::own_keys::repository::{
    OwnKeyRepository, StoredOwnKey,
};
use dbtablesketch_server::features::assistant::provider::TokenUsage;
use dbtablesketch_server::features::assistant::repository::{
    AssistantChangesReader, AssistantSettingsRepository,
};
use dbtablesketch_server::features::assistant::settings::{
    GivenAssistantSettings, StoredAssistantSettings,
};
use dbtablesketch_server::features::assistant::usage::{AssistantUsageRepository, UsageNumbers};
use dbtablesketch_server::features::audit::event::{AccountWay, AuditSource, SignInFailure};
use dbtablesketch_server::features::audit::export::ExportFormat;
use dbtablesketch_server::features::audit::filter::AuditFilter;
use dbtablesketch_server::features::audit::repository::{AuditLog, AuditRepository, RecordedEvent};
use dbtablesketch_server::features::auth::clock::Clock;
use dbtablesketch_server::features::auth::cookie::SESSION_COOKIE_NAME;
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::features::auth::repository::{
    NewSession, SessionRepository, SetupState, SignInAttempt, SignedInWith, StoredSession,
};
use dbtablesketch_server::features::auth::session_service::FAILED_SIGN_IN_EVENT_CAPACITY;
use dbtablesketch_server::features::auth::sign_in_limit::SignInLimiter;
use dbtablesketch_server::features::avatars::avatar_id::AvatarId;
use dbtablesketch_server::features::avatars::change_limit::AvatarChangeLimit;
use dbtablesketch_server::features::avatars::repository::AvatarRepository;
use dbtablesketch_server::features::diagram_making::import_places::ImportPlaces;
use dbtablesketch_server::features::diagrams::place::{MoveCheck, MoveOutlook};
use dbtablesketch_server::features::diagrams::repository::{
    CreateOutcome, DiagramChange, DiagramListEntry, DiagramPlace, DiagramPosition,
    DiagramRepository, NewDiagram, SaveOutcome, StoredDiagram, ThumbnailOutcome,
};
use dbtablesketch_server::features::diagrams::routes::DEFAULT_MAX_DIAGRAM_BYTES;
use dbtablesketch_server::features::diagrams::service::DIAGRAM_NOT_FOUND_MESSAGE;
use dbtablesketch_server::features::discussions::repository::{
    AnchorNumbers, DeletedMessage, DiscussionRepository, ListedThread, NewAnchor, NewMessage,
    NewText, NewThread, PagePlace, Participant, PinnedThread, Reader, ReadingPosition,
    StoredMessage, StoredThread, StoredWrite, ThreadFilter, ThreadKind, ThreadStatus,
};
use dbtablesketch_server::features::email::mail_queue::MailQueue;
use dbtablesketch_server::features::email::settings::GivenEmailSettings;
use dbtablesketch_server::features::email_confirmation::mail_limit::ConfirmationMailLimit;
use dbtablesketch_server::features::email_confirmation::repository::{
    EmailConfirmationRepository, NewEmailConfirmation,
};
use dbtablesketch_server::features::embeds::repository::{
    EmbedTokenRepository, EmbeddedDiagramOutcome, NewEmbedToken,
};
use dbtablesketch_server::features::folders::folder::{Folder, FolderPlace};
use dbtablesketch_server::features::folders::repository::{FolderRepository, ListedFolder};
use dbtablesketch_server::features::health::HealthCheck;
use dbtablesketch_server::features::instance::repository::{
    InstanceSettingsRepository, SettingChangesReader,
};
use dbtablesketch_server::features::invitations::invitation::{Invitation, InvitationEmailStatus};
use dbtablesketch_server::features::invitations::mail_limits::InvitationMailLimits;
use dbtablesketch_server::features::invitations::repository::{
    InvitationRepository, NewInvitation, NewInvitationLink, UsedInvitation,
};
use dbtablesketch_server::features::live::open_diagrams::OpenDiagrams;
use dbtablesketch_server::features::live::repository::{
    AppendOutcome, BatchRepository, BatchesAfter, NewBatch, StoredBatch,
};
use dbtablesketch_server::features::notifications::repository::{
    NotificationRecipient, NotificationRepository,
};
use dbtablesketch_server::features::password_reset::repository::{
    NewPasswordReset, PasswordResetRepository, ResettableAccount,
};
use dbtablesketch_server::features::password_reset::requests::PasswordResetRequests;
use dbtablesketch_server::features::proposals::proposal::{Proposal, ProposalEntry};
use dbtablesketch_server::features::proposals::repository::{
    AddOutcome, DeclineOutcome, NewProposal, ProposalList, ProposalPage, ProposalRepository,
    ReopenOutcome,
};
use dbtablesketch_server::features::sharing::repository::{
    NewShareIdOutcome, ShareImage, ShareImageOutcome, SharedDiagram, SharedVersion,
    SharedVersionListEntry, SharingRepository,
};
use dbtablesketch_server::features::sharing::share_id::ShareId;
use dbtablesketch_server::features::single_sign_on::joining::{JoinedMember, JoiningMember};
use dbtablesketch_server::features::single_sign_on::repository::{
    ConnectOutcome, DisconnectOutcome, IdentityOfSession, SingleSignOnRepository,
};
use dbtablesketch_server::features::single_sign_on::settings::GivenSingleSignOnSettings;
use dbtablesketch_server::features::single_sign_on::sign_in_attempt::SignInAtProvider;
use dbtablesketch_server::features::single_sign_on::team_memberships::ProviderVisit;
use dbtablesketch_server::features::snapshots::repository::{
    NewSnapshot, OpenSnapshotOutcome, SnapshotRepository,
};
use dbtablesketch_server::features::snapshots::snapshot_id::SnapshotId;
use dbtablesketch_server::features::snapshots::snapshot_limit::SnapshotLimiter;
use dbtablesketch_server::features::teams::groups::repository::{
    ListedUserGroup, UserGroupRepository,
};
use dbtablesketch_server::features::teams::groups::user_group::{GroupChange, UserGroup};
use dbtablesketch_server::features::teams::repository::{
    ClaimValue, NewTeam, Team, TeamMember, TeamRepository,
};
use dbtablesketch_server::features::teams::role::{RoleCheck, TeamRole, team_not_found};
use dbtablesketch_server::features::update_check::build::{
    BuildChannel, InstallMethod, RunningBuild,
};
use dbtablesketch_server::features::update_check::offer::PublishedRelease;
use dbtablesketch_server::features::update_check::service::UpdateCheckState;
use dbtablesketch_server::features::update_check::source::{ReleaseSource, ReleaseSourceProblem};
use dbtablesketch_server::features::users::instance_role::InstanceRole;
use dbtablesketch_server::features::users::repository::{
    DeletionByAdmin, DeletionOutlook, InstanceUserRepository, ListedUser,
};
use dbtablesketch_server::features::versions::repository::{
    NewVersion, StoredVersion, TagOutcome, VersionAuthor, VersionListEntry, VersionRepository,
};
use dbtablesketch_server::infrastructure::instance_key::InstanceKey;
use dbtablesketch_server::infrastructure::openid_provider::HttpOpenIdProvider;
use dbtablesketch_server::infrastructure::smtp_sender::SmtpSender;
use dbtablesketch_server::infrastructure::system_clock::TokioTimer;
use dbtablesketch_server::state::AppState;
use rust_embed::RustEmbed;
use time::{Date, OffsetDateTime};

use self::word_reading_provider::WordReadingProvider;

/// A small stand-in for the `apps/web` build: `index.html`, a script and a module under
/// `_app/immutable/` and `favicon.svg`, each over 1 KiB so compression applies.
#[derive(RustEmbed)]
#[folder = "tests/fixtures/app-build"]
pub struct FixtureBuild;

/// Text only the fixture's `index.html` holds.
pub const INDEX_MARKER: &str = "<title>Fixture app page</title>";

/// A health check whose database answers or not, as the test says.
pub struct FakeHealthCheck {
    pub database_answers: bool,
}

#[async_trait]
impl HealthCheck for FakeHealthCheck {
    async fn database_answers(&self) -> bool {
        self.database_answers
    }
}

/// A setup state with or without a user, or one whose database fails.
pub enum FakeSetupState {
    WithUser,
    WithoutUser,
    Failing,
}

#[async_trait]
impl SetupState for FakeSetupState {
    async fn has_any_user(&self) -> Result<bool, AppError> {
        match self {
            Self::WithUser => Ok(true),
            Self::WithoutUser => Ok(false),
            Self::Failing => Err(AppError::internal("the database is gone")),
        }
    }
}

/// The Unix time [`FixedClock::default`] answers with: 2026-12-13 09:30:00 UTC.
pub const FIXED_UNIX_TIME: i64 = 1_797_154_200;

/// The time [`FixedClock::default`] answers with.
pub fn fixed_now() -> OffsetDateTime {
    OffsetDateTime::from_unix_timestamp(FIXED_UNIX_TIME).expect("the fixed time is valid")
}

/// A clock that always answers the time it was given.
pub struct FixedClock {
    pub now: Mutex<OffsetDateTime>,
}

impl FixedClock {
    /// A clock at the given time.
    pub fn at(now: OffsetDateTime) -> Self {
        Self {
            now: Mutex::new(now),
        }
    }

    /// Moves the clock to another time.
    pub fn set(&self, now: OffsetDateTime) {
        *self.now.lock().expect("the clock lock is not poisoned") = now;
    }
}

impl Default for FixedClock {
    fn default() -> Self {
        Self::at(fixed_now())
    }
}

impl Clock for FixedClock {
    fn now(&self) -> OffsetDateTime {
        *self.now.lock().expect("the clock lock is not poisoned")
    }
}

/// One answer of a release source: the release list or the problem.
pub type ReleaseSourceAnswer = Result<Vec<PublishedRelease>, ReleaseSourceProblem>;

/// A release source that gives its answers in order, repeating the last one once the others are
/// used, and counts the requests made (SV-08.2 to SV-08.4, SV-08.7). With no answers it is
/// unreachable.
pub struct RecordingReleaseSource {
    pub answers: Mutex<VecDeque<ReleaseSourceAnswer>>,
    pub requests: AtomicUsize,
}

impl RecordingReleaseSource {
    /// A source that gives the same answer to every request.
    pub fn answering(answer: ReleaseSourceAnswer) -> Self {
        Self::answering_in_order(vec![answer])
    }

    /// A source that gives these answers in order, then the last one again.
    pub fn answering_in_order(answers: Vec<ReleaseSourceAnswer>) -> Self {
        Self {
            answers: Mutex::new(answers.into()),
            requests: AtomicUsize::new(0),
        }
    }

    /// How many requests were made.
    pub fn request_count(&self) -> usize {
        self.requests.load(Ordering::SeqCst)
    }
}

#[async_trait]
impl ReleaseSource for RecordingReleaseSource {
    async fn fetch_releases(&self) -> ReleaseSourceAnswer {
        self.requests.fetch_add(1, Ordering::SeqCst);
        let mut answers = self
            .answers
            .lock()
            .expect("the answers lock is not poisoned");
        if answers.len() > 1 {
            return answers.pop_front().expect("an answer is left");
        }
        answers
            .front()
            .cloned()
            .unwrap_or(Err(ReleaseSourceProblem::Unreachable))
    }
}

/// A published, non-draft release of `version_tag` (`v0.2.1`), published at [`fixed_now`], with
/// short notes and its GitHub page.
pub fn published_release(version_tag: &str) -> PublishedRelease {
    PublishedRelease {
        version_tag: version_tag.to_owned(),
        is_draft: false,
        published_at: fixed_now(),
        notes: format!("Notes for {version_tag}."),
        url: format!("https://github.com/dbtablesketch/dbtablesketch/releases/tag/{version_tag}"),
    }
}

/// A stable release build of `version` (`0.2.0`).
pub fn stable_build(version: &str) -> RunningBuild {
    RunningBuild {
        version: Some(version.parse().expect("a release version")),
        channel: BuildChannel::Stable,
        commit: None,
        release_tag: None,
    }
}

/// The prefix of every hash [`CountingPasswordHasher`] makes.
pub const FAKE_HASH_PREFIX: &str = "fake-hash:";

/// A fast hasher that counts its calls. Its hash is the password's characters reversed after
/// [`FAKE_HASH_PREFIX`], so it never holds the password as written.
#[derive(Default)]
pub struct CountingPasswordHasher {
    pub hash_calls: AtomicUsize,
    pub verify_calls: AtomicUsize,
}

impl CountingPasswordHasher {
    fn fake_hash(password: &str) -> String {
        format!(
            "{FAKE_HASH_PREFIX}{}",
            password.chars().rev().collect::<String>()
        )
    }

    pub fn hash_count(&self) -> usize {
        self.hash_calls.load(Ordering::SeqCst)
    }

    pub fn verify_count(&self) -> usize {
        self.verify_calls.load(Ordering::SeqCst)
    }
}

impl PasswordHasher for CountingPasswordHasher {
    fn hash(&self, password: &str) -> Result<String, AppError> {
        self.hash_calls.fetch_add(1, Ordering::SeqCst);
        Ok(Self::fake_hash(password))
    }

    fn verify(&self, password: &str, stored: &str) -> bool {
        self.verify_calls.fetch_add(1, Ordering::SeqCst);
        Self::fake_hash(password) == stored
    }

    fn dummy_hash(&self) -> String {
        format!("{FAKE_HASH_PREFIX}dummy")
    }
}

/// Users kept in memory, with the same first-user rule as the database.
#[derive(Default)]
pub struct FakeUserRepository {
    pub users: Mutex<Vec<(User, Option<String>)>>,
}

#[async_trait]
impl UserRepository for FakeUserRepository {
    async fn create_first_user(
        &self,
        new_user: NewUser,
        _client_address: IpAddr,
    ) -> Result<Option<User>, AppError> {
        let mut users = self.users.lock().expect("the users lock is not poisoned");
        if !users.is_empty() {
            return Ok(None);
        }
        let user = User {
            id: new_user.id,
            name: new_user.name,
            email: new_user.email,
            role: new_user.role,
            avatar_id: None,
        };
        users.push((user.clone(), new_user.password_hash));
        Ok(Some(user))
    }

    async fn create_member(
        &self,
        new_user: NewUser,
        _way: AccountWay,
        _client_address: IpAddr,
    ) -> Result<Option<User>, AppError> {
        let mut users = self.users.lock().expect("the users lock is not poisoned");
        if users
            .iter()
            .any(|(user, _)| user.email.eq_ignore_ascii_case(&new_user.email))
        {
            return Ok(None);
        }
        let user = User {
            id: new_user.id,
            name: new_user.name,
            email: new_user.email,
            role: new_user.role,
            avatar_id: None,
        };
        users.push((user.clone(), new_user.password_hash));
        Ok(Some(user))
    }

    async fn create_member_by_instance_invitation(
        &self,
        _new_user: NewUser,
        _token_hash: &str,
        _client_address: IpAddr,
    ) -> Result<Option<User>, AppError> {
        Err(AppError::InvitationNotFound)
    }

    async fn find_by_email(&self, email: &str) -> Result<Option<UserWithPasswordHash>, AppError> {
        let users = self.users.lock().expect("the users lock is not poisoned");
        Ok(users
            .iter()
            .find(|(user, _)| user.email.eq_ignore_ascii_case(email.trim()))
            .map(|(user, password_hash)| UserWithPasswordHash {
                user: user.clone(),
                password_hash: password_hash.clone(),
            }))
    }

    async fn find_with_password_hash(
        &self,
        user_id: &str,
    ) -> Result<Option<UserWithPasswordHash>, AppError> {
        let users = self.users.lock().expect("the users lock is not poisoned");
        Ok(users
            .iter()
            .find(|(user, _)| user.id == user_id)
            .map(|(user, password_hash)| UserWithPasswordHash {
                user: user.clone(),
                password_hash: password_hash.clone(),
            }))
    }

    async fn update_profile(
        &self,
        user_id: &str,
        name: &str,
        email: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<ProfileUpdate, AppError> {
        let mut users = self.users.lock().expect("the users lock is not poisoned");
        if users
            .iter()
            .any(|(user, _)| user.id != user_id && user.email.eq_ignore_ascii_case(email))
        {
            return Ok(ProfileUpdate::EmailTaken);
        }
        Ok(
            match users.iter_mut().find(|(user, _)| user.id == user_id) {
                Some((user, _)) => {
                    user.name = name.to_owned();
                    user.email = email.to_owned();
                    ProfileUpdate::Updated(user.clone())
                }
                None => ProfileUpdate::NotFound,
            },
        )
    }

    async fn set_password_hash(
        &self,
        user_id: &str,
        password_hash: &str,
        _setter: PasswordSetter<'_>,
        _audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        let mut users = self.users.lock().expect("the users lock is not poisoned");
        let stored_user = users.iter_mut().find(|(user, _)| user.id == user_id);
        Ok(match stored_user {
            Some((_, stored_hash)) => {
                *stored_hash = Some(password_hash.to_owned());
                true
            }
            None => false,
        })
    }

    async fn delete_account(
        &self,
        user_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        let mut users = self.users.lock().expect("the users lock is not poisoned");
        let count_before = users.len();
        users.retain(|(user, _)| user.id != user_id);
        Ok(users.len() < count_before)
    }
}

/// An instance settings store that keeps nothing, for the router tests over fakes: every setting
/// reads its default.
pub struct NoStoredInstanceSettings;

#[async_trait]
impl InstanceSettingsRepository for NoStoredInstanceSettings {
    async fn read_all(&self) -> Result<Vec<(String, String)>, AppError> {
        Ok(Vec::new())
    }

    async fn save(
        &self,
        _values: Vec<(String, String)>,
        _read_changes: &SettingChangesReader<'_>,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Ok(())
    }
}

/// A store without the assistant's settings, for the router tests over fakes: it is off.
pub struct NoStoredAssistantSettings;

#[async_trait]
impl AssistantSettingsRepository for NoStoredAssistantSettings {
    async fn read_settings(&self) -> Result<StoredAssistantSettings, AppError> {
        Ok(StoredAssistantSettings::default())
    }

    async fn save_settings(
        &self,
        _settings: &StoredAssistantSettings,
        _read_changes: &AssistantChangesReader<'_>,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn read_last_failure(&self) -> Result<Option<LastFailure>, AppError> {
        Ok(None)
    }

    async fn store_last_failure(&self, _last_failure: LastFailure) -> Result<(), AppError> {
        Ok(())
    }
}

/// Counts nothing of what the assistant is asked, for the router tests over fakes.
pub struct NoAssistantUsage;

#[async_trait]
impl AssistantUsageRepository for NoAssistantUsage {
    async fn count_message(
        &self,
        _user_id: &str,
        _day: Date,
        _most: Option<u32>,
    ) -> Result<Option<u32>, AppError> {
        Ok(Some(1))
    }

    async fn count_of_day(&self, _user_id: &str, _day: Date) -> Result<u32, AppError> {
        Ok(0)
    }

    async fn add_tokens(
        &self,
        _user_id: &str,
        _day: Date,
        _tokens: TokenUsage,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn numbers_since(&self, _first_day: Date) -> Result<UsageNumbers, AppError> {
        Ok(UsageNumbers::default())
    }

    async fn delete_before(&self, _first_day: Date) -> Result<u64, AppError> {
        Ok(0)
    }
}

/// Nobody has an AI key of their own, for the router tests over fakes.
pub struct NoOwnKeys;

#[async_trait]
impl OwnKeyRepository for NoOwnKeys {
    async fn find_own_key(
        &self,
        _user_id: &str,
    ) -> Result<Option<(StoredOwnKey, Option<LastFailure>)>, AppError> {
        Ok(None)
    }

    async fn save_own_key(
        &self,
        _user_id: &str,
        _own_key: &StoredOwnKey,
        _is_key_kept: bool,
        _audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        Ok(true)
    }

    async fn delete_own_key(
        &self,
        _user_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn store_own_key_failure(
        &self,
        _user_id: &str,
        _last_failure: LastFailure,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn count_people_by_provider(&self) -> Result<HashMap<String, u64>, AppError> {
        Ok(HashMap::new())
    }
}

/// An audit log without events, for the router tests over fakes.
pub struct NoAuditRepository;

#[async_trait]
impl AuditRepository for NoAuditRepository {
    async fn read_events(
        &self,
        _log: AuditLog<'_>,
        _filter: &AuditFilter,
        _count: u32,
        _now: OffsetDateTime,
    ) -> Result<Vec<RecordedEvent>, AppError> {
        Ok(Vec::new())
    }

    async fn list_people(&self, _log: AuditLog<'_>) -> Result<Vec<(String, String)>, AppError> {
        Ok(Vec::new())
    }

    async fn record_instance_export(
        &self,
        _format: ExportFormat,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn record_team_export(
        &self,
        role_check: RoleCheck<'_>,
        _team_id: &str,
        _format: ExportFormat,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        role_check.judge(None).map(|_| ())
    }

    async fn delete_events_before(
        &self,
        _moment: OffsetDateTime,
        _count: u32,
    ) -> Result<u64, AppError> {
        Ok(0)
    }
}

/// The refusal every write on a diagram answers in the stores over no diagrams.
fn diagram_not_found() -> AppError {
    AppError::NotFound {
        message: DIAGRAM_NOT_FOUND_MESSAGE.to_owned(),
    }
}

/// A store of batches over no diagrams, for the router tests over fakes.
pub struct NoBatchRepository;

#[async_trait]
impl BatchRepository for NoBatchRepository {
    async fn append_batch(
        &self,
        _level_check: LevelCheck<'_>,
        _new_batch: NewBatch,
    ) -> Result<AppendOutcome, AppError> {
        Err(diagram_not_found())
    }

    async fn write_document(
        &self,
        _diagram_id: &str,
        _document_revision: i64,
        _document: &str,
        _now: OffsetDateTime,
    ) -> Result<bool, AppError> {
        Ok(false)
    }

    async fn delete_old_batches(&self, _now: OffsetDateTime, _most: i64) -> Result<u64, AppError> {
        Ok(0)
    }

    async fn delete_batches_over(
        &self,
        _diagram_id: &str,
        _most_newer_bytes: i64,
    ) -> Result<u64, AppError> {
        Ok(0)
    }

    async fn find_batch(
        &self,
        _diagram_id: &str,
        _batch_id: &str,
    ) -> Result<Option<StoredBatch>, AppError> {
        Ok(None)
    }

    async fn batches_after(
        &self,
        _diagram_id: &str,
        _revision: i64,
    ) -> Result<BatchesAfter, AppError> {
        Ok(BatchesAfter::Gone)
    }
}

/// A version store over no diagrams, for the router tests over fakes: every diagram and version is
/// missing.
pub struct NoVersionRepository;

#[async_trait]
impl VersionRepository for NoVersionRepository {
    async fn tag(
        &self,
        _level_check: LevelCheck<'_>,
        _new_version: NewVersion,
    ) -> Result<TagOutcome, AppError> {
        Err(diagram_not_found())
    }

    async fn list(&self, _diagram_id: &str) -> Result<Vec<VersionListEntry>, AppError> {
        Ok(Vec::new())
    }

    async fn find(
        &self,
        _diagram_id: &str,
        _version_id: &str,
    ) -> Result<Option<StoredVersion>, AppError> {
        Ok(None)
    }

    async fn find_author(
        &self,
        _diagram_id: &str,
        _version_id: &str,
    ) -> Result<Option<VersionAuthor>, AppError> {
        Ok(None)
    }

    async fn delete(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _version_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        Err(diagram_not_found())
    }
}

/// A sharing store over no diagrams, for the router tests over fakes: every diagram and share id
/// is missing.
pub struct NoSharingRepository;

#[async_trait]
impl SharingRepository for NoSharingRepository {
    async fn make_public(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _new_share_id: &ShareId,
        _audit_source: AuditSource<'_>,
    ) -> Result<ShareId, AppError> {
        Err(diagram_not_found())
    }

    async fn make_private(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(diagram_not_found())
    }

    async fn replace_share_id(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _new_share_id: &ShareId,
        _audit_source: AuditSource<'_>,
    ) -> Result<NewShareIdOutcome, AppError> {
        Err(diagram_not_found())
    }

    async fn find_shared(&self, _share_id: &ShareId) -> Result<Option<SharedDiagram>, AppError> {
        Ok(None)
    }

    async fn save_share_image(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _revision: i64,
        _share_image: ShareImage,
    ) -> Result<ShareImageOutcome, AppError> {
        Err(diagram_not_found())
    }

    async fn find_share_image(&self, _share_id: &ShareId) -> Result<Option<ShareImage>, AppError> {
        Ok(None)
    }

    async fn list_shared_versions(
        &self,
        _share_id: &ShareId,
    ) -> Result<Option<Vec<SharedVersionListEntry>>, AppError> {
        Ok(None)
    }

    async fn find_shared_version(
        &self,
        _share_id: &ShareId,
        _version_id: &str,
    ) -> Result<Option<SharedVersion>, AppError> {
        Ok(None)
    }
}

/// A snapshot store that keeps nothing, for the router tests over fakes.
pub struct NoSnapshotRepository;

#[async_trait]
impl SnapshotRepository for NoSnapshotRepository {
    async fn create(&self, _new_snapshot: NewSnapshot) -> Result<(), AppError> {
        Ok(())
    }

    async fn open(
        &self,
        _snapshot_id: &SnapshotId,
        _enforced_at: Option<OffsetDateTime>,
        _new_expires_at: OffsetDateTime,
    ) -> Result<OpenSnapshotOutcome, AppError> {
        Ok(OpenSnapshotOutcome::NotFound)
    }

    async fn delete_expired_documents(&self, _now: OffsetDateTime) -> Result<(), AppError> {
        Ok(())
    }
}

/// Levels over no diagrams, for the router tests over fakes: nobody has any.
pub struct NoAccessRepository;

#[async_trait]
impl AccessRepository for NoAccessRepository {
    async fn find_level(
        &self,
        _user_id: &str,
        _diagram_id: &str,
    ) -> Result<Option<AccessLevel>, AppError> {
        Ok(None)
    }

    async fn find_person(
        &self,
        _user_id: &str,
        _diagram_id: &str,
    ) -> Result<Option<PersonOnDiagram>, AppError> {
        Ok(None)
    }

    async fn is_diagram_there(&self, _diagram_id: &str) -> Result<bool, AppError> {
        Ok(false)
    }
}

/// A grant store that keeps nothing, for the router tests over fakes: every diagram is missing.
pub struct NoGrantRepository;

#[async_trait]
impl GrantRepository for NoGrantRepository {
    async fn read_access(&self, _diagram_id: &str) -> Result<Option<StoredAccess>, AppError> {
        Ok(None)
    }

    async fn set_grant(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _grantee: Grantee<'_>,
        _level: AccessLevel,
        _audit_source: AuditSource<'_>,
    ) -> Result<Option<AccessLevel>, AppError> {
        Err(diagram_not_found())
    }

    async fn remove_grant(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _grantee: Grantee<'_>,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(diagram_not_found())
    }

    async fn leave(
        &self,
        _user_id: &str,
        _diagram_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(diagram_not_found())
    }
}

/// A user group store that keeps nothing, for the router tests over fakes: every team is missing.
pub struct NoUserGroupRepository;

#[async_trait]
impl UserGroupRepository for NoUserGroupRepository {
    async fn list_groups(&self, _team_id: &str) -> Result<Vec<ListedUserGroup>, AppError> {
        Ok(Vec::new())
    }

    async fn create_group(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _new_group: &UserGroup,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(team_not_found())
    }

    async fn change_group(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _group_id: &str,
        _change: GroupChange,
        _audit_source: AuditSource<'_>,
    ) -> Result<UserGroup, AppError> {
        Err(team_not_found())
    }

    async fn delete_group(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _group_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(team_not_found())
    }

    async fn add_group_member(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _group_id: &str,
        _member_user_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(team_not_found())
    }

    async fn remove_group_member(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _group_id: &str,
        _member_user_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(team_not_found())
    }
}

/// A folder store that keeps nothing, for the router tests over fakes: every team and every diagram is
/// missing.
pub struct NoFolderRepository;

#[async_trait]
impl FolderRepository for NoFolderRepository {
    async fn list_folders(
        &self,
        _user_id: &str,
        _place: FolderPlace<'_>,
    ) -> Result<Vec<ListedFolder>, AppError> {
        Ok(Vec::new())
    }

    async fn create_folder(
        &self,
        _user_id: &str,
        _place: FolderPlace<'_>,
        _new_folder: &Folder,
    ) -> Result<(), AppError> {
        Err(team_not_found())
    }

    async fn rename_folder(
        &self,
        _user_id: &str,
        _place: FolderPlace<'_>,
        _renamed_folder: &Folder,
    ) -> Result<(), AppError> {
        Err(team_not_found())
    }

    async fn delete_folder(
        &self,
        _user_id: &str,
        _place: FolderPlace<'_>,
        _folder_id: &str,
    ) -> Result<(), AppError> {
        Err(team_not_found())
    }

    async fn set_diagram_folder(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _folder_id: Option<&str>,
    ) -> Result<(), AppError> {
        Err(diagram_not_found())
    }
}

/// An invitation store that keeps nothing, for the router tests over fakes: every team and every
/// invitation is missing.
pub struct NoInvitationRepository;

#[async_trait]
impl InvitationRepository for NoInvitationRepository {
    async fn invite_to_team(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _role: TeamRole,
        _new_invitation: NewInvitation,
        _audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError> {
        Err(team_not_found())
    }

    async fn invite_to_diagram(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _level: AccessLevel,
        _new_invitation: NewInvitation,
        _audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError> {
        Err(diagram_not_found())
    }

    async fn list_team_invitations(&self, _team_id: &str) -> Result<Vec<Invitation>, AppError> {
        Ok(Vec::new())
    }

    async fn revoke_from_team(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _invitation_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(team_not_found())
    }

    async fn revoke_from_diagram(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _invitation_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(diagram_not_found())
    }

    async fn invite_to_instance(
        &self,
        _admin_user_id: &str,
        _new_invitation: NewInvitation,
        _audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError> {
        Err(AppError::InvitationNotFound)
    }

    async fn list_instance_invitations(&self) -> Result<Vec<Invitation>, AppError> {
        Ok(Vec::new())
    }

    async fn revoke_from_instance(
        &self,
        _admin_user_id: &str,
        _invitation_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn renew_link_of_team(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _invitation_id: &str,
        _new_link: NewInvitationLink,
        _audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError> {
        Err(team_not_found())
    }

    async fn renew_link_of_diagram(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _invitation_id: &str,
        _new_link: NewInvitationLink,
        _audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError> {
        Err(diagram_not_found())
    }

    async fn renew_link_of_instance(
        &self,
        _admin_user_id: &str,
        _invitation_id: &str,
        _new_link: NewInvitationLink,
        _audit_source: AuditSource<'_>,
    ) -> Result<Invitation, AppError> {
        Err(AppError::InvitationNotFound)
    }

    async fn store_email_status(
        &self,
        _token_hash: &str,
        _email_status: InvitationEmailStatus,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn give_up_waiting_emails(&self) -> Result<(), AppError> {
        Ok(())
    }

    async fn find_invitation(&self, _token_hash: &str) -> Result<Option<Invitation>, AppError> {
        Ok(None)
    }

    async fn accept(
        &self,
        _token_hash: &str,
        _user_id: &str,
        _now: OffsetDateTime,
    ) -> Result<UsedInvitation, AppError> {
        Err(AppError::InvitationNotFound)
    }
}

/// A store of reset links that keeps nothing, for the router tests over fakes: no address has an
/// account and no link works.
pub struct NoPasswordResetRepository;

#[async_trait]
impl PasswordResetRepository for NoPasswordResetRepository {
    async fn find_resettable_account(
        &self,
        _email: &str,
    ) -> Result<Option<ResettableAccount>, AppError> {
        Ok(None)
    }

    async fn store_reset(&self, _new_reset: NewPasswordReset) -> Result<(), AppError> {
        Ok(())
    }

    async fn find_account_of_reset(
        &self,
        _token_hash: &str,
        _now: OffsetDateTime,
    ) -> Result<Option<ResettableAccount>, AppError> {
        Ok(None)
    }

    async fn use_reset(
        &self,
        _token_hash: &str,
        _password_hash: &str,
        _now: OffsetDateTime,
        _client_address: IpAddr,
    ) -> Result<Option<String>, AppError> {
        Ok(None)
    }
}

/// A store of confirmations that keeps nothing, for the router tests over fakes: no address is
/// confirmed and no link works.
pub struct NoEmailConfirmationRepository;

#[async_trait]
impl EmailConfirmationRepository for NoEmailConfirmationRepository {
    async fn is_email_confirmed(&self, _user_id: &str) -> Result<bool, AppError> {
        Ok(false)
    }

    async fn store_confirmation(
        &self,
        _new_confirmation: NewEmailConfirmation,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn use_confirmation(
        &self,
        _user_id: &str,
        _token_hash: &str,
        _now: OffsetDateTime,
    ) -> Result<bool, AppError> {
        Ok(false)
    }
}

/// A store of photos that keeps nothing, for the router tests over fakes.
pub struct NoAvatarRepository;

#[async_trait]
impl AvatarRepository for NoAvatarRepository {
    async fn save_avatar(
        &self,
        _user_id: &str,
        _avatar_id: &AvatarId,
        _image: Vec<u8>,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn delete_avatar(&self, _user_id: &str) -> Result<(), AppError> {
        Ok(())
    }

    async fn find_avatar(&self, _avatar_id: &AvatarId) -> Result<Option<Vec<u8>>, AppError> {
        Ok(None)
    }
}

/// A store of choices about notifications that keeps nothing, for the router tests over fakes: nobody
/// can be told anything.
pub struct NoNotificationRepository;

#[async_trait]
impl NotificationRepository for NoNotificationRepository {
    async fn read_choices(&self, _user_id: &str) -> Result<Vec<(String, bool)>, AppError> {
        Ok(Vec::new())
    }

    async fn store_choices(
        &self,
        _user_id: &str,
        _choices: &[(&'static str, bool)],
    ) -> Result<bool, AppError> {
        Ok(false)
    }

    async fn find_recipient(
        &self,
        _user_id: &str,
        _kind_name: &str,
    ) -> Result<Option<NotificationRecipient>, AppError> {
        Ok(None)
    }

    async fn find_user_name(&self, _user_id: &str) -> Result<Option<String>, AppError> {
        Ok(None)
    }

    async fn find_diagram_name(&self, _diagram_id: &str) -> Result<Option<String>, AppError> {
        Ok(None)
    }
}

/// A discussion store that keeps nothing, for the router tests over fakes: every diagram is missing.
pub struct NoDiscussionRepository;

#[async_trait]
impl DiscussionRepository for NoDiscussionRepository {
    async fn start_thread(
        &self,
        _level_check: LevelCheck<'_>,
        _new_thread: NewThread,
    ) -> Result<StoredWrite<StoredThread>, AppError> {
        Err(diagram_not_found())
    }

    async fn add_message(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _thread_id: &str,
        _new_message: NewMessage,
    ) -> Result<StoredWrite<StoredMessage>, AppError> {
        Err(diagram_not_found())
    }

    async fn set_thread_status(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _thread_id: &str,
        _status: ThreadStatus,
        _changed_at: OffsetDateTime,
    ) -> Result<StoredWrite<StoredThread>, AppError> {
        Err(diagram_not_found())
    }

    async fn attach_thread(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _thread_id: &str,
        _new_anchor: NewAnchor,
    ) -> Result<StoredWrite<StoredThread>, AppError> {
        Err(diagram_not_found())
    }

    async fn change_message(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _thread_id: &str,
        _message_id: &str,
        _new_text: NewText,
    ) -> Result<StoredWrite<StoredMessage>, AppError> {
        Err(diagram_not_found())
    }

    async fn delete_message(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _thread_id: &str,
        _message_id: &str,
    ) -> Result<StoredWrite<DeletedMessage>, AppError> {
        Err(diagram_not_found())
    }

    async fn delete_thread(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _thread_id: &str,
    ) -> Result<StoredWrite<()>, AppError> {
        Err(diagram_not_found())
    }

    async fn list_mentionable_people(
        &self,
        _diagram_id: &str,
        _user_id: &str,
    ) -> Result<Vec<Participant>, AppError> {
        Ok(Vec::new())
    }

    async fn find_discussion_count(&self, _diagram_id: &str) -> Result<i64, AppError> {
        Err(diagram_not_found())
    }

    async fn find_reading_position(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
    ) -> Result<ReadingPosition, AppError> {
        Err(diagram_not_found())
    }

    async fn list_threads(
        &self,
        _diagram_id: &str,
        _reader: Reader<'_>,
        _filter: &ThreadFilter,
        _place: PagePlace,
    ) -> Result<Vec<ListedThread>, AppError> {
        Ok(Vec::new())
    }

    async fn find_thread(
        &self,
        _diagram_id: &str,
        _thread_id: &str,
        _place: PagePlace,
    ) -> Result<Option<StoredThread>, AppError> {
        Ok(None)
    }

    async fn count_threads(
        &self,
        _diagram_id: &str,
        _reader: Reader<'_>,
    ) -> Result<Vec<AnchorNumbers>, AppError> {
        Ok(Vec::new())
    }

    async fn list_pinned_threads(
        &self,
        _diagram_id: &str,
        _reader: Reader<'_>,
    ) -> Result<Vec<PinnedThread>, AppError> {
        Ok(Vec::new())
    }

    async fn mark_thread_read(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _thread_id: &str,
        _message_id: &str,
    ) -> Result<Option<i64>, AppError> {
        Err(diagram_not_found())
    }

    async fn mark_all_read(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _kind: ThreadKind,
        _seen_count: i64,
    ) -> Result<bool, AppError> {
        Err(diagram_not_found())
    }

    async fn find_new_mentions(
        &self,
        _message_id: &str,
        _stored_at_count: i64,
    ) -> Result<Vec<String>, AppError> {
        Ok(Vec::new())
    }

    async fn find_participants(&self, _thread_id: &str) -> Result<Vec<String>, AppError> {
        Ok(Vec::new())
    }

    async fn has_unread_mention(
        &self,
        _message_id: &str,
        _user_id: &str,
        _stored_at_count: i64,
    ) -> Result<bool, AppError> {
        Ok(false)
    }

    async fn claim_reply_mail(&self, _message_id: &str, _user_id: &str) -> Result<bool, AppError> {
        Ok(false)
    }

    async fn give_back_reply_mail(
        &self,
        _thread_id: &str,
        _user_id: &str,
        _message_number: i64,
    ) -> Result<(), AppError> {
        Ok(())
    }
}

/// A store of embed tokens that keeps nothing, for the router tests over fakes: no token works.
pub struct NoEmbedTokenRepository;

#[async_trait]
impl EmbedTokenRepository for NoEmbedTokenRepository {
    async fn store_token(
        &self,
        _level_check: LevelCheck<'_>,
        _new_token: NewEmbedToken,
        _kept_count: i64,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn read_embedded_diagram(
        &self,
        _token_hash: &str,
        _diagram_id: &str,
        _now: OffsetDateTime,
    ) -> Result<EmbeddedDiagramOutcome, AppError> {
        Ok(EmbeddedDiagramOutcome::TokenNotWorking)
    }
}

/// A store of API tokens that keeps nothing, for the router tests over fakes: every token is unknown.
pub struct NoApiTokenRepository;

#[async_trait]
impl ApiTokenRepository for NoApiTokenRepository {
    async fn store_api_token(
        &self,
        new_token: NewApiToken,
        _audit_source: AuditSource<'_>,
    ) -> Result<StoredApiToken, AppError> {
        Ok(new_token.into_stored())
    }

    async fn find_api_token(&self, _token_hash: &str) -> Result<Option<FoundApiToken>, AppError> {
        Ok(None)
    }

    async fn list_api_tokens_of_person(
        &self,
        _user_id: &str,
    ) -> Result<Vec<StoredApiToken>, AppError> {
        Ok(Vec::new())
    }

    async fn list_api_tokens_of_team(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
    ) -> Result<Vec<TeamApiToken>, AppError> {
        Err(team_not_found())
    }

    async fn revoke_own_api_token(
        &self,
        _user_id: &str,
        _token_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<StoredApiToken, AppError> {
        Err(api_token_not_found())
    }

    async fn revoke_api_token_of_team(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _token_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<StoredApiToken, AppError> {
        Err(team_not_found())
    }

    async fn note_api_token_use(
        &self,
        _token_id: &str,
        _used_at: OffsetDateTime,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn delete_api_tokens_expired_by(
        &self,
        _expired_by: OffsetDateTime,
    ) -> Result<u64, AppError> {
        Ok(0)
    }
}

/// A store of idempotency keys that keeps nothing, for the router tests over fakes: every key is free.
pub struct NoIdempotencyKeyRepository;

#[async_trait]
impl IdempotencyKeyRepository for NoIdempotencyKeyRepository {
    async fn take_idempotency_key(
        &self,
        _request: &KeyedRequest,
        _now: OffsetDateTime,
    ) -> Result<KeyState, AppError> {
        Ok(KeyState::Taken)
    }

    async fn free_idempotency_key(&self, _request: &KeyedRequest) -> Result<(), AppError> {
        Ok(())
    }

    async fn free_running_idempotency_keys(&self) -> Result<u64, AppError> {
        Ok(0)
    }

    async fn delete_idempotency_keys_made_by(
        &self,
        _made_by: OffsetDateTime,
    ) -> Result<u64, AppError> {
        Ok(0)
    }
}

/// A store of proposals that keeps nothing, for the router tests over fakes: every diagram is missing.
pub struct NoProposalRepository;

#[async_trait]
impl ProposalRepository for NoProposalRepository {
    async fn add_proposal(
        &self,
        _level_check: LevelCheck<'_>,
        _new_proposal: NewProposal,
        _keyed_request: Option<&KeyedRequest>,
    ) -> Result<AddOutcome, AppError> {
        Err(diagram_not_found())
    }

    async fn list_proposals(
        &self,
        _diagram_id: &str,
        _list: ProposalList,
        _page: ProposalPage<'_>,
        _now: OffsetDateTime,
    ) -> Result<Vec<ProposalEntry>, AppError> {
        Ok(Vec::new())
    }

    async fn count_open_proposals(
        &self,
        _diagram_id: &str,
        _now: OffsetDateTime,
    ) -> Result<i64, AppError> {
        Ok(0)
    }

    async fn find_proposal_entry(
        &self,
        _proposal_id: &str,
    ) -> Result<Option<ProposalEntry>, AppError> {
        Ok(None)
    }

    async fn find_proposal(
        &self,
        _diagram_id: &str,
        _proposal_id: &str,
    ) -> Result<Option<Proposal>, AppError> {
        Ok(None)
    }

    async fn decline_proposal(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _proposal_id: &str,
        _reason: Option<&str>,
        _now: OffsetDateTime,
    ) -> Result<DeclineOutcome, AppError> {
        Err(diagram_not_found())
    }

    async fn reopen_proposal(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _proposal_id: &str,
        _now: OffsetDateTime,
    ) -> Result<ReopenOutcome, AppError> {
        Err(diagram_not_found())
    }

    async fn delete_proposal(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _proposal_id: &str,
    ) -> Result<(), AppError> {
        Err(diagram_not_found())
    }
}

/// A team store that keeps nothing, for the router tests over fakes: every team is missing.
pub struct NoTeamRepository;

#[async_trait]
impl TeamRepository for NoTeamRepository {
    async fn create(&self, _new_team: NewTeam) -> Result<(), AppError> {
        Ok(())
    }

    async fn list(&self, _user_id: &str) -> Result<Vec<Team>, AppError> {
        Ok(Vec::new())
    }

    async fn find(&self, _user_id: &str, _team_id: &str) -> Result<Option<Team>, AppError> {
        Ok(None)
    }

    async fn rename(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _name: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<TeamRole, AppError> {
        Err(team_not_found())
    }

    async fn delete(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _confirmation: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(team_not_found())
    }

    async fn list_members(&self, _team_id: &str) -> Result<Vec<TeamMember>, AppError> {
        Ok(Vec::new())
    }

    async fn change_role(
        &self,
        _user_id: &str,
        _team_id: &str,
        _member_user_id: &str,
        _new_role: TeamRole,
        _is_provider_in_charge: bool,
        _audit_source: AuditSource<'_>,
    ) -> Result<TeamMember, AppError> {
        Err(team_not_found())
    }

    async fn remove_member(
        &self,
        _user_id: &str,
        _team_id: &str,
        _member_user_id: &str,
        _is_provider_in_charge: bool,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(team_not_found())
    }

    async fn leave(
        &self,
        _user_id: &str,
        _team_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(team_not_found())
    }

    async fn list_claim_values(&self, _team_id: &str) -> Result<Vec<ClaimValue>, AppError> {
        Ok(Vec::new())
    }

    async fn store_claim_value(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _claim_value: &ClaimValue,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(team_not_found())
    }

    async fn delete_claim_value(
        &self,
        _role_check: RoleCheck<'_>,
        _team_id: &str,
        _value: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        Err(team_not_found())
    }
}

/// A diagram store that keeps nothing, for the router tests over fakes: creating answers
/// `Created` and every diagram, thumbnail and favorite is missing.
pub struct NoDiagramRepository;

#[async_trait]
impl DiagramRepository for NoDiagramRepository {
    async fn create(&self, new_diagram: NewDiagram) -> Result<CreateOutcome, AppError> {
        Ok(CreateOutcome::Created {
            revision: 1,
            updated_at: new_diagram.created_at,
        })
    }

    async fn create_for_key(
        &self,
        new_diagram: NewDiagram,
        _keyed_request: &KeyedRequest,
    ) -> Result<CreateOutcome, AppError> {
        self.create(new_diagram).await
    }

    async fn find(&self, _diagram_id: &str) -> Result<Option<StoredDiagram>, AppError> {
        Ok(None)
    }

    async fn save(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _base_revision: i64,
        _change: &DiagramChange,
    ) -> Result<SaveOutcome, AppError> {
        Err(diagram_not_found())
    }

    async fn delete(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(diagram_not_found())
    }

    async fn move_to_place(
        &self,
        _move_check: MoveCheck<'_>,
        _diagram_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Err(diagram_not_found())
    }

    async fn read_move_outlook(
        &self,
        _move_check: MoveCheck<'_>,
        _diagram_id: &str,
    ) -> Result<MoveOutlook, AppError> {
        Err(diagram_not_found())
    }

    async fn list(
        &self,
        _user_id: &str,
        _place: DiagramPlace<'_>,
    ) -> Result<Vec<DiagramListEntry>, AppError> {
        Ok(Vec::new())
    }

    async fn list_page(
        &self,
        _user_id: &str,
        _team_id: Option<&str>,
        _after: Option<&DiagramPosition>,
        _most: i64,
    ) -> Result<Vec<DiagramListEntry>, AppError> {
        Ok(Vec::new())
    }

    async fn find_in_place(
        &self,
        _user_id: &str,
        _team_id: Option<&str>,
        _diagram_id: &str,
    ) -> Result<Option<DiagramListEntry>, AppError> {
        Ok(None)
    }

    async fn set_favorite(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _is_favorite: bool,
        _now: OffsetDateTime,
    ) -> Result<(), AppError> {
        Err(diagram_not_found())
    }

    async fn save_thumbnail(
        &self,
        _level_check: LevelCheck<'_>,
        _diagram_id: &str,
        _revision: i64,
        _image: Vec<u8>,
        _updated_at: OffsetDateTime,
    ) -> Result<ThumbnailOutcome, AppError> {
        Err(diagram_not_found())
    }

    async fn find_thumbnail(&self, _diagram_id: &str) -> Result<Option<Vec<u8>>, AppError> {
        Ok(None)
    }
}

/// The user every fixture session belongs to.
pub fn fixture_user() -> User {
    User {
        id: "fixture-user".to_owned(),
        name: "Fixture Admin".to_owned(),
        email: "admin@example.com".to_owned(),
        role: "admin".to_owned(),
        avatar_id: None,
    }
}

/// The accounts of the instance's admin page for tests without a database: there are none.
pub struct NoInstanceUserRepository;

#[async_trait]
impl InstanceUserRepository for NoInstanceUserRepository {
    async fn list_users(&self) -> Result<Vec<ListedUser>, AppError> {
        Ok(Vec::new())
    }

    async fn set_suspended(
        &self,
        _admin_user_id: &str,
        _user_id: &str,
        _is_suspended: bool,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn set_role(
        &self,
        _admin_user_id: &str,
        _user_id: &str,
        _role: InstanceRole,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn remove_avatar(
        &self,
        _admin_user_id: &str,
        _user_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn read_deletion_outlook(
        &self,
        _user_id: &str,
    ) -> Result<Option<DeletionOutlook>, AppError> {
        Ok(None)
    }

    async fn delete_user(
        &self,
        _user_id: &str,
        _deletion: DeletionByAdmin<'_>,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Ok(())
    }
}

/// A session store where every token is a working session of [`fixture_user`], last used at the
/// fixed clock's time so it is not renewed: for router tests, signed in when they send
/// [`fixture_session_cookie`] and signed out when they send no cookie. It stores nothing.
#[derive(Default)]
pub struct SignedInSessionRepository;

#[async_trait]
impl SessionRepository for SignedInSessionRepository {
    async fn create_session(
        &self,
        _new_session: NewSession,
        _sign_in: Option<SignInAttempt<'_>>,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn create_provider_session(
        &self,
        _new_session: NewSession,
        _sign_in: Option<SignInAttempt<'_>>,
        _visit: ProviderVisit<'_>,
    ) -> Result<bool, AppError> {
        Ok(true)
    }

    async fn record_failed_sign_in(
        &self,
        _user_id: &str,
        _sign_in: SignInAttempt<'_>,
        _failure: SignInFailure,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn find_session(&self, _token_hash: &str) -> Result<Option<StoredSession>, AppError> {
        Ok(Some(StoredSession {
            user: fixture_user(),
            last_used_at: fixed_now(),
            expires_at: fixed_now() + time::Duration::days(30),
            signed_in_with: SignedInWith::Password,
            signed_in_again_at: None,
        }))
    }

    async fn renew_session(
        &self,
        _token_hash: &str,
        _last_used_at: OffsetDateTime,
        _expires_at: OffsetDateTime,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn delete_session(&self, _token_hash: &str) -> Result<(), AppError> {
        Ok(())
    }

    async fn delete_user_sessions(
        &self,
        _user_id: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        Ok(())
    }
}

/// Single sign-on for tests without a database: no attempt is kept and nobody is connected.
pub struct NoSingleSignOnRepository;

#[async_trait]
impl SingleSignOnRepository for NoSingleSignOnRepository {
    async fn store_attempt(
        &self,
        _attempt: SignInAtProvider,
        _now: OffsetDateTime,
    ) -> Result<(), AppError> {
        Ok(())
    }

    async fn take_attempt(&self, _state_hash: &str) -> Result<Option<SignInAtProvider>, AppError> {
        Ok(None)
    }

    async fn find_user_by_identity(
        &self,
        _issuer: &str,
        _subject: &str,
    ) -> Result<Option<User>, AppError> {
        Ok(None)
    }

    async fn create_joining_member(
        &self,
        _joining: JoiningMember<'_>,
        _client_address: IpAddr,
    ) -> Result<Option<JoinedMember>, AppError> {
        Ok(None)
    }

    async fn has_identity(&self, _user_id: &str, _issuer: &str) -> Result<bool, AppError> {
        Ok(false)
    }

    async fn connect_identity(
        &self,
        _connecting: IdentityOfSession<'_>,
        _audit_source: AuditSource<'_>,
    ) -> Result<ConnectOutcome, AppError> {
        Ok(ConnectOutcome::SessionEnded)
    }

    async fn disconnect_identity(
        &self,
        _user_id: &str,
        _issuer: &str,
        _kept_session_token_hash: &str,
        _audit_source: AuditSource<'_>,
    ) -> Result<DisconnectOutcome, AppError> {
        Ok(DisconnectOutcome::NotConnected)
    }

    async fn list_provider_team_names(&self, _user_id: &str) -> Result<Vec<String>, AppError> {
        Ok(Vec::new())
    }

    async fn count_people_not_connected(&self, _issuer: &str) -> Result<i64, AppError> {
        Ok(0)
    }

    async fn record_sign_in_again(
        &self,
        _signing_in: IdentityOfSession<'_>,
        _signed_in_at: OffsetDateTime,
        _now: OffsetDateTime,
    ) -> Result<bool, AppError> {
        Ok(false)
    }
}

/// A `Cookie` header value with a session token, which [`SignedInSessionRepository`] takes as
/// signed in. Built at run time like the passwords (decision D8).
pub fn fixture_session_cookie() -> String {
    format!("{SESSION_COOKIE_NAME}={}", "fixture-session-".repeat(2))
}

/// A setup token for `DBTABLESKETCH_SETUP_TOKEN` (SV-03.6), built at run time like the
/// passwords (decision D8).
pub fn test_setup_token(text: &str) -> String {
    text.repeat(3)
}

/// A test password: the given text repeated, built at run time. CodeQL flags a password written
/// as one literal (`rust/hard-coded-cryptographic-value`), in tests too, so tests build theirs
/// with this.
pub fn test_password(text: &str, times: usize) -> String {
    text.repeat(times)
}

/// A password that passes SV-04.10: 26 characters.
pub fn valid_password() -> String {
    test_password("correct horse ", 2).trim_end().to_owned()
}

/// The fixture build as the app's files.
pub fn fixture_assets() -> Arc<EmbeddedFolder<FixtureBuild>> {
    Arc::new(EmbeddedFolder::<FixtureBuild>::new())
}

/// The state the tests run the real router with: the fixture build, a database that answers and
/// a first user, so page paths serve the app.
pub fn fixture_state() -> AppState {
    fixture_state_with(true, FakeSetupState::WithUser)
}

/// The fixture build with the given health and setup fakes.
pub fn fixture_state_with(database_answers: bool, setup: FakeSetupState) -> AppState {
    let open_diagrams = Arc::new(OpenDiagrams::default());
    AppState {
        assets: fixture_assets(),
        health: Arc::new(FakeHealthCheck { database_answers }),
        setup: Arc::new(setup),
        users: Arc::new(FakeUserRepository::default()),
        instance_users: Arc::new(NoInstanceUserRepository),
        avatars: Arc::new(NoAvatarRepository),
        avatar_change_limit: Arc::new(AvatarChangeLimit::default()),
        password_hasher: Arc::new(CountingPasswordHasher::default()),
        clock: Arc::new(FixedClock::default()),
        timer: Arc::new(TokioTimer),
        sessions: Arc::new(SignedInSessionRepository),
        single_sign_on: Arc::new(NoSingleSignOnRepository),
        access: Arc::new(NoAccessRepository),
        access_changes: open_diagrams.access_changes(),
        grants: Arc::new(NoGrantRepository),
        teams: Arc::new(NoTeamRepository),
        user_groups: Arc::new(NoUserGroupRepository),
        invitations: Arc::new(NoInvitationRepository),
        invitation_mail_limits: Arc::new(InvitationMailLimits::default()),
        password_resets: Arc::new(NoPasswordResetRepository),
        password_reset_requests: Arc::new(PasswordResetRequests::default()),
        email_confirmations: Arc::new(NoEmailConfirmationRepository),
        confirmation_mail_limit: Arc::new(ConfirmationMailLimit::default()),
        notifications: Arc::new(NoNotificationRepository),
        diagrams: Arc::new(NoDiagramRepository),
        folders: Arc::new(NoFolderRepository),
        batches: Arc::new(NoBatchRepository),
        open_diagrams,
        versions: Arc::new(NoVersionRepository),
        sharing: Arc::new(NoSharingRepository),
        discussions: Arc::new(NoDiscussionRepository),
        proposals: Arc::new(NoProposalRepository),
        embed_tokens: Arc::new(NoEmbedTokenRepository),
        api_tokens: Arc::new(NoApiTokenRepository),
        idempotency_keys: Arc::new(NoIdempotencyKeyRepository),
        api_token_uses: Arc::new(AfterAnswerTasks::new(API_TOKEN_USE_CAPACITY)),
        api_request_limiter: Arc::new(RequestLimiter::default()),
        import_places: Arc::new(ImportPlaces::default()),
        snapshots: Arc::new(NoSnapshotRepository),
        instance_settings: Arc::new(NoStoredInstanceSettings),
        assistant_settings: Arc::new(NoStoredAssistantSettings),
        assistant_usage: Arc::new(NoAssistantUsage),
        own_keys: Arc::new(NoOwnKeys),
        audit: Arc::new(NoAuditRepository),
        instance_key: InstanceKey::of_this_process(),
        given_email_settings: Arc::new(GivenEmailSettings::default()),
        mail_sender: Arc::new(SmtpSender::default()),
        mail_queue: Arc::new(MailQueue::default()),
        given_single_sign_on_settings: Arc::new(GivenSingleSignOnSettings::default()),
        given_assistant_settings: Arc::new(GivenAssistantSettings::default()),
        assistant_provider: Arc::new(WordReadingProvider),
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
        release_source: Arc::new(RecordingReleaseSource::answering(Ok(vec![
            published_release("v0.2.1"),
        ]))),
        running_build: stable_build("0.2.0"),
        install_method: InstallMethod::Binary,
        update_check: Arc::new(UpdateCheckState::default()),
    }
}

/// A folder under Cargo's temporary folder for tests that does not exist yet, unique to the test
/// and the process. A `target/` restored from CI's cache can still hold the folder of an earlier
/// run whose test process had the same id, so that leftover is removed first.
pub fn fresh_data_folder(test_name: &str) -> PathBuf {
    let test_folder = PathBuf::from(env!("CARGO_TARGET_TMPDIR"))
        .join(format!("{test_name}-{}", std::process::id()));
    if test_folder.exists() {
        std::fs::remove_dir_all(&test_folder).expect("an earlier run's test folder can be removed");
    }
    let folder = test_folder.join("data");
    assert!(!folder.exists(), "{} already exists", folder.display());
    folder
}
