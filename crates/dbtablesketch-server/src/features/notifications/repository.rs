//! The port people's choices about notifications are stored behind, with what a mail says of a person
//! and a diagram.

use async_trait::async_trait;

use crate::error::AppError;

/// Somebody a notification can go to. Not `Debug`, so the address stays out of every log line.
pub struct NotificationRecipient {
    /// The confirmed address.
    pub email: String,
    /// What they chose for the kind, `None` when they never did.
    pub choice: Option<bool>,
}

/// Where the choices are stored: only those somebody made. A kind without one follows its default.
#[async_trait]
pub trait NotificationRepository: Send + Sync {
    /// The person's choices, as a kind's name and whether it is on, in no order.
    async fn read_choices(&self, user_id: &str) -> Result<Vec<(String, bool)>, AppError>;

    /// Stores these choices in place of earlier ones for the same kinds, all or none. `false` when no
    /// user has this id, and nothing is stored then.
    async fn store_choices(
        &self,
        user_id: &str,
        choices: &[(&'static str, bool)],
    ) -> Result<bool, AppError>;

    /// The person with their choice for this kind; `None` when their address is not confirmed, their
    /// account is suspended or no user has this id (AC-06.3).
    async fn find_recipient(
        &self,
        user_id: &str,
        kind_name: &str,
    ) -> Result<Option<NotificationRecipient>, AppError>;

    /// The person's name.
    async fn find_user_name(&self, user_id: &str) -> Result<Option<String>, AppError>;

    /// The diagram's name. Whoever asks looks at the reader's level first.
    async fn find_diagram_name(&self, diagram_id: &str) -> Result<Option<String>, AppError>;
}
