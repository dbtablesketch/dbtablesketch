//! What a switch writes otherwise in the checks and the indexed expressions of a table (DR-08.7;
//! `convert-expression.ts` in the TypeScript core): names and texts in the quotes of the new
//! dialect, whether a boolean column is true, and the function that counts letters. All else is a
//! person's SQL and stays as it is; what the new dialect then does not read is left out of an
//! export, which says so (`export/foreign_expressions.rs`).

use crate::model::{Column, ColumnType, Dialect};
use crate::operations::check_expressions::{
    CheckReader, Token, TokenKind, is_mysql_family, is_name_of, name_in_quotes, write_bare_name,
};
use crate::sqlite_reserved_words::holds_word;

/// How the dialect counts the letters of a text, by the name another one has for it.
fn letter_counter_in(dialect: Dialect, written: &str) -> Option<&'static str> {
    if !holds_word("char_length character_length len length", written) {
        return None;
    }
    match dialect {
        Dialect::Sqlserver => Some("len"),
        Dialect::Sqlite => Some("length"),
        _ => written.eq_ignore_ascii_case("len").then_some("char_length"),
    }
}

fn opening_quote(dialect: Dialect) -> &'static str {
    match dialect {
        Dialect::Postgresql | Dialect::Sqlite => "\"",
        Dialect::Mysql | Dialect::Mariadb => "`",
        Dialect::Sqlserver => "[",
    }
}

/// The text that a token in quotes stands for.
fn text_of(dialect: Dialect, written: &str) -> String {
    let quote = if written.starts_with('"') { '"' } else { '\'' };
    let inner = &written[1..];
    let inner = inner.strip_suffix(quote).unwrap_or(inner);
    let mut text = String::new();
    let mut letters = inner.chars().peekable();
    while let Some(letter) = letters.next() {
        if letter == quote {
            letters.next_if_eq(&quote);
            text.push(quote);
        } else if letter == '\\' && is_mysql_family(dialect) {
            // What a backslash and a letter stand for (MySQL, String Literals). In a pattern of
            // LIKE the backslash is part of the text.
            match letters.next() {
                None => text.push('\\'),
                Some('0') => text.push('\0'),
                Some('b') => text.push('\u{8}'),
                Some('n') => text.push('\n'),
                Some('r') => text.push('\r'),
                Some('t') => text.push('\t'),
                Some('Z') => text.push('\u{1a}'),
                Some(sign @ ('%' | '_')) => {
                    text.push('\\');
                    text.push(sign);
                }
                Some(other) => text.push(other),
            }
        } else {
            text.push(letter);
        }
    }
    text
}

fn write_text(dialect: Dialect, text: &str) -> String {
    let escaped = if is_mysql_family(dialect) {
        text.replace('\\', "\\\\")
    } else {
        text.to_string()
    };
    format!("'{}'", escaped.replace('\'', "''"))
}

fn is_boolean(column: &Column) -> bool {
    matches!(&column.column_type, ColumnType::Named { name, array_dims: 0, .. }
        if holds_word("bit bool boolean", name))
}

const CONDITION_WORDS: &str = "and not or";

/// One expression on its way from a dialect to another.
struct ExpressionConversion<'text> {
    reader: CheckReader<'text>,
    /// The column that each token names.
    columns: Vec<Option<&'text Column>>,
    from: Dialect,
    to: Dialect,
}

impl<'text> ExpressionConversion<'text> {
    fn token(&self, position: Option<usize>) -> Option<&Token<'text>> {
        self.reader.tokens.get(position?)
    }

    /// Whether a condition starts or ends at the token, which is past an end when there is none.
    fn is_condition_edge(&self, position: Option<usize>, parenthesis: &str) -> bool {
        let Some(token) = self.token(position) else {
            return true;
        };
        if token.is_word_of(CONDITION_WORDS) {
            return true;
        }
        if !token.is_symbol(parenthesis) {
            return false;
        }
        // The parentheses of a function hold its arguments.
        let before_opening = self.token(position.and_then(|position| position.checked_sub(1)));
        parenthesis == ")"
            || before_opening.is_none_or(|before| {
                before.kind == TokenKind::Symbol || before.is_word_of(CONDITION_WORDS)
            })
    }

    /// Whether a boolean column alone is a condition, as everywhere but in SQL Server.
    fn is_whole_condition(&self, position: usize) -> bool {
        self.columns[position].is_some_and(is_boolean)
            && self.is_condition_edge(position.checked_sub(1), "(")
            && self.is_condition_edge(Some(position + 1), ")")
    }

    /// Whether the number is what a boolean column is compared with: `is_open = 1`.
    fn is_compared_with_boolean(&self, position: usize) -> bool {
        let mut start = position;
        while start > 0
            && ["=", "<", ">", "!"]
                .iter()
                .any(|symbol| self.reader.tokens[start - 1].is_symbol(symbol))
        {
            start -= 1;
        }
        start < position
            && start > 0
            && self.columns[start - 1].is_some_and(is_boolean)
            && self.is_condition_edge(Some(position + 1), ")")
    }

    fn converted_word(&self, token: &Token<'_>, position: usize) -> String {
        let next = self.reader.tokens.get(position + 1);
        if self.to == Dialect::Sqlserver && token.is_word_of("true") {
            return "1".to_string();
        }
        if self.to == Dialect::Sqlserver && token.is_word_of("false") {
            return "0".to_string();
        }
        // `N'...'`
        let is_national_mark = self.from == Dialect::Sqlserver
            && token.is_word_of("n")
            && next
                .is_some_and(|next| next.kind == TokenKind::Text && next.start == token.start + 1);
        if is_national_mark {
            return String::new();
        }
        next.filter(|next| next.is_symbol("("))
            .and_then(|_| letter_counter_in(self.to, token.written))
            .unwrap_or(token.written)
            .to_string()
    }

    fn converted_text(&self, token: &Token<'_>, position: usize) -> String {
        let has_own_escapes = self.from == Dialect::Postgresql
            && (token.written.starts_with('$')
                || self
                    .token(position.checked_sub(1))
                    .is_some_and(|mark| mark.is_word_of("e") && mark.start + 1 == token.start));
        if has_own_escapes {
            token.written.to_string()
        } else {
            write_text(self.to, &text_of(self.from, token.written))
        }
    }

    fn converted(&self, position: usize) -> String {
        let token = &self.reader.tokens[position];
        let to = self.to;
        if let Some(column) = self.columns[position] {
            let name = if token.kind == TokenKind::QuotedName {
                name_in_quotes(to, &column.name, opening_quote(to))
            } else {
                write_bare_name(to, &column.name)
            };
            return if to == Dialect::Sqlserver && self.is_whole_condition(position) {
                format!("{name} = 1")
            } else {
                name
            };
        }
        match token.kind {
            TokenKind::Word => self.converted_word(token, position),
            TokenKind::Text => self.converted_text(token, position),
            // SQLite reads a name in double quotes that no column has as a text.
            TokenKind::QuotedName
                if self.from == Dialect::Sqlite && token.written.starts_with('"') =>
            {
                write_text(to, &token.name())
            }
            TokenKind::QuotedName => name_in_quotes(to, &token.name(), opening_quote(to)),
            TokenKind::Number
                if to == Dialect::Postgresql
                    && matches!(token.written, "0" | "1")
                    && self.is_compared_with_boolean(position) =>
            {
                let word = if token.written == "1" {
                    "TRUE"
                } else {
                    "FALSE"
                };
                word.to_string()
            }
            TokenKind::Number | TokenKind::Symbol => token.written.to_string(),
        }
    }
}

/// The expression as the new dialect reads it; the columns have their new types already.
pub(super) fn convert_expression(
    expression: &str,
    table_name: &str,
    columns: &[Column],
    from: Dialect,
    to: Dialect,
) -> String {
    let reader = CheckReader::new(from, table_name, expression);
    let named_columns = (0..reader.tokens.len())
        .map(|position| {
            let token = reader.column_name_at(position)?.token;
            columns
                .iter()
                .find(|column| is_name_of(from, &token, &column.name))
        })
        .collect();
    let conversion = ExpressionConversion {
        reader,
        columns: named_columns,
        from,
        to,
    };
    let mut converted = String::new();
    let mut copied_to = 0;
    for (position, token) in conversion.reader.tokens.iter().enumerate() {
        converted.push_str(&expression[copied_to..token.start]);
        converted.push_str(&conversion.converted(position));
        copied_to = token.start + token.written.len();
    }
    converted.push_str(&expression[copied_to..]);
    converted
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::Path;

    use serde::Deserialize;
    use serde_json::{Value, json};

    use super::*;

    #[derive(Deserialize)]
    struct SharedExpressions {
        table: SharedTable,
        cases: Vec<SharedExpression>,
    }

    #[derive(Deserialize)]
    struct SharedTable {
        name: String,
        columns: Vec<Value>,
    }

    #[derive(Deserialize)]
    struct SharedExpression {
        from: Dialect,
        to: Dialect,
        expression: String,
        converted: String,
    }

    /// A column of the shared file with all that the cases leave out.
    fn column_of(shared: &Value) -> Column {
        serde_json::from_value(json!({
            "id": shared["name"],
            "name": shared["name"],
            "type": shared["type"],
            "nullable": false,
            "primary_key": false,
            "unique": false,
            "auto_increment": false,
            "identity": null,
            "unsigned": false,
            "default": null,
            "checks": [],
            "comment": "",
        }))
        .expect("a column")
    }

    // AC: DR-08.7
    #[test]
    fn expressions_are_converted_as_the_typescript_core_does() {
        let path = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../packages/core-protocol/fixtures/dialect-conversion/expressions.json");
        let text = fs::read_to_string(&path).expect("the shared expressions can be read");
        let SharedExpressions { table, cases } =
            serde_json::from_str(&text).expect("the shared expressions are JSON");
        let columns: Vec<Column> = table.columns.iter().map(column_of).collect();
        for SharedExpression {
            from,
            to,
            expression,
            converted,
        } in cases
        {
            assert_eq!(
                convert_expression(&expression, &table.name, &columns, from, to),
                converted,
                "{from:?} to {to:?}: {expression}"
            );
        }
    }
}
