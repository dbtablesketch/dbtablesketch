//! How the names of a diagram are written (AI-04.1): counted here for the assistant's review, so that
//! the model has nothing to guess. Only the server asks for the counts, so no WebAssembly module has them.

use std::collections::{HashMap, HashSet};

use serde::Serialize;

use crate::model::{Diagram, RelationshipKind, Table};
use crate::schema_names::shown_table_name;

/// How many names are kept as examples of what was counted together.
pub const MOST_EXAMPLES: usize = 3;

/// The longest name that is an example, in characters. A longer one is counted only.
pub const LONGEST_EXAMPLE: usize = 60;

/// A style of writing a name.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NamingStyle {
    /// Lower-case words with one underscore between two: `order_items`.
    SnakeCase,
    /// One lower-case word, which is `snake_case` and `camelCase` alike: `users`.
    OneWord,
    /// `orderItems`.
    CamelCase,
    /// `OrderItems`, and one word with a capital: `Users`.
    PascalCase,
    /// Anything else, such as `ORDER_ITEMS`, `Order_Items` and `order items`.
    Other,
}

impl NamingStyle {
    /// The style of this name.
    pub fn of(name: &str) -> Self {
        let begins_with = |is_kind: fn(char) -> bool| name.chars().next().is_some_and(is_kind);
        let has = |is_kind: fn(char) -> bool| name.chars().any(is_kind);
        let is_one_piece = !name.is_empty() && name.chars().all(char::is_alphanumeric);
        let is_lower_case_word = |word: &str| {
            !word.is_empty()
                && word
                    .chars()
                    .all(|character| character.is_lowercase() || character.is_numeric())
        };
        if begins_with(char::is_lowercase) {
            if is_lower_case_word(name) {
                return Self::OneWord;
            }
            if name.split('_').all(is_lower_case_word) {
                return Self::SnakeCase;
            }
            if is_one_piece && has(char::is_uppercase) {
                return Self::CamelCase;
            }
        } else if begins_with(char::is_uppercase) && is_one_piece && has(char::is_lowercase) {
            return Self::PascalCase;
        }
        Self::Other
    }
}

/// Names that were counted together.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct CountedNames {
    /// How many there are.
    pub count: usize,
    /// The first few of them, a column's with its table before it.
    pub examples: Vec<String>,
}

impl CountedNames {
    fn add(&mut self, shown_name: &str) {
        self.count += 1;
        if self.examples.len() < MOST_EXAMPLES && shown_name.chars().count() <= LONGEST_EXAMPLE {
            self.examples.push(shown_name.to_owned());
        }
    }
}

/// Names by their style.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct NamesByStyle {
    /// [`NamingStyle::SnakeCase`].
    pub snake_case: CountedNames,
    /// [`NamingStyle::OneWord`].
    pub one_word: CountedNames,
    /// [`NamingStyle::CamelCase`].
    pub camel_case: CountedNames,
    /// [`NamingStyle::PascalCase`].
    pub pascal_case: CountedNames,
    /// [`NamingStyle::Other`].
    pub other: CountedNames,
}

impl NamesByStyle {
    fn add(&mut self, name: &str, shown_name: &str) {
        let same_style = match NamingStyle::of(name) {
            NamingStyle::SnakeCase => &mut self.snake_case,
            NamingStyle::OneWord => &mut self.one_word,
            NamingStyle::CamelCase => &mut self.camel_case,
            NamingStyle::PascalCase => &mut self.pascal_case,
            NamingStyle::Other => &mut self.other,
        };
        same_style.add(shown_name);
    }
}

/// Foreign key columns by what they are named after.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct ForeignKeyNames {
    /// The table they refer to and `id`, in any style: `user_id`, `userId` and `UserID` for `users`.
    pub table_id: CountedNames,
    /// Anything else, such as `parent_id` and `author_id` for `users`.
    pub other: CountedNames,
}

/// How the names of a diagram are written.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct NamingStyles {
    /// The tables, without their schemas.
    pub tables: NamesByStyle,
    /// The columns, those of foreign keys among them.
    pub columns: NamesByStyle,
    /// The columns of foreign keys alone, each once.
    pub foreign_keys: NamesByStyle,
    /// The same columns by what they are named after.
    pub foreign_key_names: ForeignKeyNames,
}

/// Counts the naming styles of the diagram's tables, columns and foreign keys.
pub fn count_naming_styles(document: &Diagram) -> NamingStyles {
    let referenced_tables = referenced_tables_by_column(document);
    let mut styles = NamingStyles::default();
    for table in &document.schema.tables {
        let table_name = shown_table_name(document, table);
        styles.tables.add(&table.name, &table_name);
        for column in &table.columns {
            let shown_name = format!("{table_name}.{}", column.name);
            styles.columns.add(&column.name, &shown_name);
            let Some(tables) = referenced_tables.get(column.id.as_str()) else {
                continue;
            };
            styles.foreign_keys.add(&column.name, &shown_name);
            let is_after_table = tables
                .iter()
                .any(|referenced_table| is_table_and_id(&column.name, &referenced_table.name));
            let same_form = if is_after_table {
                &mut styles.foreign_key_names.table_id
            } else {
                &mut styles.foreign_key_names.other
            };
            same_form.add(&shown_name);
        }
    }
    styles
}

/// The tables that each foreign key column refers to. A many to many relationship has none: its columns
/// are the keys of both tables.
fn referenced_tables_by_column(document: &Diagram) -> HashMap<&str, Vec<&Table>> {
    let tables: HashMap<&str, &Table> = document
        .schema
        .tables
        .iter()
        .map(|table| (table.id.as_str(), table))
        .collect();
    let mut referenced_tables: HashMap<&str, Vec<&Table>> = HashMap::new();
    for relationship in &document.schema.relationships {
        if relationship.kind == RelationshipKind::ManyToMany {
            continue;
        }
        let referenced_table = tables.get(relationship.to.table_id.as_str()).copied();
        let column_ids: HashSet<&str> = relationship
            .from
            .column_ids
            .iter()
            .map(String::as_str)
            .collect();
        for column_id in column_ids {
            referenced_tables
                .entry(column_id)
                .or_default()
                .extend(referenced_table);
        }
    }
    referenced_tables
}

/// Whether the column is named after this table and `id`, whatever the style of either is.
fn is_table_and_id(column_name: &str, table_name: &str) -> bool {
    let without_style = |name: &str| -> String {
        name.chars()
            .filter(|character| character.is_alphanumeric())
            .flat_map(char::to_lowercase)
            .collect()
    };
    ["_id", "Id", "ID"]
        .into_iter()
        .find_map(|ending| column_name.strip_suffix(ending))
        .map(without_style)
        .is_some_and(|base_name| {
            !base_name.is_empty()
                && table_names_for(&base_name).contains(&without_style(table_name))
        })
}

/// What a table can be called whose rows are each a `base_name`: `<name>`, `<name>s`, `<name>es`, or
/// `<name>` with a final `y` as `ies`.
pub(crate) fn table_names_for(base_name: &str) -> [String; 4] {
    let with_ies = match base_name.strip_suffix('y') {
        Some(stem) => format!("{stem}ies"),
        None => base_name.to_string(),
    };
    [
        base_name.to_string(),
        format!("{base_name}s"),
        format!("{base_name}es"),
        with_ies,
    ]
}
