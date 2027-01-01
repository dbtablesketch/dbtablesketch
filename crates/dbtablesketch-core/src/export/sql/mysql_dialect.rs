//! MySQL SQL (EX-02.1; `mysql-dialect.ts`; MariaDB builds on it, `mariadb_dialect.rs`): backtick
//! names, inline keys and comments, `AUTO_INCREMENT`, `UNSIGNED`, and named enums written as
//! inline `enum(...)` values.

use super::sql_dialect::{
    SetDefaultRule, SqlColumnContext, SqlDialect, array_dims_of, indexed_column_of,
};
use super::type_parameters_text;
use crate::file_format::javascript_number_text;
use crate::model::{Column, ColumnDefault, ColumnType, Dialect, Index, Table, TypeParameter};
use crate::type_catalog::{TypeFamily, find_catalog_type};

/// Defaults MySQL takes without parentheses (with an optional `(<digits>)`, in any letter case), all
/// names of the current date and time; other expressions need them, `CURRENT_DATE` and
/// `CURRENT_TIME` too (MySQL 8.4, Data Type Default Values).
const BARE_DEFAULT_EXPRESSIONS: [&str; 4] =
    ["current_timestamp", "now", "localtime", "localtimestamp"];

/// The name and the digits of an expression default that is written without parentheses: one of
/// [`BARE_DEFAULT_EXPRESSIONS`], then nothing or `(` digits `)`.
fn bare_default_expression(expression: &str) -> Option<(&str, &str)> {
    BARE_DEFAULT_EXPRESSIONS.iter().find_map(|word| {
        let (name, rest) = expression.split_at_checked(word.len())?;
        if !name.eq_ignore_ascii_case(word) {
            return None;
        }
        let digits = if rest.is_empty() {
            rest
        } else {
            rest.strip_prefix('(')?.strip_suffix(')')?
        };
        digits
            .bytes()
            .all(|byte| byte.is_ascii_digit())
            .then_some((name, digits))
    })
}

/// The current time as a default: bare in a `datetime` or `timestamp`, with as many digits of a
/// second as the column has, and in parentheses elsewhere (Automatic Initialization and Updating).
fn current_time_default(expression: &str, column_type: &ColumnType) -> Option<String> {
    let (name, digits) = bare_default_expression(expression)?;
    let params = match column_type {
        ColumnType::Named {
            name,
            params,
            array_dims: 0,
            ..
        } if name.eq_ignore_ascii_case("datetime") || name.eq_ignore_ascii_case("timestamp") => {
            params
        }
        _ => return Some(format!("({expression})")),
    };
    let column_digits = match params.first() {
        Some(TypeParameter::Number(number)) => *number,
        Some(TypeParameter::Text(text)) => text.trim().parse().unwrap_or(0.0),
        None => 0.0,
    };
    let written_digits: f64 = digits.parse().unwrap_or(0.0);
    Some(if column_digits == written_digits {
        expression.to_string()
    } else if column_digits > 0.0 {
        format!("{name}({})", javascript_number_text(column_digits))
    } else {
        format!("{name}()")
    })
}

/// The name of a column's type, as the reason of an index that is left out says it.
fn shown_type_name(column: &Column) -> String {
    match &column.column_type {
        ColumnType::Named { name, .. } => name.to_lowercase(),
        ColumnType::NamedEnum { .. } => "enum".to_string(),
    }
}

/// Why MySQL and MariaDB do not make an index, by the types of its columns.
pub(super) fn refused_by_type(index: &Index, table: &Table) -> Option<String> {
    let is_of_family = |column: &Column, family: TypeFamily| {
        matches!(&column.column_type, ColumnType::Named { name, .. }
            if find_catalog_type(Dialect::Mysql, name)
                .is_some_and(|catalog_type| catalog_type.family == family))
    };
    let json = indexed_column_of(index, table, |column| {
        array_dims_of(&column.column_type) > 0 || is_of_family(column, TypeFamily::Json)
    });
    if let Some(column) = json {
        return Some(format!(
            "is on the column {}, kept as JSON, which has no index of its own",
            column.name
        ));
    }
    let is_spatial_index = index
        .method
        .as_deref()
        .is_some_and(|method| method.eq_ignore_ascii_case("spatial"));
    let shape = indexed_column_of(index, table, |column| {
        is_of_family(column, TypeFamily::Spatial) && (!is_spatial_index || column.nullable)
    })?;
    Some(if is_spatial_index {
        format!(
            "is a spatial index on the column {}, which may be null",
            shape.name
        )
    } else {
        format!(
            "is on the column {}, a {}, which only a spatial index takes",
            shape.name,
            shown_type_name(shape)
        )
    })
}

/// A string literal. NUL and Ctrl-Z are written as `\0` and `\Z`, as mysqldump writes them: the
/// mysql client refuses a raw NUL in a statement (EX-02.2).
fn quote_mysql_text(text: &str) -> String {
    let escaped = text
        .replace('\\', "\\\\")
        .replace('\'', "''")
        .replace('\0', "\\0")
        .replace('\u{1a}', "\\Z");
    format!("'{escaped}'")
}

/// A name in backticks.
fn quote_mysql_name(name: &str) -> String {
    format!("`{}`", name.replace('`', "``"))
}

/// MySQL.
#[derive(Debug, Clone, Copy)]
pub struct MySqlDialect;

impl SqlDialect for MySqlDialect {
    fn dialects(&self) -> &'static [Dialect] {
        &[Dialect::Mysql]
    }

    fn maximum_name_length(&self) -> usize {
        64
    }

    fn quote_name(&self, name: &str) -> String {
        quote_mysql_name(name)
    }

    fn quote_text(&self, text: &str) -> String {
        quote_mysql_text(text)
    }

    fn column_type(&self, column: &Column, context: &SqlColumnContext<'_>) -> String {
        let (written, array_dims) = match &column.column_type {
            ColumnType::NamedEnum { array_dims, .. } => {
                let values: Vec<String> = context
                    .named_enum
                    .map(|named_enum| {
                        named_enum
                            .values
                            .iter()
                            .map(|value| quote_mysql_text(&value.name))
                            .collect()
                    })
                    .unwrap_or_default();
                (format!("enum({})", values.join(", ")), *array_dims)
            }
            ColumnType::Named {
                name,
                params,
                array_dims,
                values,
            } => match values {
                Some(values) => {
                    let quoted: Vec<String> =
                        values.iter().map(|value| quote_mysql_text(value)).collect();
                    (format!("{name}({})", quoted.join(", ")), *array_dims)
                }
                None => (
                    format!("{name}{}", type_parameters_text(params)),
                    *array_dims,
                ),
            },
        };
        // MySQL has no array columns; an array is kept as JSON.
        let written = if array_dims > 0 {
            "json".to_string()
        } else {
            written
        };
        if column.unsigned {
            format!("{written} UNSIGNED")
        } else {
            written
        }
    }

    fn auto_increment(&self, _column: &Column) -> Option<String> {
        Some("AUTO_INCREMENT".to_string())
    }

    fn default_value(&self, value: &ColumnDefault) -> String {
        match value {
            ColumnDefault::String { value } => quote_mysql_text(value),
            ColumnDefault::Number { value } => javascript_number_text(*value),
            ColumnDefault::Boolean { value } => {
                if *value {
                    "TRUE".to_string()
                } else {
                    "FALSE".to_string()
                }
            }
            ColumnDefault::Null => "NULL".to_string(),
            ColumnDefault::Expression { value } => {
                if bare_default_expression(value).is_some() {
                    value.clone()
                } else {
                    format!("({value})")
                }
            }
        }
    }

    fn expression_default(&self, expression: &str, column_type: &ColumnType) -> Option<String> {
        current_time_default(expression, column_type)
    }

    fn keeps_arrays_as_json(&self) -> bool {
        true
    }

    fn bytes_value(&self, digits: &str) -> String {
        if digits.is_empty() {
            "''".to_string()
        } else {
            format!("0x{digits}")
        }
    }

    fn refused_index_reason(&self, index: &Index, table: &Table) -> Option<String> {
        refused_by_type(index, table)
    }

    fn set_default_rule(&self) -> SetDefaultRule {
        SetDefaultRule::Never
    }

    fn takes_changed_foreign_keys_in_checks(&self) -> bool {
        false
    }

    // Error 3813
    fn column_checks_name_others(&self) -> bool {
        false
    }

    fn indexes_start_of_text(&self) -> bool {
        true
    }

    fn counts_only_in_keys(&self) -> bool {
        true
    }

    fn takes_plain_default(&self, column_type: &ColumnType) -> bool {
        match column_type {
            // An array is kept as JSON.
            ColumnType::Named { array_dims, .. } | ColumnType::NamedEnum { array_dims, .. }
                if *array_dims > 0 =>
            {
                false
            }
            ColumnType::NamedEnum { .. } => true,
            ColumnType::Named { name, .. } => {
                !find_catalog_type(Dialect::Mysql, name).is_some_and(|catalog_type| {
                    matches!(
                        catalog_type.family,
                        TypeFamily::Text | TypeFamily::Json | TypeFamily::Spatial
                    ) || catalog_type.name.ends_with("blob")
                })
            }
        }
    }

    fn has_enum_types(&self) -> bool {
        false
    }

    fn names_primary_keys(&self) -> bool {
        false
    }

    fn has_schemas(&self) -> bool {
        false
    }

    fn comments_inline(&self) -> bool {
        true
    }

    fn inline_index(&self, index: &Index, parts: &str) -> Option<String> {
        let name = index
            .name
            .as_deref()
            .map_or_else(String::new, |name| format!(" {}", quote_mysql_name(name)));
        let method = index.method.as_deref().map(str::to_lowercase);
        if let Some(method @ ("fulltext" | "spatial")) = method.as_deref() {
            return Some(format!("{} KEY{name} ({parts})", method.to_uppercase()));
        }
        let using = match method.as_deref() {
            Some(method @ ("btree" | "hash")) => format!(" USING {}", method.to_uppercase()),
            _ => String::new(),
        };
        let comment = if index.comment.is_empty() {
            String::new()
        } else {
            format!(" COMMENT {}", quote_mysql_text(&index.comment))
        };
        let key = if index.kind == crate::model::IndexKind::Unique {
            "UNIQUE KEY"
        } else {
            "KEY"
        };
        Some(format!("{key}{name} ({parts}){using}{comment}"))
    }

    fn create_index(&self, _index: &Index, _table_name: &str, _parts: &str) -> String {
        String::new()
    }

    fn writes_index_prefix_length(&self) -> bool {
        true
    }

    fn takes_one_unnamed_column_check(&self) -> bool {
        false
    }

    fn expression_part(&self, expression: &str) -> String {
        format!("({expression})")
    }

    fn table_options(&self, table: &Table) -> String {
        if table.comment.is_empty() {
            String::new()
        } else {
            format!(" COMMENT={}", quote_mysql_text(&table.comment))
        }
    }

    fn drop_tables(&self, table_names: &[String]) -> String {
        [
            "SET FOREIGN_KEY_CHECKS = 0;".to_string(),
            format!("DROP TABLE IF EXISTS {};", table_names.join(", ")),
            "SET FOREIGN_KEY_CHECKS = 1;".to_string(),
        ]
        .join("\n")
    }

    fn drop_type(&self, _type_name: &str) -> Option<String> {
        None
    }

    fn has_transactional_ddl(&self) -> bool {
        false
    }

    fn takes_set_null_on_required_columns(&self) -> bool {
        false
    }

    fn creates_tables_without_columns(&self) -> bool {
        false
    }

    fn takes_enums_without_values(&self) -> bool {
        false
    }

    fn takes_counters_in_checks(&self) -> bool {
        false
    }

    fn orders_foreign_keys(&self) -> bool {
        true
    }

    fn writes_datetimes_in_utc(&self) -> bool {
        true
    }
}
