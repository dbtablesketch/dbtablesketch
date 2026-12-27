//! The statements of the repository of embed tokens, the same on both databases but for the locks.

/// Finds the session with the token hash `$1`.
pub(super) const SELECT_SESSION: &str = "SELECT token_hash FROM sessions WHERE token_hash = $1";

/// [`SELECT_SESSION`] for PostgreSQL: the session cannot end until the token that names it is stored.
pub(super) const SELECT_SESSION_LOCKING: &str =
    "SELECT token_hash FROM sessions WHERE token_hash = $1 FOR KEY SHARE";

/// Deletes the tokens that have expired at the time `$1`.
pub(super) const DELETE_EXPIRED: &str = "DELETE FROM embed_tokens WHERE expires_at <= $1";

/// [`DELETE_EXPIRED`] for PostgreSQL. It leaves out the rows another request holds, so two requests
/// that both clean up never wait for each other in a circle.
pub(super) const DELETE_EXPIRED_UNLOCKED: &str = "DELETE FROM embed_tokens WHERE token_hash IN \
     (SELECT token_hash FROM embed_tokens WHERE expires_at <= $1 FOR UPDATE SKIP LOCKED)";

/// Deletes the tokens of the session `$1` for the diagram `$2` but the newest `$3`. All live equally
/// long, so the newest are those that expire last.
pub(super) const DELETE_OLDEST: &str = "DELETE FROM embed_tokens \
     WHERE session_id = $1 AND diagram_id = $2 AND token_hash NOT IN \
     (SELECT token_hash FROM embed_tokens WHERE session_id = $1 AND diagram_id = $2 \
     ORDER BY expires_at DESC, token_hash LIMIT $3)";

/// Stores the token hash `$1` for the diagram `$2` and the session `$3` until `$4`.
pub(super) const INSERT_TOKEN: &str = "INSERT INTO embed_tokens \
     (token_hash, diagram_id, session_id, expires_at) VALUES ($1, $2, $3, $4)";

/// The columns of [`TokenRow`] of the token hash `$1`, unless its person is suspended.
pub(super) const SELECT_TOKEN: &str = "SELECT embed_tokens.diagram_id, embed_tokens.expires_at, \
     sessions.expires_at, sessions.user_id FROM embed_tokens \
     JOIN sessions ON sessions.token_hash = embed_tokens.session_id \
     JOIN users ON users.id = sessions.user_id \
     WHERE embed_tokens.token_hash = $1 AND users.suspended_at IS NULL";

/// A token's diagram, its expiry, its session's expiry and the person's id.
pub(super) type TokenRow = (String, String, String, String);
