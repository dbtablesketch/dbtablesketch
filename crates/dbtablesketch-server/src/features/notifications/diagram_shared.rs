//! Somebody gave a person access to a diagram by a direct grant (TM-04).

use async_trait::async_trait;

use super::kind::{Notification, NotificationKind};
use super::mail_at_its_turn::NotificationFacts;
use crate::error::AppError;
use crate::features::email::mail_text::{DiagramSharedMail, MailKind, UnsubscribeLinks};

/// The kind.
pub static DIAGRAM_SHARED: NotificationKind = NotificationKind {
    name: "diagram_shared",
    is_on_by_default: true,
};

/// A new grant to a person.
pub struct DiagramShared {
    /// The person it is for.
    pub grantee_user_id: String,
    /// The person who gave it.
    pub granter_user_id: String,
    /// The diagram.
    pub diagram_id: String,
}

#[async_trait]
impl Notification for DiagramShared {
    fn kind(&self) -> &'static NotificationKind {
        &DIAGRAM_SHARED
    }

    fn recipient_user_id(&self) -> &str {
        &self.grantee_user_id
    }

    fn actor_user_id(&self) -> &str {
        &self.granter_user_id
    }

    /// Says the level the person has now, which can come from another source than the grant.
    async fn mail_text(
        &self,
        facts: &NotificationFacts,
        actor_name: String,
        unsubscribe_links: UnsubscribeLinks,
    ) -> Result<Option<Box<dyn MailKind>>, AppError> {
        let level = facts
            .find_level(&self.grantee_user_id, &self.diagram_id)
            .await?;
        let diagram_name = facts.find_diagram_name(&self.diagram_id).await?;
        let (Some(level), Some(diagram_name)) = (level, diagram_name) else {
            return Ok(None);
        };
        Ok(Some(Box::new(DiagramSharedMail {
            actor_name,
            diagram_name,
            level,
            diagram_link: facts.diagram_link(&self.diagram_id),
            unsubscribe_links,
        })))
    }
}
