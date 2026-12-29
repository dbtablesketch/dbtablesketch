//! How deep a statement may go before it is read. The tree sqlparser makes is as deep as the
//! brackets of the statement and as its longest chain of operators: each `+ 1` of `1 + 1 + 1` holds
//! all before it. sqlparser counts its own calls but not the length of a chain, and a tree is dropped
//! by recursion, so a long chain would overflow the stack and end the whole process, which no host can
//! catch natively (AP-10.7). Our own readers take a time that grows with the square of the depth.

use sqlparser::tokenizer::{Token, TokenWithSpan};

use super::token_reader::{closes_group, is_word_token, opens_group};

/// How many brackets may stand in each other. sqlparser stops at 50 by itself; the statements of the
/// flavors it does not parse may go as deep as a Rails schema.
const DEEPEST_BRACKETS: usize = 100;

/// How many tokens an expression may have with those around it, not counting what a comma has ended.
/// Far more than any schema has, and few enough for the stack a host gives the import.
const LONGEST_CHAIN: usize = 10_000;

/// The words that chain queries, whose lists hold commas that end no chain.
const QUERY_CHAIN_WORDS: [&str; 4] = ["UNION", "EXCEPT", "INTERSECT", "MINUS"];

/// What is open at one level of brackets.
#[derive(Default)]
struct OpenLevel {
    /// The tokens since the last comma, and the queries chained before it.
    chain_length: usize,
    /// The queries chained at this level.
    query_count: usize,
}

/// Why the statement goes too deep to be read, for its warning; `None` when it does not.
pub(super) fn depth_problem(tokens: &[TokenWithSpan]) -> Option<String> {
    let mut outer_levels: Vec<OpenLevel> = Vec::new();
    let mut outer_length = 0;
    let mut level = OpenLevel::default();
    for TokenWithSpan { token, .. } in tokens {
        if opens_group(token) {
            level.chain_length += 1;
            outer_length += level.chain_length;
            outer_levels.push(std::mem::take(&mut level));
            if outer_levels.len() > DEEPEST_BRACKETS {
                return Some(format!(
                    "it has more than {DEEPEST_BRACKETS} brackets inside each other"
                ));
            }
        } else if closes_group(token) {
            if let Some(outer_level) = outer_levels.pop() {
                level = outer_level;
                outer_length -= level.chain_length;
            }
        } else if matches!(token, Token::Comma) {
            level.chain_length = level.query_count;
        } else {
            level.chain_length += 1;
            let chains_queries = QUERY_CHAIN_WORDS
                .iter()
                .any(|word| is_word_token(token, word));
            level.query_count += usize::from(chains_queries);
        }
        if has_stack_limit() && outer_length + level.chain_length > LONGEST_CHAIN {
            return Some(format!(
                "it has an expression of more than {LONGEST_CHAIN} words and signs"
            ));
        }
    }
    None
}

/// Whether a long chain has to be refused here. A WebAssembly host starts a parse again without the
/// statement that crashed it (CR-04.7), so there only a chain that does crash it is left out.
fn has_stack_limit() -> bool {
    cfg!(not(target_arch = "wasm32"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::import::sql::{SqlFlavor, split_statements};

    fn problem_of(text: &str) -> Option<String> {
        let statement = split_statements(text, SqlFlavor::PostgreSql).remove(0);
        depth_problem(&statement.tokens)
    }

    fn table_with_default(expression: &str) -> String {
        format!("CREATE TABLE orders (id int, total int DEFAULT {expression}, note text)")
    }

    // AC: AP-10.7
    #[test]
    fn ap_10_7_brackets_deeper_than_the_limit_are_told() {
        // The table's own bracket is one of them.
        let nested = |depth: usize| {
            table_with_default(&format!("{}1{}", "(".repeat(depth), ")".repeat(depth)))
        };
        assert_eq!(problem_of(&nested(DEEPEST_BRACKETS - 1)), None);
        assert_eq!(
            problem_of(&nested(DEEPEST_BRACKETS)).as_deref(),
            Some("it has more than 100 brackets inside each other")
        );
    }

    // AC: AP-10.7
    #[test]
    fn ap_10_7_a_long_chain_is_told_and_a_long_list_is_none() {
        let chain = "1 + ".repeat(LONGEST_CHAIN / 2) + "1";
        let problem = "it has an expression of more than 10000 words and signs";
        assert_eq!(
            problem_of(&table_with_default(&chain)).as_deref(),
            Some(problem)
        );
        let dimensions = format!("CREATE TABLE orders (id int{})", "[]".repeat(LONGEST_CHAIN));
        assert_eq!(problem_of(&dimensions).as_deref(), Some(problem));

        let list = "1, ".repeat(LONGEST_CHAIN) + "1";
        assert_eq!(
            problem_of(&table_with_default(&format!("(id IN ({list}))"))),
            None
        );
        let columns = "price int DEFAULT (1 + 1), ".repeat(LONGEST_CHAIN);
        assert_eq!(
            problem_of(&format!("CREATE TABLE orders ({columns} id int)")),
            None
        );
    }

    // AC: AP-10.7
    #[test]
    fn ap_10_7_the_commas_of_chained_queries_end_no_chain() {
        let queries = "SELECT 1, 1 UNION ".repeat(LONGEST_CHAIN + 1);
        assert!(problem_of(&format!("CREATE TABLE orders AS {queries} SELECT 1, 1")).is_some());
    }

    #[test]
    fn a_bracket_that_closes_nothing_is_passed_over() {
        assert_eq!(problem_of("CREATE TABLE orders ) ) ( id int )"), None);
    }
}
