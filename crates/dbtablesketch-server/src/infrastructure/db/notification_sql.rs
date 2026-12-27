//! The statements of the notification repository, the same on both databases.

/// The kinds the person `$1` chose about, and whether each is on.
pub(super) const SELECT_CHOICES: &str =
    "SELECT kind, is_on FROM notification_choices WHERE user_id = $1";

/// Stores that the person `$1` has the kind `$2` on or off (`$3`), in place of an earlier choice. No
/// row when no user has this id.
pub(super) const STORE_CHOICE: &str = "INSERT INTO notification_choices (user_id, kind, is_on) \
     SELECT users.id, $2, CAST($3 AS BOOLEAN) FROM users WHERE users.id = $1 \
     ON CONFLICT (user_id, kind) DO UPDATE SET is_on = excluded.is_on";

/// The address of the person `$1` and their choice for the kind `$2`, `NULL` without one, unless their
/// address is not confirmed or their account is suspended.
pub(super) const SELECT_RECIPIENT: &str = "SELECT users.email, notification_choices.is_on \
     FROM users LEFT JOIN notification_choices ON notification_choices.user_id = users.id \
     AND notification_choices.kind = $2 \
     WHERE users.id = $1 AND users.email_confirmed_at IS NOT NULL AND users.suspended_at IS NULL";

/// The name of the person `$1`.
pub(super) const SELECT_USER_NAME: &str = "SELECT name FROM users WHERE id = $1";

/// The name of the diagram `$1`.
pub(super) const SELECT_DIAGRAM_NAME: &str = "SELECT name FROM diagrams WHERE id = $1";
