//! What differs between the SQL dialects the exporter writes (EX-02; `sql-dialect.ts`): quoting,
//! column types and counters, defaults, comments, where indexes go, dropping and transactions. A
//! new dialect is a new type in [`super::SQL_DIALECTS`], written against this trait.

use super::sample_values::array_as_json;
use crate::model::{
    Column, ColumnDefault, ColumnType, Dialect, Enum, Index, IndexPart, Schema, Table,
};

/// What a column's type needs beyond the column itself.
#[derive(Debug, Clone, Copy, Default)]
pub struct SqlColumnContext<'context> {
    /// The enum a column uses, when its type is a named enum.
    pub named_enum: Option<&'context Enum>,
    /// The enum's name as it is written in SQL (with its schema).
    pub enum_type_name: Option<&'context str>,
}

/// The lines that switch foreign keys off before a script and on after it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ForeignKeySwitch {
    /// The line before the script.
    pub off: &'static str,
    /// The line after it.
    pub on: &'static str,
}

/// The lines around a script that runs whole or not at all.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Transaction {
    /// The lines before the script.
    pub begin: &'static str,
    /// The line after it.
    pub commit: &'static str,
}

/// What a script in batches starts with, and the line that ends each batch.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Batches {
    /// The lines every script starts with.
    pub start: &'static str,
    /// The line that ends a batch.
    pub end: &'static str,
}

/// A table, or one thing in it, that a comment describes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DescribedPlace<'name> {
    /// `None` for the dialect's default schema.
    pub schema_name: Option<&'name str>,
    /// The table.
    pub table_name: &'name str,
    /// The kind of the thing in the table (`COLUMN`, `INDEX`, `CONSTRAINT`) and its name.
    pub part: Option<(&'static str, &'name str)>,
}

/// Where a foreign key may have the action `SET DEFAULT`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SetDefaultRule {
    /// Everywhere.
    Always,
    /// Where every column may be null or has a default (SQL Server).
    WithDefaults,
    /// Nowhere (MySQL and MariaDB).
    Never,
}

/// One SQL dialect the exporter writes.
pub trait SqlDialect: Sync {
    /// The diagram dialects this SQL dialect writes.
    fn dialects(&self) -> &'static [Dialect];

    /// The longest name the dialect takes; longer generated index names are shortened (IX-05).
    fn maximum_name_length(&self) -> usize;

    /// A name as an identifier, quoted where the dialect needs it.
    fn quote_name(&self, name: &str) -> String;

    /// A string literal.
    fn quote_text(&self, text: &str) -> String;

    /// The column's type with its params, arrays and attributes (`int UNSIGNED`).
    fn column_type(&self, column: &Column, context: &SqlColumnContext<'_>) -> String;

    /// What follows the type for a counting column, or `None` when the type cannot count.
    fn auto_increment(&self, column: &Column) -> Option<String>;

    /// A default value as the dialect writes it.
    fn default_value(&self, value: &ColumnDefault) -> String;

    /// An expression as a default of the type, where that depends on the type (MySQL's current
    /// time), or `None` for the one `default_value` writes.
    fn expression_default(&self, _expression: &str, _column_type: &ColumnType) -> Option<String> {
        None
    }

    /// Reads `1` and `0` as true and false in a boolean column (not PostgreSQL).
    fn reads_numbers_as_booleans(&self) -> bool {
        true
    }

    /// Keeps an array as JSON (MySQL).
    fn keeps_arrays_as_json(&self) -> bool {
        false
    }

    /// Bytes by their hexadecimal digits.
    fn bytes_value(&self, digits: &str) -> String;

    /// A text as the value of a column of bytes, where the text alone is refused (SQL Server).
    fn text_as_bytes(&self, _quoted_text: &str) -> Option<String> {
        None
    }

    /// Reads an offset only with its minutes (SQL Server).
    fn writes_whole_offsets(&self) -> bool {
        false
    }

    /// Whether a column of the type takes a default without parentheses (not MySQL's `text` and
    /// `json`).
    fn takes_plain_default(&self, _column_type: &ColumnType) -> bool {
        true
    }

    /// Writes named enums as types before the tables (PostgreSQL), or inline (MySQL).
    fn has_enum_types(&self) -> bool;

    /// Keeps the name of a composite primary key (MySQL always calls it PRIMARY).
    fn names_primary_keys(&self) -> bool;

    /// Writes schemas as `CREATE SCHEMA` before the tables.
    fn has_schemas(&self) -> bool;

    /// Column comments inside the column definition (MySQL) or as `COMMENT ON` after the table.
    fn comments_inline(&self) -> bool;

    /// An index inside `CREATE TABLE` (MySQL), or `None` when indexes are separate statements.
    fn inline_index(&self, index: &Index, parts: &str) -> Option<String>;

    /// A separate `CREATE INDEX` statement (PostgreSQL).
    fn create_index(&self, index: &Index, table_name: &str, parts: &str) -> String;

    /// Writes a column part's prefix length, `name(42)` (MySQL).
    fn writes_index_prefix_length(&self) -> bool;

    /// Takes a column's check only alone, unnamed and after the comment (MariaDB); others go in
    /// the table.
    fn takes_one_unnamed_column_check(&self) -> bool;

    /// Why the dialect cannot have an index (on an expression in MariaDB), as what follows its
    /// name: "is on an expression, which MariaDB does not index"; `None` when it can.
    fn refused_index_reason(&self, _index: &Index, _table: &Table) -> Option<String> {
        None
    }

    /// An expression index part as written in the dialect.
    fn expression_part(&self, expression: &str) -> String;

    /// Options after the closing parenthesis of `CREATE TABLE`.
    fn table_options(&self, table: &Table) -> String;

    /// Statements that drop the tables (already quoted names) so the script can run again.
    fn drop_tables(&self, table_names: &[String]) -> String;

    /// A statement that drops a type (enum) the script creates, or `None` where there are none.
    fn drop_type(&self, type_name: &str) -> Option<String>;

    /// Whether DDL can run inside a transaction (PostgreSQL), offered as `wrap_in_transaction`.
    fn has_transactional_ddl(&self) -> bool;

    /// Foreign keys as lines of their table's `CREATE TABLE` (SQLite), or as `ALTER TABLE` at the
    /// end.
    fn foreign_keys_in_table(&self) -> bool {
        false
    }

    /// What a column that is the whole primary key writes in place of its type, `NOT NULL`,
    /// counter, default and key line (SQLite's `INTEGER PRIMARY KEY`), or `None` when it is
    /// written as any other.
    fn key_in_column(&self, _column: &Column) -> Option<&'static str> {
        None
    }

    /// A unique index on columns is a `UNIQUE (...)` line of its table (SQLite).
    fn unique_keys_in_table(&self) -> bool {
        false
    }

    /// The values of an enum column become a check on it (SQLite, which has no enums).
    fn values_become_checks(&self) -> bool {
        false
    }

    /// Comments are `--` lines above what they describe (SQLite, which keeps no comments).
    fn comment_lines(&self) -> bool {
        false
    }

    /// Index names are unique in the whole database, tables included, so a taken one is numbered
    /// (SQLite).
    fn index_names_are_global(&self) -> bool {
        false
    }

    /// The lines around a script with sample rows or DROP statements that switch foreign keys off
    /// and on, outside the transaction (SQLite), or `None`.
    fn foreign_key_switch(&self) -> Option<ForeignKeySwitch> {
        None
    }

    /// The lines that start and end a transaction.
    fn transaction(&self) -> Transaction {
        Transaction {
            begin: "BEGIN;",
            commit: "COMMIT;",
        }
    }

    /// For scripts that clients send in batches (SQL Server): the lines every script starts with,
    /// and the line that ends a batch, which follows the DROP statements and the script; or `None`.
    fn batches(&self) -> Option<Batches> {
        None
    }

    /// Makes a schema, or, when `is_repeatable`, only one that is not there yet.
    fn create_schema(&self, schema: &Schema, _is_repeatable: bool) -> String {
        format!(
            "CREATE SCHEMA IF NOT EXISTS {};",
            self.quote_name(&schema.name)
        )
    }

    /// Comments are statements of the dialect's own, which `describe` gives, instead of
    /// `COMMENT ON` (SQL Server).
    fn has_descriptions(&self) -> bool {
        false
    }

    /// The statement for the comment of a table, or of the column, index or constraint in it.
    fn describe(&self, _place: &DescribedPlace<'_>, _comment: &str) -> String {
        String::new()
    }

    /// Writes `NULL` as well as `NOT NULL`, and both after the counter (SQL Server).
    fn writes_null_after_counter(&self) -> bool {
        false
    }

    /// A unique key takes one row with null (SQL Server) instead of any number, so a key over a
    /// column that may be null is a unique index of the rows without nulls.
    fn unique_keys_take_one_null(&self) -> bool {
        false
    }

    /// Keeps the order of a primary key's columns, `DESC` (SQL Server).
    fn orders_primary_keys(&self) -> bool {
        false
    }

    /// Has the action `RESTRICT`; SQL Server has only `NO ACTION`, which does the same there.
    fn has_restrict(&self) -> bool {
        true
    }

    /// The lines before and after rows that bring values for the table's counter (SQL Server), or
    /// `None`.
    fn counter_switch(&self, _table_name: &str) -> Option<(String, String)> {
        None
    }

    /// The most rows one `INSERT` takes (1,000 in SQL Server), or `None`.
    fn maximum_insert_rows(&self) -> Option<usize> {
        None
    }

    /// A foreign key may set null a column that is never null, which fails later (not in MySQL).
    fn takes_set_null_on_required_columns(&self) -> bool {
        true
    }

    /// Where a foreign key may have the action `SET DEFAULT`.
    fn set_default_rule(&self) -> SetDefaultRule {
        SetDefaultRule::Always
    }

    /// A change may reach a table by several foreign keys, or come back to it (not in SQL
    /// Server).
    fn takes_several_cascade_paths(&self) -> bool {
        true
    }

    /// A check may name a column that a foreign key changes (not in MySQL and MariaDB).
    fn takes_changed_foreign_keys_in_checks(&self) -> bool {
        true
    }

    /// Indexes a long text only by its first letters, so an index without a length gets one
    /// (MySQL).
    fn indexes_start_of_text(&self) -> bool {
        false
    }

    /// An enum may have no values yet (not in MySQL).
    fn takes_enums_without_values(&self) -> bool {
        true
    }

    /// Creates a table without columns (PostgreSQL); one that is refused is left out.
    fn creates_tables_without_columns(&self) -> bool {
        true
    }

    /// A column counts only where a key starts with it (MySQL).
    fn counts_only_in_keys(&self) -> bool {
        false
    }

    /// Only one column of a table may count, and a second one is written without its counter.
    fn counts_one_column(&self) -> bool {
        false
    }

    /// A check may name a column that counts (not in MySQL and MariaDB).
    fn takes_counters_in_checks(&self) -> bool {
        true
    }

    /// A foreign key over several columns names them in the order of the key it points to (MySQL
    /// and MariaDB, whose index has to start with them in that order, and SQL Server).
    fn orders_foreign_keys(&self) -> bool {
        false
    }

    /// A `datetime` keeps no offset, so a sample time with one is written in UTC without it
    /// (not PostgreSQL).
    fn writes_datetimes_in_utc(&self) -> bool {
        false
    }

    /// Takes one check in a column's definition, the check of its values too (SQL Server).
    fn takes_one_column_check(&self) -> bool {
        false
    }

    /// Takes a check that names another column in a column's definition (not MySQL and SQL
    /// Server).
    fn column_checks_name_others(&self) -> bool {
        true
    }
}

/// A column's default as the dialect takes it for the column's type.
pub fn written_default(
    value: &ColumnDefault,
    column_type: &ColumnType,
    sql: &dyn SqlDialect,
) -> String {
    let fitted = fitted_default(value, column_type, sql);
    let value = fitted.as_ref().unwrap_or(value);
    if let ColumnDefault::Expression { value } = value
        && let Some(written) = sql.expression_default(value, column_type)
    {
        return written;
    }
    let written = sql.default_value(value);
    let is_plain = matches!(value, ColumnDefault::Null)
        || written.starts_with('(')
        || sql.takes_plain_default(column_type);
    if is_plain {
        written
    } else {
        format!("({written})")
    }
}

/// Whether the type is a boolean by one of its names.
pub(super) fn is_boolean_type(column_type: &ColumnType) -> bool {
    matches!(column_type, ColumnType::Named { name, array_dims: 0, .. }
        if name.eq_ignore_ascii_case("bool") || name.eq_ignore_ascii_case("boolean"))
}

/// The value as the type holds it in this dialect, when that is another one.
fn fitted_default(
    value: &ColumnDefault,
    column_type: &ColumnType,
    sql: &dyn SqlDialect,
) -> Option<ColumnDefault> {
    match value {
        ColumnDefault::Number { value }
            if !sql.reads_numbers_as_booleans()
                && is_boolean_type(column_type)
                && (*value == 0.0 || *value == 1.0) =>
        {
            Some(ColumnDefault::Boolean {
                value: *value == 1.0,
            })
        }
        ColumnDefault::String { value }
            if sql.keeps_arrays_as_json() && array_dims_of(column_type) > 0 =>
        {
            Some(ColumnDefault::String {
                value: array_as_json(value),
            })
        }
        _ => None,
    }
}

/// How many brackets the type has.
pub(super) fn array_dims_of(column_type: &ColumnType) -> u32 {
    match column_type {
        ColumnType::NamedEnum { array_dims, .. } | ColumnType::Named { array_dims, .. } => {
            *array_dims
        }
    }
}

/// The first column of the index whose type passes.
pub(super) fn indexed_column_of<'table>(
    index: &Index,
    table: &'table Table,
    passes: impl Fn(&Column) -> bool,
) -> Option<&'table Column> {
    index
        .parts
        .iter()
        .filter_map(|part| match part {
            IndexPart::Column { column_id, .. } => {
                table.columns.iter().find(|column| column.id == *column_id)
            }
            IndexPart::Expression { .. } => None,
        })
        .find(|column| passes(column))
}

/// Whether a part of the index is an expression.
pub fn has_expression_part(index: &Index) -> bool {
    index
        .parts
        .iter()
        .any(|part| matches!(part, IndexPart::Expression { .. }))
}
