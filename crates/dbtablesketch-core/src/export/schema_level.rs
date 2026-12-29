//! How much of a schema a text for a program or an AI assistant holds (AP-04.4): everything, or only
//! the tables, columns, relationships and enums. What the short level leaves out is said here alone.
//! Its writer gets a diagram without those things and needs no question about the level at each line.

use std::collections::BTreeMap;

use serde_json::{Map, Value};

use super::markdown_ai_exporter::primary_key_columns;
use crate::model::{
    Column, Diagram, Enum, EnumValue, Layout, Relationship, Schema, SchemaSection, Table,
};
use crate::protocol::{CoreFailure, ErrorCode};

/// How much of a schema is written.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SchemaLevel {
    /// Tables with their columns, types and keys, relationships and enums.
    Simple,
    /// Everything the schema has.
    Detailed,
}

impl SchemaLevel {
    /// The level with this name, if there is one.
    pub fn from_name(name: &str) -> Option<Self> {
        match name {
            "simple" => Some(Self::Simple),
            "detailed" => Some(Self::Detailed),
            _ => None,
        }
    }

    /// The option `level`: missing or `null` is detailed.
    pub(super) fn from_options(options: &Map<String, Value>) -> Result<Self, CoreFailure> {
        match options.get("level") {
            None | Some(Value::Null) => Ok(Self::Detailed),
            Some(level) => level.as_str().and_then(Self::from_name).ok_or_else(|| {
                CoreFailure::new(
                    ErrorCode::InvalidRequest,
                    "level must be simple or detailed",
                )
            }),
        }
    }
}

fn simple_column(column: &Column, is_primary_key: bool) -> Column {
    Column {
        id: column.id.clone(),
        name: column.name.clone(),
        column_type: column.column_type.clone(),
        nullable: column.nullable,
        primary_key: is_primary_key,
        unique: column.unique,
        auto_increment: column.auto_increment,
        identity: column.identity.clone(),
        unsigned: column.unsigned,
        default: None,
        checks: Vec::new(),
        comment: String::new(),
    }
}

/// The table without its indexes; a column of its primary index keeps the key as its own.
fn simple_table(table: &Table) -> Table {
    let primary_key = primary_key_columns(table);
    Table {
        id: table.id.clone(),
        schema_id: table.schema_id.clone(),
        name: table.name.clone(),
        alias: table.alias.clone(),
        comment: String::new(),
        color: None,
        group_id: None,
        columns: table
            .columns
            .iter()
            .map(|column| simple_column(column, primary_key.contains(column.id.as_str())))
            .collect(),
        indexes: Vec::new(),
        checks: Vec::new(),
        records: None,
    }
}

fn simple_relationship(relationship: &Relationship) -> Relationship {
    Relationship {
        color: None,
        comment: String::new(),
        ..relationship.clone()
    }
}

fn simple_enum(named_enum: &Enum) -> Enum {
    Enum {
        id: named_enum.id.clone(),
        schema_id: named_enum.schema_id.clone(),
        name: named_enum.name.clone(),
        values: named_enum
            .values
            .iter()
            .map(|value| EnumValue {
                name: value.name.clone(),
                comment: String::new(),
            })
            .collect(),
        comment: String::new(),
    }
}

/// The diagram without its description, comments, defaults, indexes, checks, groups and notes, and
/// without what no text of a schema shows: the layout, the rows and the code.
pub fn simple_diagram(diagram: &Diagram) -> Diagram {
    let schema = &diagram.schema;
    Diagram {
        format: diagram.format.clone(),
        format_version: diagram.format_version,
        id: diagram.id.clone(),
        name: diagram.name.clone(),
        description: String::new(),
        dialect: diagram.dialect,
        settings: diagram.settings.clone(),
        schema: SchemaSection {
            schemas: schema
                .schemas
                .iter()
                .map(|namespace| Schema {
                    id: namespace.id.clone(),
                    name: namespace.name.clone(),
                    comment: String::new(),
                })
                .collect(),
            enums: schema.enums.iter().map(simple_enum).collect(),
            tables: schema.tables.iter().map(simple_table).collect(),
            relationships: schema
                .relationships
                .iter()
                .map(simple_relationship)
                .collect(),
            groups: Vec::new(),
            notes: Vec::new(),
        },
        layout: Layout {
            tables: BTreeMap::new(),
            groups: BTreeMap::new(),
            notes: BTreeMap::new(),
            relationships: BTreeMap::new(),
        },
        dbml_text: None,
        meta: diagram.meta.clone(),
    }
}
