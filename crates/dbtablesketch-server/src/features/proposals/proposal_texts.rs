//! The rules for what a proposal says about itself (PR-01.4). A character is a Unicode code point.

use std::borrow::Cow;

use serde_json::Value;

use crate::error::FieldError;

/// The most characters of a title, beside the white space around it.
pub const TITLE_MAX_CHARACTERS: usize = 80;

/// The most characters of a message.
pub const MESSAGE_MAX_CHARACTERS: usize = 2_000;

const TITLE_REQUIRED: FieldError = FieldError {
    field: Cow::Borrowed("title"),
    code: "title_required",
    message: "Give a title that says what changes.",
};

const TITLE_TOO_LONG: FieldError = FieldError {
    field: Cow::Borrowed("title"),
    code: "title_too_long",
    message: "Use at most 80 characters.",
};

const TITLE_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("title"),
    code: "title_invalid",
    message: "Give the title as a text without the character U+0000.",
};

const MESSAGE_TOO_LONG: FieldError = FieldError {
    field: Cow::Borrowed("message"),
    code: "message_too_long",
    message: "Use at most 2,000 characters.",
};

const MESSAGE_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("message"),
    code: "message_invalid",
    message: "Give the message as a text without the character U+0000, or leave it out.",
};

/// The title a program sent, trimmed. PostgreSQL takes no text with U+0000, so neither database gets one.
pub fn read_title(title: &Value) -> Result<String, FieldError> {
    let title = match title {
        Value::Null => return Err(TITLE_REQUIRED),
        Value::String(title) => title.trim(),
        _ => return Err(TITLE_INVALID),
    };
    if title.is_empty() {
        Err(TITLE_REQUIRED)
    } else if title.chars().count() > TITLE_MAX_CHARACTERS {
        Err(TITLE_TOO_LONG)
    } else if title.contains('\0') {
        Err(TITLE_INVALID)
    } else {
        Ok(title.to_owned())
    }
}

/// The message a program sent, as it was written. A blank one counts as none.
pub fn read_message(message: &Value) -> Result<Option<String>, FieldError> {
    let message = match message {
        Value::Null => return Ok(None),
        Value::String(message) => message,
        _ => return Err(MESSAGE_INVALID),
    };
    if message.chars().count() > MESSAGE_MAX_CHARACTERS {
        Err(MESSAGE_TOO_LONG)
    } else if message.contains('\0') {
        Err(MESSAGE_INVALID)
    } else {
        Ok(Some(message.clone()).filter(|message| !message.trim().is_empty()))
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    // AC: PR-01.4
    #[test]
    fn pr_01_4_a_title_has_1_to_80_characters_after_trimming() {
        // Four bytes each, and still one character.
        let longest = "\u{1f600}".repeat(TITLE_MAX_CHARACTERS);
        assert_eq!(
            read_title(&json!(" Add a column\n")),
            Ok("Add a column".to_owned())
        );
        assert_eq!(
            read_title(&json!(format!(" {longest} "))),
            Ok(longest.clone())
        );
        for (title, problem) in [
            (json!(null), TITLE_REQUIRED),
            (json!(" \n\t"), TITLE_REQUIRED),
            (json!(format!("{longest}a")), TITLE_TOO_LONG),
            (json!("a\0b"), TITLE_INVALID),
            (json!(["Add a column"]), TITLE_INVALID),
        ] {
            assert_eq!(read_title(&title), Err(problem), "{title}");
        }
    }

    // AC: PR-01.4
    #[test]
    fn pr_01_4_a_message_has_at_most_2000_characters() {
        let longest = "\u{1f600}".repeat(MESSAGE_MAX_CHARACTERS);
        assert_eq!(read_message(&json!(longest)), Ok(Some(longest.clone())));
        assert_eq!(
            read_message(&json!(" Why\n")),
            Ok(Some(" Why\n".to_owned()))
        );
        for blank in [json!(null), json!(""), json!(" \n")] {
            assert_eq!(read_message(&blank), Ok(None), "{blank}");
        }
        for (message, problem) in [
            (json!(format!("{longest}a")), MESSAGE_TOO_LONG),
            (json!("a\0b"), MESSAGE_INVALID),
            (json!(7), MESSAGE_INVALID),
        ] {
            assert_eq!(read_message(&message), Err(problem));
        }
    }
}
