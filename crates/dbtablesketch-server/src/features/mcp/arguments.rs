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

    /// The argument with this name. One that is `null` counts as left out.
    pub fn take(&mut self, name: &str) -> Option<Value> {
        self.given.remove(name).filter(|value| !value.is_null())
    }

    /// One of the values that have a name in JSON. Left out, or with any other value, the argument is
    /// refused with this error, which says what it takes.
    pub fn take_choice<Choice: DeserializeOwned>(&mut self, refusal: FieldError) -> Option<Choice> {
        let choice = match self.take(&refusal.field) {
            // An object can stand for a choice too, as serde reads one; the schema takes a text only.
            Some(Value::String(name)) => serde_json::from_value(Value::String(name)).ok(),
            _ => None,
        };
        if choice.is_none() {
            self.field_errors.push(refusal);
        }
        choice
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
