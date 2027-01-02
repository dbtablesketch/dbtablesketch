//! The statements of the password reset repository, the same on both databases. `lower` compares
//! emails as each database's unique index on `users` does (AC-01.3).

use crate::features::password_reset::repository::ResettableAccount;

/// Selects the person, their address and the expiry of the link with the token hash `$1`, unless the account is
/// suspended or has another address by now. `$row_lock` ends the query.
macro_rules! select_reset_sql {
    ($row_lock:literal) => {
        concat!(
            "SELECT users.id, users.email, password_resets.expires_at FROM password_resets \
             JOIN users ON users.id = password_resets.user_id \
             WHERE password_resets.token_hash = $1 AND users.suspended_at IS NULL \
             AND lower(users.email) = lower(password_resets.email)",
            $row_lock
        )
    };
}

pub(super) const SELECT_RESET: &str = select_reset_sql!("");

/// [`SELECT_RESET`] with the person locked, for PostgreSQL.
pub(super) const SELECT_RESET_LOCKING_USER: &str = select_reset_sql!(" FOR UPDATE OF users");

/// The [`ResettableAccountRow`] of the account with the email `$1`, unless it is suspended.
pub(super) const SELECT_RESETTABLE_ACCOUNT: &str = "SELECT id, email, password_hash IS NOT NULL, role FROM users WHERE lower(email) = lower($1) AND suspended_at IS NULL";

/// The [`AccountOfResetRow`] of the link with the token hash `$1`, unless the account is suspended or has
/// another address by now.
pub(super) const SELECT_ACCOUNT_OF_RESET: &str = "SELECT users.id, users.email, \
     users.password_hash IS NOT NULL, users.role, password_resets.expires_at FROM password_resets \
     JOIN users ON users.id = password_resets.user_id \
     WHERE password_resets.token_hash = $1 AND users.suspended_at IS NULL \
     AND lower(users.email) = lower(password_resets.email)";

/// Stores a link in place of the person's earlier one.
pub(super) const STORE_RESET: &str = "INSERT INTO password_resets \
     (user_id, token_hash, email, expires_at) VALUES ($1, $2, $3, $4) \
     ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash, \
     email = excluded.email, expires_at = excluded.expires_at";

/// Uses the link `$1` up. Whoever deletes the row is the one who sets the password (AC-05.4).
pub(super) const DELETE_USED_RESET: &str = "DELETE FROM password_resets WHERE token_hash = $1";

/// Gives the person `$3` the password hash `$1` and a confirmed address, both at the time `$2`. An
/// address confirmed before keeps its time.
pub(super) const SET_PASSWORD_AND_CONFIRM_EMAIL: &str = "UPDATE users SET password_hash = $1, \
     updated_at = $2, email_confirmed_at = COALESCE(email_confirmed_at, $2) WHERE id = $3";

/// Ends every session of the person `$1`.
pub(super) const DELETE_SESSIONS: &str = "DELETE FROM sessions WHERE user_id = $1";

/// An account's id and address, whether it has a password, and its role on the instance.
pub(super) type ResettableAccountRow = (String, String, bool, String);

/// The same with the expiry of the link.
pub(super) type AccountOfResetRow = (String, String, bool, String, String);

/// An account from its row.
pub(super) fn resettable_account(
    (user_id, email, has_password, role): ResettableAccountRow,
) -> ResettableAccount {
    ResettableAccount {
        user_id,
        email,
        has_password,
        role,
    }
}

/// A link's person, their address and the expiry.
pub(super) type ResetRow = (String, String, String);
