//! The statements of the assistant's settings and of its use, the same on both databases.

use serde::{Deserialize, Serialize};

use super::read_time;
use crate::error::AppError;
use crate::features::assistant::failure::{AssistantFailure, LastFailure};
use crate::features::assistant::own_keys::provider_list::ListedProvider;
use crate::features::assistant::settings::{ProviderKind, ProviderServer, StoredAssistantSettings};
use crate::features::assistant::usage::UsageNumbers;

/// The [`AssistantSettingsRow`] of the one row, none on a new instance.
pub(super) const SELECT_SETTINGS: &str = "SELECT is_on, kind, address, model, encrypted_key, \
     max_answer_tokens, reasoning_effort, messages_per_day, own_keys_allowed, own_key_addresses \
     FROM assistant_settings WHERE id = 1";

/// Stores the columns of an [`AssistantSettingsRow`], in its order. The last failure stays.
pub(super) const STORE_SETTINGS: &str = "INSERT INTO assistant_settings (id, is_on, kind, address, \
     model, encrypted_key, max_answer_tokens, reasoning_effort, messages_per_day, \
     own_keys_allowed, own_key_addresses) \
     VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10) \
     ON CONFLICT (id) DO UPDATE SET is_on = excluded.is_on, kind = excluded.kind, \
     address = excluded.address, model = excluded.model, encrypted_key = excluded.encrypted_key, \
     max_answer_tokens = excluded.max_answer_tokens, \
     reasoning_effort = excluded.reasoning_effort, messages_per_day = excluded.messages_per_day, \
     own_keys_allowed = excluded.own_keys_allowed, \
     own_key_addresses = excluded.own_key_addresses";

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

/// Counts a message of the user `$1` on the day `$2` and answers the count, and no row when it is `$3`
/// already. One statement, so that two servers never both count the last one.
pub(super) const COUNT_MESSAGE: &str = "INSERT INTO assistant_usage \
     (user_id, day, messages, input_tokens, output_tokens) VALUES ($1, $2, 1, 0, 0) \
     ON CONFLICT (user_id, day) DO UPDATE SET messages = assistant_usage.messages + 1 \
     WHERE CAST($3 AS BIGINT) IS NULL OR assistant_usage.messages < CAST($3 AS BIGINT) \
     RETURNING messages";

/// The messages of the user `$1` on the day `$2`.
pub(super) const SELECT_COUNT_OF_DAY: &str =
    "SELECT messages FROM assistant_usage WHERE user_id = $1 AND day = $2";

/// Adds the tokens `$3` and `$4` to the day `$2` of the user `$1`.
pub(super) const ADD_TOKENS: &str = "INSERT INTO assistant_usage \
     (user_id, day, messages, input_tokens, output_tokens) VALUES ($1, $2, 0, $3, $4) \
     ON CONFLICT (user_id, day) DO UPDATE SET \
     input_tokens = assistant_usage.input_tokens + excluded.input_tokens, \
     output_tokens = assistant_usage.output_tokens + excluded.output_tokens";

/// The [`UsageRow`] of all people from the day `$1` on.
pub(super) const SELECT_NUMBERS: &str = "SELECT \
     CAST(COALESCE(SUM(messages), 0) AS BIGINT), \
     CAST(COALESCE(SUM(input_tokens), 0) AS BIGINT), \
     CAST(COALESCE(SUM(output_tokens), 0) AS BIGINT) \
     FROM assistant_usage WHERE day >= $1";

/// Deletes the days before `$1`.
pub(super) const DELETE_OLD_USAGE: &str = "DELETE FROM assistant_usage WHERE day < $1";

/// The messages, the tokens read and the tokens written.
pub(super) type UsageRow = (i64, i64, i64);

pub(super) fn usage_numbers(
    (messages, input_tokens, output_tokens): UsageRow,
) -> Result<UsageNumbers, AppError> {
    Ok(UsageNumbers {
        messages: messages.try_into().map_err(AppError::internal)?,
        input_tokens: input_tokens.try_into().map_err(AppError::internal)?,
        output_tokens: output_tokens.try_into().map_err(AppError::internal)?,
    })
}

/// The tokens of one request as they are stored. A provider can say any number, and no real one is
/// larger than this bound, which keeps the sums far from their end.
pub(super) fn stored_tokens(tokens: u64) -> i64 {
    i64::from(u32::try_from(tokens).unwrap_or(u32::MAX))
}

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
    bool,
    String,
);

/// An address of the list as its JSON has it.
#[derive(Deserialize, Serialize)]
struct StoredAddress {
    id: String,
    name: String,
    kind: String,
    address: String,
}

/// The list of addresses as its column holds it.
pub(super) fn addresses_json(addresses: &[ListedProvider]) -> Result<String, AppError> {
    let stored: Vec<_> = addresses
        .iter()
        .map(|listed| StoredAddress {
            id: listed.id.clone(),
            name: listed.name.clone(),
            kind: listed.server.kind.name().to_owned(),
            address: listed.server.address.clone(),
        })
        .collect();
    serde_json::to_string(&stored).map_err(AppError::internal)
}

fn listed_addresses(json: &str) -> Result<Vec<ListedProvider>, AppError> {
    let stored: Vec<StoredAddress> = serde_json::from_str(json).map_err(AppError::internal)?;
    stored
        .into_iter()
        .map(|stored| {
            Ok(ListedProvider {
                id: stored.id,
                name: stored.name,
                server: ProviderServer {
                    kind: stored_kind(&stored.kind)?,
                    address: stored.address,
                },
            })
        })
        .collect()
}

fn stored_kind(name: &str) -> Result<ProviderKind, AppError> {
    ProviderKind::from_name(name)
        .ok_or_else(|| AppError::internal("a stored provider has a known kind"))
}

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
        own_keys_allowed,
        own_key_addresses,
    )) = row
    else {
        return Ok(StoredAssistantSettings::default());
    };
    let kind = stored_kind(&kind)?;
    Ok(StoredAssistantSettings {
        is_on,
        server: ProviderServer { kind, address },
        model,
        encrypted_key,
        max_answer_tokens: max_answer_tokens.try_into().map_err(AppError::internal)?,
        reasoning_effort: reasoning_effort.unwrap_or_default(),
        own_keys_allowed,
        own_key_addresses: listed_addresses(&own_key_addresses)?,
        messages_per_day: messages_per_day
            .map(u32::try_from)
            .transpose()
            .map_err(AppError::internal)?,
    })
}
