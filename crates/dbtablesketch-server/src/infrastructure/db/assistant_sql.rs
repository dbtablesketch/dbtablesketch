//! The statements of the assistant's settings, the same on both databases.

use crate::error::AppError;
use crate::features::assistant::settings::{ProviderKind, ProviderServer, StoredAssistantSettings};

/// The [`AssistantSettingsRow`] of the one row, none on a new instance.
pub(super) const SELECT_SETTINGS: &str = "SELECT is_on, kind, address, model, encrypted_key, \
     max_answer_tokens, reasoning_effort, messages_per_day FROM assistant_settings WHERE id = 1";

/// Stores the columns of an [`AssistantSettingsRow`], in its order. The last failure stays.
pub(super) const STORE_SETTINGS: &str = "INSERT INTO assistant_settings (id, is_on, kind, address, \
     model, encrypted_key, max_answer_tokens, reasoning_effort, messages_per_day) \
     VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8) \
     ON CONFLICT (id) DO UPDATE SET is_on = excluded.is_on, kind = excluded.kind, \
     address = excluded.address, model = excluded.model, encrypted_key = excluded.encrypted_key, \
     max_answer_tokens = excluded.max_answer_tokens, \
     reasoning_effort = excluded.reasoning_effort, messages_per_day = excluded.messages_per_day";

/// The settings as both adapters select them.
pub(super) type AssistantSettingsRow = (
    bool,
    String,
    String,
    String,
    Option<String>,
    i64,
    Option<String>,
    Option<i64>,
);

/// The settings from their row, those of a new instance without one.
pub(super) fn stored_settings(
    row: Option<AssistantSettingsRow>,
) -> Result<StoredAssistantSettings, AppError> {
    let Some((
        is_on,
        kind,
        address,
        model,
        encrypted_key,
        max_answer_tokens,
        reasoning_effort,
        messages_per_day,
    )) = row
    else {
        return Ok(StoredAssistantSettings::default());
    };
    let kind = ProviderKind::from_name(&kind)
        .ok_or_else(|| AppError::internal("a stored provider has a known kind"))?;
    Ok(StoredAssistantSettings {
        is_on,
        server: ProviderServer { kind, address },
        model,
        encrypted_key,
        max_answer_tokens: max_answer_tokens.try_into().map_err(AppError::internal)?,
        reasoning_effort: reasoning_effort.unwrap_or_default(),
        messages_per_day: messages_per_day
            .map(u32::try_from)
            .transpose()
            .map_err(AppError::internal)?,
    })
}
