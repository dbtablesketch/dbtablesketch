//! The statements of the email confirmation repository, the same on both databases. `lower` compares
//! emails as each database's unique index on `users` does (AC-01.3).

/// Selects the expiry of the link with the token hash `$1`, unless it is not the person `$2`'s or
/// they have another address by now. `$row_lock` ends the query.
macro_rules! select_confirmation_sql {
    ($row_lock:literal) => {
        concat!(
            "SELECT email_confirmations.expires_at FROM email_confirmations \
             JOIN users ON users.id = email_confirmations.user_id \
             WHERE email_confirmations.token_hash = $1 AND users.id = $2 \
             AND lower(users.email) = lower(email_confirmations.email)",
            $row_lock
        )
    };
}

pub(super) const SELECT_CONFIRMATION: &str = select_confirmation_sql!("");

/// [`SELECT_CONFIRMATION`] with the person locked, for PostgreSQL.
pub(super) const SELECT_CONFIRMATION_LOCKING_USER: &str =
    select_confirmation_sql!(" FOR NO KEY UPDATE OF users");

/// Whether the person `$1` has a confirmed address.
pub(super) const SELECT_IS_CONFIRMED: &str =
    "SELECT email_confirmed_at IS NOT NULL FROM users WHERE id = $1";

/// Stores a link in place of the person's earlier one.
pub(super) const STORE_CONFIRMATION: &str = "INSERT INTO email_confirmations \
     (user_id, token_hash, email, expires_at) VALUES ($1, $2, $3, $4) \
     ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash, \
     email = excluded.email, expires_at = excluded.expires_at";

/// Uses the link `$1` up. Whoever deletes the row is the one who confirms the address.
pub(super) const DELETE_USED_CONFIRMATION: &str =
    "DELETE FROM email_confirmations WHERE token_hash = $1";

/// Marks the address of the person `$2` as confirmed at the time `$1`. One confirmed before keeps its
/// time.
pub(super) const CONFIRM_EMAIL: &str =
    "UPDATE users SET email_confirmed_at = COALESCE(email_confirmed_at, $1) WHERE id = $2";

/// Voids the open links that went to the earlier address of the person `$1` (AC-06.2).
pub(super) const DELETE_LINKS_TO_EARLIER_ADDRESS: [&str; 2] = [
    "DELETE FROM email_confirmations WHERE user_id = $1",
    "DELETE FROM password_resets WHERE user_id = $1",
];
