//! How a request's JSON fields are read where serde's own way is not enough.

use serde::{Deserialize, Deserializer};

/// Reads a field that may be `null` but has to be there, so that a request that forgot it is refused:
/// serde asks for one with a function of its own.
pub(crate) fn required_option<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<String>, D::Error> {
    Option::deserialize(deserializer)
}
