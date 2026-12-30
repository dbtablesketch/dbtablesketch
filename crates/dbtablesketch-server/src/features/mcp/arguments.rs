//! How a tool reads the arguments of its call. The input's schema in `mcp/tools.json` says the same, and
//! the tests of each tool send the same cases to both (MC-07.4).

use std::borrow::Cow;

use rmcp::model::JsonObject;
use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::error::{AppError, FieldError};
use crate::features::api::json_body::UNKNOWN_FIELD_CODE;

/// The arguments of one call, and what is wrong with those that were read. A tool takes each one it has,
/// and [`Arguments::finish`] then refuses what is left, so that all of it is told at once.
#[derive(Debug, Default)]
pub struct Arguments {
    given: JsonObject,
    field_errors: Vec<FieldError>,
}

impl Arguments {
    /// The arguments as they were sent.
    pub fn new(given: JsonObject) -> Self {
        Self {
            given,
            field_errors: Vec::new(),
        }
    }

    /// What was sent and not taken yet, by its name. One that is `null` counts as left out.
    pub fn left(&self) -> impl Iterator<Item = (&String, &Value)> {
        self.given.iter().filter(|(_, value)| !value.is_null())
    }

    /// The argument with this name. One that is `null` counts as left out.
    pub fn take(&mut self, name: &str) -> Option<Value> {
        self.given.remove(name).filter(|value| !value.is_null())
    }

    /// An argument that may be left out, `None` then. A value that `read` finds nothing in is refused with
    /// this error, which says what the argument takes; [`Arguments::finish`] tells it.
    pub fn take_optional<Read>(
        &mut self,
        refusal: FieldError,
        read: impl FnOnce(Value) -> Option<Read>,
    ) -> Option<Read> {
        let value = self.take(&refusal.field)?;
        let found = read(value);
        if found.is_none() {
            self.field_errors.push(refusal);
        }
        found
    }

    /// An argument the tool cannot go without: left out, it is refused as a wrong one is.
    pub fn take_required<Read>(
        &mut self,
        refusal: FieldError,
        read: impl FnOnce(Value) -> Option<Read>,
    ) -> Option<Read> {
        let found = self.take(&refusal.field).and_then(read);
        if found.is_none() {
            self.field_errors.push(refusal);
        }
        found
    }

    /// One of the values that have a name in JSON, which the tool cannot go without.
    pub fn take_choice<Choice: DeserializeOwned>(&mut self, refusal: FieldError) -> Option<Choice> {
        self.take_required(refusal, |value| match value {
            // An object can stand for a choice too, as serde reads one; the schema takes a text only.
            Value::String(_) => serde_json::from_value(value).ok(),
            _ => None,
        })
    }

    /// What `/v1` has read from arguments that were taken, with what is wrong with them.
    pub fn check<Read>(&mut self, read: Result<Read, Vec<FieldError>>) -> Option<Read> {
        read.map_err(|field_errors| self.field_errors.extend(field_errors))
            .ok()
    }

    /// What the tool has read, or 422 `invalid_fields` with every argument that is wrong or unknown.
    pub fn finish<Read>(self, read: Option<Read>) -> Result<Read, AppError> {
        let Self {
            given,
            mut field_errors,
        } = self;
        field_errors.extend(given.into_iter().map(|(name, _)| FieldError {
            field: Cow::Owned(name),
            code: UNKNOWN_FIELD_CODE,
            message: "This tool has no such argument. Leave it out.",
        }));
        if !field_errors.is_empty() {
            return Err(AppError::InvalidFields(field_errors));
        }
        read.ok_or_else(|| {
            AppError::internal("a tool read an argument without saying what is wrong")
        })
    }
}
