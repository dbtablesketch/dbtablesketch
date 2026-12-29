//! Mentions in the text of a message (DS-09): `@{<account id>}`, so the name shown is the one the
//! account has now.

use super::service::is_uuid_v7;

/// The most people one message mentions. An id after them is text like any other.
pub const MAX_MENTION_COUNT: usize = 50;

/// How many characters of a first message the list has, as `list_threads_sql` in
/// `infrastructure/db/discussion_sql.rs` cuts it.
pub const BEGINNING_CHARACTER_COUNT: usize = 300;

/// What a mention begins with in the text.
const MENTION_START: &str = "@{";

/// How many characters an account's id has.
const ID_LENGTH: usize = 36;

/// The ids of the accounts the text mentions, each once and in their order. What only looks like a
/// mention is text.
pub fn mentioned_ids(text: &str) -> Vec<String> {
    let mut ids: Vec<String> = Vec::new();
    for after_start in text.split(MENTION_START).skip(1) {
        let Some((id, _)) = after_start.split_once('}') else {
            continue;
        };
        if is_uuid_v7(id) && !ids.iter().any(|known_id| known_id == id) {
            ids.push(id.to_owned());
            if ids.len() == MAX_MENTION_COUNT {
                break;
            }
        }
    }
    ids
}

/// The beginning of a text without a mention that the cut went through at its end.
pub fn without_cut_mention(mut beginning: String) -> String {
    if beginning.chars().count() < BEGINNING_CHARACTER_COUNT {
        return beginning;
    }
    if let Some(start) = beginning.rfind('@') {
        let rest = &beginning[start + 1..];
        let is_cut = match rest.strip_prefix('{') {
            Some(id_beginning) => {
                id_beginning.len() <= ID_LENGTH
                    && id_beginning
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
            }
            None => rest.is_empty(),
        };
        if is_cut {
            beginning.truncate(start);
        }
    }
    beginning
}

#[cfg(test)]
mod tests {
    use super::*;

    fn account_id(number: usize) -> String {
        format!("0193b8a0-0000-7000-8000-{number:012}")
    }

    fn mention(number: usize) -> String {
        format!("@{{{}}}", account_id(number))
    }

    // AC: DS-09.3
    #[test]
    fn ds_09_3_a_text_mentions_each_id_once_and_anything_else_is_text() {
        let text = format!(
            "{} and {}, @{{{}, {}?",
            mention(2),
            mention(1),
            mention(3),
            mention(2)
        );
        assert_eq!(
            mentioned_ids(&text),
            [account_id(2), account_id(1), account_id(3)]
        );
        for text in [
            "",
            "@Ada",
            "@{}",
            "@{Ada}",
            "@{deleted}",
            "@{0193b8a0-0000-7000-8000-000000000001",
            "@ {0193b8a0-0000-7000-8000-000000000001}",
            "{0193b8a0-0000-7000-8000-000000000001}",
            "@{ 0193b8a0-0000-7000-8000-000000000001}",
            // Another version, and another spelling.
            "@{0193b8a0-0000-4000-8000-000000000001}",
            "@{0193B8A0-0000-7000-8000-000000000001}",
        ] {
            assert!(mentioned_ids(text).is_empty(), "{text}");
        }
    }

    // AC: DS-09.3
    #[test]
    fn ds_09_3_a_text_mentions_at_most_50_people() {
        let text: String = (0..=MAX_MENTION_COUNT).map(mention).collect();
        let ids = mentioned_ids(&text);
        assert_eq!(ids.len(), MAX_MENTION_COUNT);
        assert!(!ids.contains(&account_id(MAX_MENTION_COUNT)));
    }

    // AC: DS-09.1
    #[test]
    fn ds_09_1_a_beginning_ends_with_no_part_of_a_mention() {
        let mention = mention(1);
        for kept_length in 1..mention.len() {
            let words = "a".repeat(BEGINNING_CHARACTER_COUNT - kept_length);
            let beginning = format!("{words}{}", &mention[..kept_length]);
            assert_eq!(without_cut_mention(beginning), words, "{kept_length}");
        }
        let words = "a".repeat(BEGINNING_CHARACTER_COUNT - mention.len());
        let whole_mention = format!("{words}{mention}");
        assert_eq!(without_cut_mention(whole_mention.clone()), whole_mention);
        // Not at the end of a cut text, or no beginning of a mention.
        for text in [
            "@{0193".to_owned(),
            "\u{1f600}".repeat(BEGINNING_CHARACTER_COUNT),
            format!("{}@Ada", "a".repeat(BEGINNING_CHARACTER_COUNT - 4)),
            format!("{}@{{a b", "a".repeat(BEGINNING_CHARACTER_COUNT - 5)),
        ] {
            assert_eq!(without_cut_mention(text.clone()), text);
        }
    }
}
