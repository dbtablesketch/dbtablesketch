//! Format version 8 to 9 (2027-01-01, DM-12), as `upgrade-steps/from-8-to-9.ts`: `settings.locked`
//! says that the diagram is locked against changes. No older diagram is.

use serde_json::Value;

use crate::file_format::UpgradeStep;

/// Format version 8 to 9: `locked`, whether the diagram is locked against changes.
#[derive(Debug, Clone, Copy, Default)]
pub struct FromVersion8To9;

impl UpgradeStep for FromVersion8To9 {
    fn source_version(&self) -> u32 {
        8
    }

    fn summary(&self) -> &str {
        "settings.locked, whether the diagram is locked against changes; unlocked as before"
    }

    fn upgrade(&self, mut document: Value) -> Value {
        let settings = document.get_mut("settings").and_then(Value::as_object_mut);
        if let Some(settings) = settings {
            settings.insert("locked".to_string(), Value::from(false));
        }
        document
    }
}
