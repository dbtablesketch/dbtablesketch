//! How sample values are written where a database reads them otherwise than the one they were made
//! in (DR-08.7; `sample-values.ts` in the TypeScript core): arrays as JSON, times with an offset,
//! and bytes.

use crate::model::{Column, ColumnType, Dialect};
use crate::type_catalog::{TypeFamily, find_catalog_type};

fn is_pairs_of_digits(digits: &str) -> bool {
    digits.len().is_multiple_of(2) && digits.bytes().all(|byte| byte.is_ascii_hexdigit())
}

/// The text without its first letters, in any letter case.
fn without_start<'text>(text: &'text str, start: &str) -> Option<&'text str> {
    let (found, rest) = text.split_at_checked(start.len())?;
    found.eq_ignore_ascii_case(start).then_some(rest)
}

/// The hexadecimal digits of bytes as PostgreSQL writes them in a text, `\x00ff`.
pub(super) fn bytes_in_text(text: &str) -> Option<&str> {
    without_start(text, "\\x").filter(|digits| is_pairs_of_digits(digits))
}

/// The hexadecimal digits of bytes as an expression: `0x00ff` or `X'00ff'`.
pub(super) fn bytes_in_expression(expression: &str) -> Option<&str> {
    let expression = expression.trim();
    let digits = match without_start(expression, "0x") {
        Some(digits) => Some(digits).filter(|digits| !digits.is_empty()),
        None => without_start(expression, "x'").and_then(|rest| rest.strip_suffix('\'')),
    };
    digits.filter(|digits| is_pairs_of_digits(digits))
}

/// Whether the column holds bytes.
pub(super) fn holds_bytes(dialect: Dialect, column: &Column) -> bool {
    matches!(&column.column_type, ColumnType::Named { name, array_dims: 0, .. }
        if !name.to_ascii_lowercase().contains("bit")
            && find_catalog_type(dialect, name)
                .is_some_and(|catalog_type| catalog_type.family == TypeFamily::Binary))
}

/// Whether a word is a number as JSON writes it.
fn is_json_number(word: &str) -> bool {
    let digits = word.strip_prefix('-').unwrap_or(word);
    let (whole, decimals) = match digits.split_once('.') {
        Some((whole, decimals)) => (whole, Some(decimals)),
        None => (digits, None),
    };
    let are_digits =
        |text: &str| !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit());
    are_digits(whole)
        && (whole == "0" || !whole.starts_with('0'))
        && decimals.is_none_or(are_digits)
}

/// Writes the list at the start of PostgreSQL's text of an array (`{1,"two words",{3}}`) as JSON,
/// and gives the text after it.
fn write_list<'text>(text: &'text str, json: &mut String) -> Option<&'text str> {
    let mut rest = text.strip_prefix('{')?;
    json.push('[');
    if let Some(after) = rest.strip_prefix('}') {
        json.push(']');
        return Some(after);
    }
    loop {
        rest = write_entry(rest, json)?;
        if let Some(after) = rest.strip_prefix('}') {
            json.push(']');
            return Some(after);
        }
        rest = rest.strip_prefix(',')?;
        json.push_str(", ");
    }
}

fn write_json_text(text: &str, json: &mut String) {
    json.push_str(&serde_json::Value::from(text).to_string());
}

fn write_entry<'text>(text: &'text str, json: &mut String) -> Option<&'text str> {
    if text.starts_with('{') {
        return write_list(text, json);
    }
    if let Some(inner) = text.strip_prefix('"') {
        let mut entry = String::new();
        let mut letters = inner.char_indices();
        while let Some((position, letter)) = letters.next() {
            match letter {
                '"' => {
                    write_json_text(&entry, json);
                    return Some(&inner[position + 1..]);
                }
                '\\' => entry.push(letters.next()?.1),
                _ => entry.push(letter),
            }
        }
        return None;
    }
    let end = text.find(['{', '}', ',', '"', '\\']).unwrap_or(text.len());
    if end == 0 {
        return None;
    }
    let word = text[..end].trim();
    if word.eq_ignore_ascii_case("null") {
        json.push_str("null");
    } else if is_json_number(word) {
        json.push_str(word);
    } else {
        write_json_text(word, json);
    }
    Some(&text[end..])
}

/// An array as JSON, or the text itself when it is not PostgreSQL's text of one.
pub(super) fn array_as_json(text: &str) -> String {
    let mut json = String::new();
    match write_list(text.trim(), &mut json) {
        Some("") => json,
        _ => text.to_string(),
    }
}

/// Whether the text has digits where the pattern has `0`, and the pattern's own signs elsewhere.
fn has_form(text: &str, pattern: &str) -> bool {
    text.len() == pattern.len()
        && text.bytes().zip(pattern.bytes()).all(|(byte, wanted)| {
            if wanted == b'0' {
                byte.is_ascii_digit()
            } else {
                byte == wanted
            }
        })
}

/// A time whose offset has hours and minutes after a blank, as SQL Server reads it.
pub(super) fn time_with_whole_offset(text: &str) -> String {
    written_offset(text).unwrap_or_else(|| text.to_string())
}

fn written_offset(text: &str) -> Option<String> {
    // The signs in the date are no offset.
    let sign_position = text.get(10..)?.rfind(['+', '-'])? + 10;
    let (time, offset) = text.split_at(sign_position);
    let time = time.strip_suffix(' ').unwrap_or(time);
    let (moment, seconds) = time.split_at_checked(16)?;
    let is_moment = has_form(moment, "0000-00-00 00:00") || has_form(moment, "0000-00-00T00:00");
    let is_seconds = seconds.is_empty()
        || seconds
            .split_at_checked(3)
            .is_some_and(|(whole, decimals)| {
                has_form(whole, ":00")
                    && (decimals.is_empty()
                        || decimals.strip_prefix('.').is_some_and(|digits| {
                            !digits.is_empty() && digits.bytes().all(|byte| byte.is_ascii_digit())
                        }))
            });
    let (sign, digits) = offset.split_at(1);
    let (hours, minutes) = digits.split_at_checked(2)?;
    let minutes = minutes.strip_prefix(':').unwrap_or(minutes);
    let is_offset = has_form(hours, "00") && (minutes.is_empty() || has_form(minutes, "00"));
    (is_moment && is_seconds && is_offset).then(|| {
        let minutes = if minutes.is_empty() { "00" } else { minutes };
        format!("{time} {sign}{hours}:{minutes}")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The cases of `sample-values.test.ts`.
    // AC: DR-08.7
    #[test]
    fn an_array_is_a_list_of_json() {
        for (text, json) in [
            ("{}", "[]"),
            ("{open}", r#"["open"]"#),
            (r#"{new,"it's, \"late\""}"#, r#"["new", "it's, \"late\""]"#),
            ("{1,-2.50,NULL}", "[1, -2.50, null]"),
            ("{{1,2},{3,4}}", "[[1, 2], [3, 4]]"),
            ("{007}", r#"["007"]"#),
            ("{1,", "{1,"),
            (r#"["a"]"#, r#"["a"]"#),
            ("plain", "plain"),
        ] {
            assert_eq!(array_as_json(text), json);
        }
    }

    // AC: DR-08.7
    #[test]
    fn bytes_are_read_by_their_digits() {
        for (text, digits) in [
            ("\\x00ff", Some("00ff")),
            ("\\x", Some("")),
            ("\\x0", None),
            ("00ff", None),
        ] {
            assert_eq!(bytes_in_text(text), digits, "{text}");
        }
        for (expression, digits) in [
            ("0x00FF", Some("00FF")),
            ("x'00ff'", Some("00ff")),
            ("X''", Some("")),
            ("hex('a')", None),
        ] {
            assert_eq!(bytes_in_expression(expression), digits, "{expression}");
        }
    }

    // AC: DR-08.7
    #[test]
    fn sql_server_reads_an_offset_with_its_minutes() {
        for (text, written) in [
            ("2026-02-03 10:15:00+00", "2026-02-03 10:15:00 +00:00"),
            (
                "2026-02-03 10:15:00.25+05:30",
                "2026-02-03 10:15:00.25 +05:30",
            ),
            ("2026-02-03 10:15:00 -0330", "2026-02-03 10:15:00 -03:30"),
            ("2026-02-03 10:15:00", "2026-02-03 10:15:00"),
            ("2026-02-03", "2026-02-03"),
        ] {
            assert_eq!(time_with_whole_offset(text), written);
        }
    }
}
