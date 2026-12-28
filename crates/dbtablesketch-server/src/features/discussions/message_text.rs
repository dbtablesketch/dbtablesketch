//! The rule for the text of a message (DS-10.4). The text is stored as it was typed.

use std::borrow::Cow;

use crate::error::FieldError;

/// The most characters a message may have. A character is a Unicode code point, here and in the
/// field.
pub const MESSAGE_TEXT_MAX_CHARACTERS: usize = 10_000;

/// What breaks the rule in this text, `None` when it can be stored. PostgreSQL takes no text with
/// U+0000, so neither database gets one.
pub fn text_field_error(text: &str) -> Option<FieldError> {
    let (code, message) = if text.trim().is_empty() {
        ("text_required", "Write a message.")
    } else if text.chars().count() > MESSAGE_TEXT_MAX_CHARACTERS {
        ("text_too_long", "Use at most 10,000 characters.")
    } else if text.contains('\0') {
        (
            "text_invalid",
            "The text has a character that cannot be stored (U+0000).",
        )
    } else {
        return None;
    };
    Some(FieldError {
        field: Cow::Borrowed("text"),
        code,
        message,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn code_for(text: &str) -> Option<&'static str> {
        text_field_error(text).map(|field_error| field_error.code)
    }

    // AC: DS-10.4
    #[test]
    fn ds_10_4_a_text_has_1_to_10_000_code_points_beside_white_space() {
        assert_eq!(code_for(""), Some("text_required"));
        assert_eq!(code_for(" \n\t\u{a0}"), Some("text_required"));
        assert_eq!(code_for(" a "), None);
        assert_eq!(code_for("a\0b"), Some("text_invalid"));
        // Four bytes and two UTF-16 units each, and still one character.
        let longest_text = "\u{1f600}".repeat(MESSAGE_TEXT_MAX_CHARACTERS);
        assert_eq!(code_for(&longest_text), None);
        assert_eq!(code_for(&format!("{longest_text}a")), Some("text_too_long"));
    }
}
