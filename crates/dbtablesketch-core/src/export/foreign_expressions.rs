//! What in an expression only other databases read (DR-08.7; `foreign-expressions.ts` in the
//! TypeScript core): a switch rewrites what it knows (`dialect_conversion/`), and a check or a
//! default with one of these would stop the script. Only what no version of the database has is
//! listed, so a person's own functions always pass.

use crate::model::{Column, ColumnType, Dialect, Enum, Table};
use crate::operations::check_expressions::{CheckReader, Token, TokenKind, is_name_of};
use crate::sqlite_reserved_words::holds_word;

const MYSQL_FAMILY: &[Dialect] = &[Dialect::Mysql, Dialect::Mariadb];

/// Functions that only these databases have, by their names.
const FUNCTIONS_OF_DATABASES: &[(&str, &[Dialect])] = &[
    (
        "clock_timestamp gen_random_uuid nextval statement_timestamp timezone \
         transaction_timestamp uuid_generate_v1 uuid_generate_v4",
        &[Dialect::Postgresql],
    ),
    (
        "now",
        &[Dialect::Postgresql, Dialect::Mysql, Dialect::Mariadb],
    ),
    ("curdate curtime utc_timestamp uuid", MYSQL_FAMILY),
    ("uuid_v4 uuid_v7", &[Dialect::Mariadb]),
    ("randomblob unixepoch", &[Dialect::Sqlite]),
    (
        "getdate getutcdate newid newsequentialid suser_sname sysdatetime sysdatetimeoffset \
         sysutcdatetime",
        &[Dialect::Sqlserver],
    ),
];

/// Operators that are words, and the databases that have them.
const OPERATOR_WORDS_OF_DATABASES: &[(&str, &[Dialect])] = &[
    ("glob", &[Dialect::Sqlite]),
    ("ilike similar", &[Dialect::Postgresql]),
    ("regexp rlike", MYSQL_FAMILY),
];

/// The databases that have the word, when it is one of the list.
fn databases_of(list: &[(&str, &'static [Dialect])], word: &str) -> Option<&'static [Dialect]> {
    list.iter()
        .find(|(words, _)| holds_word(words, word))
        .map(|(_, databases)| *databases)
}

/// Whether a value ends at the token, so what follows is an operator.
fn ends_value(token: &Token<'_>) -> bool {
    match token.kind {
        TokenKind::Symbol => token.is_symbol(")") || token.is_symbol("]"),
        TokenKind::Word => !token.is_word_of("and or not in is like between when then else"),
        _ => true,
    }
}

/// The first function or operator of the expression that the database does not have.
pub(super) fn foreign_part_of(dialect: Dialect, expression: &str) -> Option<String> {
    let tokens = CheckReader::new(dialect, "", expression).tokens;
    for (position, token) in tokens.iter().enumerate() {
        let previous = position.checked_sub(1).map(|position| &tokens[position]);
        let next = tokens.get(position + 1);
        if token.kind == TokenKind::Word {
            let is_called = next.is_some_and(|next| next.is_symbol("("));
            let is_operator = next.is_some()
                && previous.is_some_and(|previous| {
                    ends_value(previous) || previous.written.eq_ignore_ascii_case("not")
                });
            let databases = if is_called {
                databases_of(FUNCTIONS_OF_DATABASES, token.written)
            } else if is_operator {
                databases_of(OPERATOR_WORDS_OF_DATABASES, token.written)
            } else {
                None
            };
            if databases.is_some_and(|databases| !databases.contains(&dialect)) {
                return Some(if is_called {
                    format!("{}()", token.written.to_lowercase())
                } else {
                    token.written.to_uppercase()
                });
            }
        }
        if dialect != Dialect::Postgresql {
            let is_cast = token.is_symbol(":")
                && next.is_some_and(|next| next.is_symbol(":") && next.start == token.start + 1);
            if is_cast {
                return Some("::".to_string());
            }
            if token.is_symbol("~") && previous.is_some_and(ends_value) {
                return Some("~".to_string());
            }
        }
    }
    None
}

/// The values of an enum column, its own or its named enum's; none for an array.
pub(super) fn enum_values_of<'document>(
    column: &'document Column,
    enums: &'document [Enum],
) -> Vec<&'document str> {
    match &column.column_type {
        ColumnType::NamedEnum {
            enum_id,
            array_dims: 0,
        } => enums
            .iter()
            .find(|named_enum| named_enum.id == *enum_id)
            .map(|named_enum| {
                let values = named_enum.values.iter();
                values.map(|value| value.name.as_str()).collect()
            })
            .unwrap_or_default(),
        ColumnType::Named {
            name,
            array_dims: 0,
            values: Some(values),
            ..
        } if name.eq_ignore_ascii_case("enum") => values.iter().map(String::as_str).collect(),
        _ => Vec::new(),
    }
}

/// The enum column that the check compares with a text that is none of its values, and the text: a
/// database with enum types reads every such text as a value.
pub(super) fn compared_with_no_value<'table>(
    dialect: Dialect,
    table: &'table Table,
    expression: &str,
    enums: &[Enum],
) -> Option<(&'table Column, String)> {
    let reader = CheckReader::new(dialect, &table.name, expression);
    let is_comparison = |token: Option<&Token<'_>>| {
        token.is_some_and(|token| {
            ["=", "<", ">", "!"]
                .iter()
                .any(|symbol| token.is_symbol(symbol))
        })
    };
    for position in 0..reader.tokens.len() {
        let Some(name) = reader.column_name_at(position) else {
            continue;
        };
        let column = table
            .columns
            .iter()
            .find(|column| is_name_of(dialect, &name.token, &column.name));
        let Some(column) = column else {
            continue;
        };
        let values = enum_values_of(column, enums);
        if values.is_empty() {
            continue;
        }
        let mut after = position + 1;
        while is_comparison(reader.tokens.get(after)) {
            after += 1;
        }
        // One past the token before, so it is never below zero.
        let mut before = position;
        while before > 0 && is_comparison(reader.tokens.get(before - 1)) {
            before -= 1;
        }
        let compared = [
            (after > position + 1).then(|| reader.tokens.get(after)),
            (before < position && before > 0).then(|| reader.tokens.get(before - 1)),
        ];
        for token in compared.into_iter().flatten().flatten() {
            if token.kind != TokenKind::Text || !token.written.starts_with('\'') {
                continue;
            }
            let inner = token.written.get(1..token.written.len() - 1);
            let text = inner.unwrap_or_default().replace("''", "'");
            if !values.contains(&text.as_str()) {
                return Some((column, text));
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::type_catalog::catalog_functions;

    const EVERY_DIALECT: [Dialect; 5] = [
        Dialect::Postgresql,
        Dialect::Mysql,
        Dialect::Mariadb,
        Dialect::Sqlite,
        Dialect::Sqlserver,
    ];

    /// The cases of `foreign-expressions.test.ts`.
    // AC: DR-08.7
    #[test]
    fn only_what_another_database_has_is_foreign() {
        for (dialect, expression, foreign_part) in [
            (Dialect::Mysql, "label ~ '^[a-z]+$'", Some("~")),
            (Dialect::Mysql, "flags & ~1 = 0", None),
            (Dialect::Postgresql, "label ~ '^[a-z]+$'", None),
            (Dialect::Sqlserver, "'open'::text", Some("::")),
            (Dialect::Postgresql, "'open'::text", None),
            (Dialect::Sqlite, "label ILIKE 'a%'", Some("ILIKE")),
            (Dialect::Sqlite, "label GLOB 'a*'", None),
            (Dialect::Postgresql, "label NOT REGEXP 'a'", Some("REGEXP")),
            (Dialect::Mysql, "nextval('numbers')", Some("nextval()")),
            (Dialect::Postgresql, "getdate()", Some("getdate()")),
            (Dialect::Sqlserver, "getdate()", None),
            (Dialect::Sqlite, "label <> 'getdate() ~ ::'", None),
            (Dialect::Mysql, "glob > 0", None),
            (Dialect::Sqlserver, "my_own(label) > 0", None),
        ] {
            assert_eq!(
                foreign_part_of(dialect, expression).as_deref(),
                foreign_part,
                "{dialect:?}: {expression}"
            );
        }
    }

    // AC: DR-08.7
    #[test]
    fn no_function_of_a_catalog_is_foreign_to_it() {
        for dialect in EVERY_DIALECT {
            for name in catalog_functions(dialect) {
                assert_eq!(foreign_part_of(dialect, &format!("{name}()")), None);
            }
        }
    }
}
