//! The statements that list and change the instance's accounts, the same on both databases.

use super::read_time;
use crate::error::AppError;
use crate::features::users::admin_count::AccountStanding;
use crate::features::users::instance_role::InstanceRole;
use crate::features::users::repository::ListedUser;

/// Selects a [`ListedUserRow`] for every account. The page is cut in `features/users/user_page.rs`.
pub(super) const SELECT_USERS: &str = "SELECT users.id, users.name, users.email, users.role, \
     users.suspended_at IS NOT NULL, users.created_at, users.last_sign_in_at, user_avatars.avatar_id \
     FROM users LEFT JOIN user_avatars ON user_avatars.user_id = users.id";

/// Selects an [`AccountStandingRow`] for the people `$1` and `$2` and for every admin who is not
/// suspended.
pub(super) const SELECT_STANDINGS: &str = "SELECT id, role, suspended_at IS NOT NULL FROM users \
     WHERE id IN ($1, $2) OR (role = 'admin' AND suspended_at IS NULL)";

/// Suspends the person `$3` since the time `$1`, or lets them sign in again when it is `NULL`, at the
/// time `$2`.
pub(super) const SET_SUSPENDED: &str =
    "UPDATE users SET suspended_at = $1, updated_at = $2 WHERE id = $3";

/// Gives the person `$3` the role `$1` at the time `$2`.
pub(super) const SET_ROLE: &str = "UPDATE users SET role = $1, updated_at = $2 WHERE id = $3";

/// Stores the time `$1` as the last sign-in of the person `$2`, unless they are suspended or gone. It
/// locks the person, so a session starts either before a suspension, which then ends it, or not at all.
pub(super) const RECORD_SIGN_IN: &str =
    "UPDATE users SET last_sign_in_at = $1 WHERE id = $2 AND suspended_at IS NULL";

/// How many people have the id `$1`: one or none.
pub(super) const COUNT_PERSON: &str = "SELECT COUNT(*) FROM users WHERE id = $1";

/// An account's id, name, email, role, whether it is suspended, when it was made and last used to sign
/// in, and the id of its photo.
pub(super) type ListedUserRow = (
    String,
    String,
    String,
    String,
    bool,
    String,
    Option<String>,
    Option<String>,
);

/// An account's id, role and whether it is suspended.
pub(super) type AccountStandingRow = (String, String, bool);

/// Why no session starts for somebody [`RECORD_SIGN_IN`] did not find: 403 `account_suspended`, or the
/// answer to an unknown email when the account was deleted meanwhile.
pub(super) fn sign_in_refusal(person_count: i64) -> AppError {
    if person_count > 0 {
        AppError::AccountSuspended
    } else {
        AppError::InvalidCredentials
    }
}

pub(super) fn listed_users(rows: Vec<ListedUserRow>) -> Result<Vec<ListedUser>, AppError> {
    rows.into_iter()
        .map(
            |(id, name, email, role, is_suspended, created_at, last_sign_in_at, avatar_id)| {
                Ok(ListedUser {
                    id,
                    name,
                    email,
                    role,
                    is_suspended,
                    created_at: read_time(&created_at)?,
                    last_sign_in_at: last_sign_in_at.as_deref().map(read_time).transpose()?,
                    avatar_id,
                })
            },
        )
        .collect()
}

pub(super) fn account_standings(
    rows: Vec<AccountStandingRow>,
) -> Result<Vec<AccountStanding>, AppError> {
    rows.into_iter()
        .map(|(user_id, role, is_suspended)| {
            Ok(AccountStanding {
                user_id,
                role: InstanceRole::parse(&role)
                    .ok_or_else(|| AppError::internal("a stored role is admin or member"))?,
                is_suspended,
            })
        })
        .collect()
}
