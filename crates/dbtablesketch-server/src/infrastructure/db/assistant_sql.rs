//! The statements of the assistant's settings, the same on both databases.

use super::read_time;
use crate::error::AppError;
use crate::features::assistant::failure::{AssistantFailure, LastFailure};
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

/// The [`LastFailureRow`], none before the first failure.
pub(super) const SELECT_LAST_FAILURE: &str = "SELECT last_failure_at, last_failure_status, \
     last_failure_code FROM assistant_settings \
     WHERE id = 1 AND last_failure_at IS NOT NULL AND last_failure_code IS NOT NULL";

/// Stores the time, the status and the code. Before the first save of the settings the row begins with
/// those of a new instance: the kind and the longest answer in tokens come after the failure.
pub(super) const STORE_LAST_FAILURE: &str = "INSERT INTO assistant_settings (id, is_on, kind, \
     address, model, max_answer_tokens, last_failure_at, last_failure_status, last_failure_code) \
     VALUES (1, FALSE, $4, '', '', $5, $1, $2, $3) \
     ON CONFLICT (id) DO UPDATE SET last_failure_at = excluded.last_failure_at, \
     last_failure_status = excluded.last_failure_status, \
     last_failure_code = excluded.last_failure_code";

/// The time, status and code as both adapters select them.
pub(super) type LastFailureRow = (String, Option<i64>, String);

/// The failure from its row.
pub(super) fn last_failure((at, status, code): LastFailureRow) -> Result<LastFailure, AppError> {
    Ok(LastFailure {
        at: read_time(&at)?,
        status: status
            .map(u16::try_from)
            .transpose()
            .map_err(AppError::internal)?,
        failure: AssistantFailure::from_code(&code)
            .ok_or_else(|| AppError::internal("a stored failure has a known code"))?,
    })
}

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
