//! The port the users are stored behind.

use std::net::IpAddr;

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::error::AppError;
use crate::features::audit::event::{AccountWay, AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;

/// The role of the person who sets the instance up (SV-03.3).
pub const ADMIN_ROLE: &str = "admin";

/// The role of everyone who signs up (AC-01.2).
pub const MEMBER_ROLE: &str = "member";

/// A user to store: every value already checked, the password already hashed.
pub struct NewUser {
    /// A UUID v7.
    pub id: String,
    /// The name, trimmed.
    pub name: String,
    /// The email address, trimmed.
    pub email: String,
    /// The password's PHC string, `None` for an account without a password (TM-08.5).
    pub password_hash: Option<String>,
    /// Since when the address counts as confirmed, `None` while it does not.
    pub email_confirmed_at: Option<OffsetDateTime>,
    /// `admin` or `member`.
    pub role: String,
    /// When the user was created; also the first `updated_at`.
    pub created_at: OffsetDateTime,
}

/// A stored user, as the API may show it: never the password hash.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct User {
    /// A UUID v7.
    pub id: String,
    /// The name.
    pub name: String,
    /// The email address.
    pub email: String,
    /// `admin` or `member`.
    pub role: String,
    /// The id of their photo, `None` without one. The person of an API token never has it: programs are
    /// told nothing of photos (AC-07.8).
    pub avatar_id: Option<String>,
}

/// A stored user with the hash sign-in checks the password against. Not `Debug`, so the hash
/// never reaches a log line by accident.
pub struct UserWithPasswordHash {
    /// The user.
    pub user: User,
    /// The password's PHC string, `None` for an account without a password.
    pub password_hash: Option<String>,
}

/// What [`UserRepository::update_profile`] did.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ProfileUpdate {
    /// The name and email are stored; the user as it is now.
    Updated(User),
    /// Another user has this email, compared without case; nothing changed (AC-01.5).
    EmailTaken,
    /// No user has this id.
    NotFound,
}

/// Who gives an account a new password, which decides the event it writes and the sessions it ends.
#[derive(Clone, Copy)]
pub enum PasswordSetter<'a> {
    /// The person, whose session with this token hash goes on (AC-01.6).
    Person {
        /// The SHA-256 of the kept session's token.
        kept_session_token_hash: &'a str,
    },
    /// The operator, with the command (SV-04.15).
    Operator,
}

impl<'a> PasswordSetter<'a> {
    /// The token hash of the session that goes on; empty, which no session has, when all end.
    pub fn kept_session_token_hash(self) -> &'a str {
        match self {
            Self::Person {
                kept_session_token_hash,
            } => kept_session_token_hash,
            Self::Operator => "",
        }
    }

    /// The event of the new password.
    pub fn audit_event(self, user_id: &str) -> AuditEvent<'_> {
        let (kind, details) = match self {
            Self::Person { .. } => (AuditKind::PasswordChanged, AuditDetails::none()),
            Self::Operator => (
                AuditKind::PasswordReset,
                AuditDetails::way(AccountWay::Command),
            ),
        };
        AuditEvent::of_instance(kind, user_id, details)
    }
}

/// Where users are stored. A change of an account writes its event in the same transaction
/// (SV-12.4).
#[async_trait]
pub trait UserRepository: Send + Sync {
    /// Stores the first user of the instance in one step: `None` when a user already exists, so
    /// two setups at the same time store one user (SV-03.5). The address is the client's.
    async fn create_first_user(
        &self,
        new_user: NewUser,
        client_address: IpAddr,
    ) -> Result<Option<User>, AppError>;

    /// Stores a member in one step: `None` when a user with this email already exists, compared
    /// without case, so two sign-ups with one email at the same time store one user (AC-01.3). The
    /// way and the client's address are for the event.
    async fn create_member(
        &self,
        new_user: NewUser,
        way: AccountWay,
        client_address: IpAddr,
    ) -> Result<Option<User>, AppError>;

    /// The same for an invitation to the instance, which it uses up in the same transaction (SV-10.2):
    /// `invitation_not_found` unless the invitation with this token hash works at the time the account
    /// is made, so two requests at once make one account. `None` leaves the invitation.
    async fn create_member_by_instance_invitation(
        &self,
        new_user: NewUser,
        token_hash: &str,
        client_address: IpAddr,
    ) -> Result<Option<User>, AppError>;

    /// The user with this email address, compared without case after trimming.
    async fn find_by_email(&self, email: &str) -> Result<Option<UserWithPasswordHash>, AppError>;

    /// The user with this id and the hash its password is checked against (AC-01.5, AC-01.6).
    async fn find_with_password_hash(
        &self,
        user_id: &str,
    ) -> Result<Option<UserWithPasswordHash>, AppError>;

    /// Stores the user's name and email and moves its `updated_at` on, in one statement, so
    /// another user's email, compared without case, is refused by the unique index even when two
    /// changes run at the same time (AC-01.5). Another address than before is not confirmed and
    /// writes an event; another name writes none.
    async fn update_profile(
        &self,
        user_id: &str,
        name: &str,
        email: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<ProfileUpdate, AppError>;

    /// Stores a new password hash for the user, moves its `updated_at` on and ends the user's
    /// sessions but the one the setter keeps, all in one transaction; `false` when no user has this
    /// id.
    async fn set_password_hash(
        &self,
        user_id: &str,
        password_hash: &str,
        setter: PasswordSetter<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError>;

    /// Deletes the user's sessions, their diagrams (with their favorites and thumbnails), the teams
    /// nobody else is in, their part in every other team and the user in one transaction (AC-02.2,
    /// AC-02.3, TM-01.9), with an event for the account, each of these teams and each diagram of
    /// another team they were a guest on (SV-12.1): all or nothing. The last instance admin who is not
    /// suspended is refused (`last_admin`, AC-02.5). Diagrams
    /// they made in other teams stay, without a creator. Refused as
    /// [`crate::features::teams::account_deletion::judge_account_deletion`] does. `false` when no user
    /// has this id.
    async fn delete_account(
        &self,
        user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError>;
}
