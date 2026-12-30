//! The registry of instance settings (decision D2): each setting's key, its default and the check
//! a new value must pass, in the order the API lists them. A new setting is one more entry here,
//! never another `match` arm, and needs no migration.

use std::borrow::Cow;
use std::ops::RangeInclusive;

use serde_json::{Map, Value};

use super::repository::SettingChange;
use crate::error::FieldError;
use crate::features::audit::event::AuditDetails;

/// Whether visitors may create an account on the sign-up page (SV-05.5, SV-05.6).
pub const SIGN_UP_OPEN_KEY: &str = "sign_up_open";

/// Whether an invitation to a team makes an account while public sign-up is off (TM-01.5).
pub const INVITATIONS_CREATE_ACCOUNTS_KEY: &str = "invitations_create_accounts";

/// Whether everyone who can reach the server may draw at `/draw` without an account (PG-01.5).
pub const PLAYGROUND_OPEN_KEY: &str = "playground_open";

/// The most tables a playground diagram may have, or null for no cap (PG-02.1).
pub const PLAYGROUND_TABLE_CAP_KEY: &str = "playground_table_cap";

/// The highest cap an admin may set (PG-02.1).
const HIGHEST_PLAYGROUND_TABLE_CAP: u32 = 10_000;

/// Whether snapshots past their date expire (PG-05.1).
pub const SNAPSHOT_EXPIRY_KEY: &str = "snapshot_expiry";

/// Whether `/v1` answers programs with an API token (AP-10.8).
pub const API_OPEN_KEY: &str = "api_open";

/// The most requests to `/v1` within a minute for one token or one client address, or null for no limit
/// (AP-10.3).
pub const API_REQUESTS_PER_MINUTE_KEY: &str = "api_requests_per_minute";

/// The highest limit an admin may set (AP-10.3).
const HIGHEST_API_REQUESTS_PER_MINUTE: u32 = 100_000;

/// Whether `/mcp` makes links of schemas for programs without an API token (MC-02.5).
pub const MCP_ANONYMOUS_KEY: &str = "mcp_anonymous";

/// How the server checks for a newer release (SV-08.1): `off`, `manual` or `daily`.
pub const UPDATE_CHECK_KEY: &str = "update_check";

/// How many days the audit log keeps an event (SV-12.6).
pub const AUDIT_DAYS_KEY: &str = "audit_days";

/// How long a new instance keeps an event.
const DEFAULT_AUDIT_DAYS: u32 = 365;

/// The fewest and the most days an admin may set (SV-12.6).
const AUDIT_DAYS_RANGE: RangeInclusive<u32> = 30..=3650;

/// The code a key that names no instance setting answers with (SV-05.3).
pub const UNKNOWN_SETTING_CODE: &str = "unknown_setting";

/// One instance setting: its key in the API and the database, its value on a new instance, and the
/// check a value must pass before it is saved.
pub struct SettingDefinition {
    /// The key, `sign_up_open` for example.
    pub key: &'static str,
    /// The value a new instance answers with, and the one read when no row is stored.
    pub default_value: fn() -> Value,
    /// Checks a new value; the field error names this key.
    pub check: fn(&Value) -> Result<(), FieldError>,
    /// Whether the audit log may show the value. `false` for a secret, a name or an address, and
    /// whenever in doubt: the log then says only that it changed (SV-12.3).
    pub shows_value_in_log: bool,
}

/// Every instance setting, in the order `GET /api/instance/settings` lists them.
pub const INSTANCE_SETTINGS: &[SettingDefinition] = &[
    SettingDefinition {
        key: SIGN_UP_OPEN_KEY,
        default_value: sign_up_open_default,
        check: check_sign_up_open,
        shows_value_in_log: true,
    },
    SettingDefinition {
        key: INVITATIONS_CREATE_ACCOUNTS_KEY,
        default_value: invitations_create_accounts_default,
        check: check_invitations_create_accounts,
        shows_value_in_log: true,
    },
    SettingDefinition {
        key: PLAYGROUND_OPEN_KEY,
        default_value: playground_open_default,
        check: check_playground_open,
        shows_value_in_log: true,
    },
    SettingDefinition {
        key: PLAYGROUND_TABLE_CAP_KEY,
        default_value: playground_table_cap_default,
        check: check_playground_table_cap,
        shows_value_in_log: true,
    },
    SettingDefinition {
        key: SNAPSHOT_EXPIRY_KEY,
        default_value: snapshot_expiry_default,
        check: check_snapshot_expiry,
        shows_value_in_log: true,
    },
    SettingDefinition {
        key: API_OPEN_KEY,
        default_value: api_open_default,
        check: check_api_open,
        shows_value_in_log: true,
    },
    SettingDefinition {
        key: API_REQUESTS_PER_MINUTE_KEY,
        default_value: api_requests_per_minute_default,
        check: check_api_requests_per_minute,
        shows_value_in_log: true,
    },
    SettingDefinition {
        key: MCP_ANONYMOUS_KEY,
        default_value: mcp_anonymous_default,
        check: check_mcp_anonymous,
        shows_value_in_log: true,
    },
    SettingDefinition {
        key: UPDATE_CHECK_KEY,
        default_value: update_check_default,
        check: check_update_check,
        shows_value_in_log: true,
    },
    SettingDefinition {
        key: AUDIT_DAYS_KEY,
        default_value: audit_days_default,
        check: check_audit_days,
        shows_value_in_log: true,
    },
];

/// The definition of the setting with this key, `None` for a key no setting has.
pub fn setting_definition(key: &str) -> Option<&'static SettingDefinition> {
    INSTANCE_SETTINGS
        .iter()
        .find(|definition| definition.key == key)
}

/// The field error for a key no instance setting has (SV-05.3).
pub fn unknown_setting_error(key: &str) -> FieldError {
    FieldError {
        field: Cow::Owned(key.to_owned()),
        code: UNKNOWN_SETTING_CODE,
        message: "This instance has no setting with this name.",
    }
}

/// How the server checks for a newer release (SV-08.1).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum UpdateCheckMode {
    /// The server never asks for the newest release (the default).
    Off,
    /// The server asks only when the admin presses the button.
    Manual,
    /// The server asks once a day.
    Daily,
}

impl UpdateCheckMode {
    /// Every mode, in the order the settings page lists them.
    pub const ALL: [Self; 3] = [Self::Off, Self::Manual, Self::Daily];

    /// The mode's name in the API and the database.
    pub fn name(self) -> &'static str {
        match self {
            Self::Off => "off",
            Self::Manual => "manual",
            Self::Daily => "daily",
        }
    }

    /// The mode with this name, `None` for a name no mode has.
    pub fn from_name(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|mode| mode.name() == name)
    }
}

/// The instance settings as other features read them, each one its stored value or its default.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct InstanceSettings {
    /// Whether visitors may create an account (SV-05.6).
    pub sign_up_open: bool,
    /// Whether an invited person may create an account while visitors may not (TM-01.5).
    pub invitations_create_accounts: bool,
    /// Whether `/draw` is open to everyone (PG-01.5).
    pub playground_open: bool,
    /// The most tables a playground diagram may have, `None` for no cap (PG-02.1).
    pub playground_table_cap: Option<u32>,
    /// Whether snapshots past their date expire (PG-05).
    pub snapshot_expiry: bool,
    /// Whether `/v1` answers programs with an API token (AP-10.8).
    pub api_open: bool,
    /// The most requests to `/v1` within a minute for one token or one client address, `None` for no
    /// limit (AP-10.3).
    pub api_requests_per_minute: Option<u32>,
    /// Whether `/mcp` makes links of schemas for programs without an API token (MC-02.5).
    pub mcp_anonymous: bool,
    /// How the server checks for a newer release (SV-08).
    pub update_check: UpdateCheckMode,
    /// How many days the audit log keeps an event (SV-12.6).
    pub audit_days: u32,
}

impl InstanceSettings {
    /// Whether a person with an invitation may create an account (TM-01.5).
    pub fn is_invited_sign_up_open(&self) -> bool {
        self.sign_up_open || self.invitations_create_accounts
    }

    /// The settings from every key's value, as [`setting_values`] answers them.
    pub fn from_values(values: &Map<String, Value>) -> Self {
        Self {
            sign_up_open: values
                .get(SIGN_UP_OPEN_KEY)
                .and_then(Value::as_bool)
                .unwrap_or(false),
            invitations_create_accounts: values
                .get(INVITATIONS_CREATE_ACCOUNTS_KEY)
                .and_then(Value::as_bool)
                .unwrap_or(true),
            playground_open: values
                .get(PLAYGROUND_OPEN_KEY)
                .and_then(Value::as_bool)
                .unwrap_or(true),
            playground_table_cap: values.get(PLAYGROUND_TABLE_CAP_KEY).and_then(table_cap_of),
            snapshot_expiry: values
                .get(SNAPSHOT_EXPIRY_KEY)
                .and_then(Value::as_bool)
                .unwrap_or(false),
            api_open: values
                .get(API_OPEN_KEY)
                .and_then(Value::as_bool)
                .unwrap_or(true),
            api_requests_per_minute: values
                .get(API_REQUESTS_PER_MINUTE_KEY)
                .and_then(requests_per_minute_of),
            mcp_anonymous: values
                .get(MCP_ANONYMOUS_KEY)
                .and_then(Value::as_bool)
                .unwrap_or(false),
            update_check: values
                .get(UPDATE_CHECK_KEY)
                .and_then(Value::as_str)
                .and_then(UpdateCheckMode::from_name)
                .unwrap_or(UpdateCheckMode::Off),
            audit_days: values
                .get(AUDIT_DAYS_KEY)
                .and_then(audit_days_of)
                .unwrap_or(DEFAULT_AUDIT_DAYS),
        }
    }
}

/// Every instance setting with its value, from the stored rows (key and value as JSON text): a
/// key with no row, or a stored value that no longer passes its check, reads its default; a
/// stored key no setting has (left by a newer version) is left out.
pub fn setting_values(stored_rows: &[(String, String)]) -> Map<String, Value> {
    INSTANCE_SETTINGS
        .iter()
        .map(|definition| {
            let stored_value = stored_rows
                .iter()
                .find(|(key, _)| key == definition.key)
                .and_then(|(_, value_text)| serde_json::from_str::<Value>(value_text).ok())
                .filter(|value| (definition.check)(value).is_ok());
            let value = stored_value.unwrap_or_else(definition.default_value);
            (definition.key.to_owned(), value)
        })
        .collect()
}

/// The settings these new values, already checked, change when the rows are stored, for the audit
/// log. A key without a row changes from its default.
pub fn setting_changes(
    stored_rows: &[(String, String)],
    new_values: &Map<String, Value>,
) -> Vec<SettingChange> {
    let old_values = setting_values(stored_rows);
    INSTANCE_SETTINGS
        .iter()
        .filter_map(|definition| {
            let old_value = old_values.get(definition.key)?;
            let new_value = new_values.get(definition.key)?;
            if old_value == new_value {
                return None;
            }
            let details = if definition.shows_value_in_log {
                AuditDetails::setting_value(old_value.clone(), new_value.clone())
            } else {
                AuditDetails::none()
            };
            Some(SettingChange {
                key: definition.key.to_owned(),
                details,
            })
        })
        .collect()
}

fn sign_up_open_default() -> Value {
    Value::Bool(false)
}

fn check_sign_up_open(value: &Value) -> Result<(), FieldError> {
    check_boolean(SIGN_UP_OPEN_KEY, value)
}

fn invitations_create_accounts_default() -> Value {
    Value::Bool(true)
}

fn check_invitations_create_accounts(value: &Value) -> Result<(), FieldError> {
    check_boolean(INVITATIONS_CREATE_ACCOUNTS_KEY, value)
}

fn playground_open_default() -> Value {
    Value::Bool(true)
}

fn check_playground_open(value: &Value) -> Result<(), FieldError> {
    check_boolean(PLAYGROUND_OPEN_KEY, value)
}

fn playground_table_cap_default() -> Value {
    Value::Null
}

fn check_playground_table_cap(value: &Value) -> Result<(), FieldError> {
    if value.is_null() || table_cap_of(value).is_some() {
        return Ok(());
    }
    Err(FieldError {
        field: Cow::Borrowed(PLAYGROUND_TABLE_CAP_KEY),
        code: "playground_table_cap_invalid",
        message: "Give a whole number from 1 to 10000, or nothing for no limit.",
    })
}

/// The cap a value gives, `None` when it is not a whole number from 1 to 10000.
fn table_cap_of(value: &Value) -> Option<u32> {
    value
        .as_u64()
        .and_then(|table_count| u32::try_from(table_count).ok())
        .filter(|table_count| (1..=HIGHEST_PLAYGROUND_TABLE_CAP).contains(table_count))
}

fn snapshot_expiry_default() -> Value {
    Value::Bool(false)
}

fn check_snapshot_expiry(value: &Value) -> Result<(), FieldError> {
    check_boolean(SNAPSHOT_EXPIRY_KEY, value)
}

fn api_open_default() -> Value {
    Value::Bool(true)
}

fn check_api_open(value: &Value) -> Result<(), FieldError> {
    check_boolean(API_OPEN_KEY, value)
}

fn api_requests_per_minute_default() -> Value {
    Value::Null
}

fn check_api_requests_per_minute(value: &Value) -> Result<(), FieldError> {
    if value.is_null() || requests_per_minute_of(value).is_some() {
        return Ok(());
    }
    Err(FieldError {
        field: Cow::Borrowed(API_REQUESTS_PER_MINUTE_KEY),
        code: "api_requests_per_minute_invalid",
        message: "Give a whole number from 1 to 100000, or nothing for no limit.",
    })
}

/// The limit a value gives, `None` when it is not a whole number from 1 to 100000.
fn requests_per_minute_of(value: &Value) -> Option<u32> {
    value
        .as_u64()
        .and_then(|request_count| u32::try_from(request_count).ok())
        .filter(|request_count| (1..=HIGHEST_API_REQUESTS_PER_MINUTE).contains(request_count))
}

fn mcp_anonymous_default() -> Value {
    Value::Bool(false)
}

fn check_mcp_anonymous(value: &Value) -> Result<(), FieldError> {
    check_boolean(MCP_ANONYMOUS_KEY, value)
}

fn check_boolean(key: &'static str, value: &Value) -> Result<(), FieldError> {
    if value.is_boolean() {
        return Ok(());
    }
    Err(FieldError {
        field: Cow::Borrowed(key),
        code: "setting_boolean_required",
        message: "Give true or false.",
    })
}

fn update_check_default() -> Value {
    Value::String(UpdateCheckMode::Off.name().to_owned())
}

fn check_update_check(value: &Value) -> Result<(), FieldError> {
    if value
        .as_str()
        .and_then(UpdateCheckMode::from_name)
        .is_some()
    {
        return Ok(());
    }
    Err(FieldError {
        field: Cow::Borrowed(UPDATE_CHECK_KEY),
        code: "update_check_invalid",
        message: "Choose off, manual or daily.",
    })
}

fn audit_days_default() -> Value {
    Value::from(DEFAULT_AUDIT_DAYS)
}

fn check_audit_days(value: &Value) -> Result<(), FieldError> {
    if audit_days_of(value).is_some() {
        return Ok(());
    }
    Err(FieldError {
        field: Cow::Borrowed(AUDIT_DAYS_KEY),
        code: "audit_days_invalid",
        message: "Give a whole number of days from 30 to 3650.",
    })
}

/// The days a value gives, `None` when it is not a whole number from 30 to 3650.
fn audit_days_of(value: &Value) -> Option<u32> {
    value
        .as_u64()
        .and_then(|days| u32::try_from(days).ok())
        .filter(|days| AUDIT_DAYS_RANGE.contains(days))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn a_new_instance_reads_every_default() {
        let values = setting_values(&[]);
        assert_eq!(
            Value::Object(values.clone()),
            json!({
                "sign_up_open": false,
                "invitations_create_accounts": true,
                "playground_open": true,
                "playground_table_cap": null,
                "snapshot_expiry": false,
                "api_open": true,
                "api_requests_per_minute": null,
                "mcp_anonymous": false,
                "update_check": "off",
                "audit_days": 365,
            })
        );
        assert_eq!(
            InstanceSettings::from_values(&values),
            InstanceSettings {
                sign_up_open: false,
                invitations_create_accounts: true,
                playground_open: true,
                playground_table_cap: None,
                snapshot_expiry: false,
                api_open: true,
                api_requests_per_minute: None,
                mcp_anonymous: false,
                update_check: UpdateCheckMode::Off,
                audit_days: 365,
            }
        );
    }

    #[test]
    fn stored_values_are_read_and_bad_or_unknown_ones_are_left_out() {
        let stored_rows = vec![
            ("sign_up_open".to_owned(), "true".to_owned()),
            ("update_check".to_owned(), "\"hourly\"".to_owned()),
            ("playground_table_cap".to_owned(), "0".to_owned()),
            ("audit_days".to_owned(), "29".to_owned()),
            ("retired_setting".to_owned(), "1".to_owned()),
        ];
        let values = setting_values(&stored_rows);
        assert_eq!(
            Value::Object(values),
            json!({
                "sign_up_open": true,
                "invitations_create_accounts": true,
                "playground_open": true,
                "playground_table_cap": null,
                "snapshot_expiry": false,
                "api_open": true,
                "api_requests_per_minute": null,
                "mcp_anonymous": false,
                "update_check": "off",
                "audit_days": 365,
            })
        );
    }

    // AC: SV-12.1
    #[test]
    fn sv_12_1_only_a_value_that_is_another_one_is_a_change() {
        let stored_rows = vec![("sign_up_open".to_owned(), "true".to_owned())];
        let new_values = json!({
            "sign_up_open": true,
            "playground_open": true,
            "playground_table_cap": 20,
            "update_check": "daily",
        });
        let new_values = new_values.as_object().expect("the values are an object");
        assert_eq!(
            setting_changes(&stored_rows, new_values),
            [
                SettingChange {
                    key: "playground_table_cap".to_owned(),
                    details: AuditDetails::setting_value(json!(null), json!(20)),
                },
                SettingChange {
                    key: "update_check".to_owned(),
                    details: AuditDetails::setting_value(json!("off"), json!("daily")),
                },
            ]
        );
    }

    #[test]
    fn every_mode_name_reads_back() {
        for mode in UpdateCheckMode::ALL {
            assert_eq!(UpdateCheckMode::from_name(mode.name()), Some(mode));
        }
        assert_eq!(UpdateCheckMode::from_name("hourly"), None);
    }
}
