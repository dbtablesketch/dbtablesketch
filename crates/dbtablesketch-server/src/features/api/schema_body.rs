//! What a database looks like, as JSON (AP-04.1): the document's schema with names where the document
//! has ids, and without the drawing and the sample rows. The types are this answer's own and not the
//! document's, so a field added to the document does not appear here by itself (decision D3 of the
//! api-reading plan). Whatever only `detailed` has is in a type `...Details` (AP-04.4).

use std::borrow::Cow;
use std::collections::HashMap;

use axum::extract::Query;
use axum::extract::rejection::QueryRejection;
use dbtablesketch_core::export::{SchemaLevel, simple_diagram};
use dbtablesketch_core::file_format::{read_document, write_compact_json};
use dbtablesketch_core::model::{
    Check, Column, ColumnDefault, ColumnType, Diagram, Dialect, Enum, EnumValue, Group, Index,
    IndexKind, IndexPart, Note, ReferentialAction, Relationship, RelationshipEnd, RelationshipKind,
    SortOrder, Table,
};
use dbtablesketch_core::rendering::format_column_type;
use serde::{Deserialize, Serialize};

use super::dto::DataBody;
use crate::error::{AppError, FieldError};

/// The most `[]` a type's text has. The document's number has no bound, and the text of a very large
/// one would take all the memory.
const MOST_ARRAY_DIMENSIONS: u32 = 100;

const LEVEL_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("level"),
    code: "level_invalid",
    message: "Give simple or detailed.",
};

/// What a query that cannot be read at all answers with, one that gives a field twice for example.
const QUERY_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("query"),
    code: "query_invalid",
    message: "Give level once.",
};

/// The query of a schema, as it was sent.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct SchemaQuery {
    /// How much of the schema to answer.
    pub level: Option<String>,
}

impl SchemaQuery {
    /// The level a query names, `detailed` without one; 422 `invalid_fields` for another one.
    pub fn read(query: Result<Query<Self>, QueryRejection>) -> Result<SchemaLevel, AppError> {
        let Query(query) = query.map_err(|_| AppError::InvalidFields(vec![QUERY_INVALID]))?;
        match query.level.as_deref() {
            None => Ok(SchemaLevel::Detailed),
            Some(name) => SchemaLevel::from_name(name)
                .ok_or_else(|| AppError::InvalidFields(vec![LEVEL_INVALID])),
        }
    }
}

/// The answer's text for a stored document at this revision. Takes many milliseconds on a large
/// diagram, so callers run it with `tokio::task::spawn_blocking`.
pub fn schema_answer(
    document: &str,
    revision: i64,
    level: SchemaLevel,
) -> Result<String, AppError> {
    let read = read_document(document.as_bytes())
        .map_err(|_| AppError::internal("a stored document is not readable"))?;
    let diagram = match level {
        SchemaLevel::Simple => simple_diagram(&read.diagram),
        SchemaLevel::Detailed => read.diagram,
    };
    let data = SchemaNames::of(&diagram).schema_body(revision, level);
    Ok(write_compact_json(&DataBody { data }))
}

#[derive(Serialize)]
struct SchemaBody<'diagram> {
    revision: i64,
    name: &'diagram str,
    dialect: Dialect,
    tables: Vec<TableBody<'diagram>>,
    relationships: Vec<RelationshipBody<'diagram>>,
    enums: Vec<EnumBody<'diagram>>,
    #[serde(flatten)]
    details: Option<SchemaDetails<'diagram>>,
}

#[derive(Serialize)]
struct SchemaDetails<'diagram> {
    description: &'diagram str,
    groups: Vec<GroupBody<'diagram>>,
    notes: Vec<NoteBody<'diagram>>,
}

/// A table or an enum that something refers to. Two of them can have one name, and then the id says
/// which one is meant.
#[derive(Clone, Copy, Serialize)]
struct QualifiedReference<'diagram> {
    id: &'diagram str,
    schema: Option<&'diagram str>,
    name: &'diagram str,
}

/// A column or a group that something refers to.
#[derive(Clone, Copy, Serialize)]
struct NamedReference<'diagram> {
    id: &'diagram str,
    name: &'diagram str,
}

#[derive(Serialize)]
struct TableBody<'diagram> {
    #[serde(flatten)]
    table: QualifiedReference<'diagram>,
    columns: Vec<ColumnBody<'diagram>>,
    #[serde(flatten)]
    details: Option<TableDetails<'diagram>>,
}

#[derive(Serialize)]
struct TableDetails<'diagram> {
    comment: &'diagram str,
    group: Option<NamedReference<'diagram>>,
    indexes: Vec<IndexBody<'diagram>>,
    checks: Vec<CheckBody<'diagram>>,
}

#[derive(Serialize)]
struct ColumnBody<'diagram> {
    id: &'diagram str,
    name: &'diagram str,
    #[serde(rename = "type")]
    type_text: String,
    #[serde(rename = "enum")]
    named_enum: Option<QualifiedReference<'diagram>>,
    primary_key: bool,
    unique: bool,
    #[serde(flatten)]
    details: Option<ColumnDetails<'diagram>>,
}

#[derive(Serialize)]
struct ColumnDetails<'diagram> {
    nullable: bool,
    auto_increment: bool,
    identity: Option<IdentityBody>,
    default: Option<DefaultBody<'diagram>>,
    checks: Vec<CheckBody<'diagram>>,
    comment: &'diagram str,
}

#[derive(Serialize)]
struct IdentityBody {
    seed: f64,
    increment: f64,
}

#[derive(Serialize)]
struct DefaultBody<'diagram> {
    kind: &'static str,
    value: DefaultValue<'diagram>,
}

#[derive(Serialize)]
#[serde(untagged)]
enum DefaultValue<'diagram> {
    Text(&'diagram str),
    Number(f64),
    Boolean(bool),
    Null,
}

#[derive(Serialize)]
struct IndexBody<'diagram> {
    id: &'diagram str,
    name: Option<&'diagram str>,
    kind: IndexKind,
    method: Option<&'diagram str>,
    parts: Vec<IndexPartBody<'diagram>>,
    comment: &'diagram str,
}

/// A column or an expression; the other one is `null`.
#[derive(Serialize)]
struct IndexPartBody<'diagram> {
    column: Option<NamedReference<'diagram>>,
    expression: Option<&'diagram str>,
    order: SortOrder,
    length: Option<f64>,
}

#[derive(Serialize)]
struct CheckBody<'diagram> {
    id: &'diagram str,
    name: Option<&'diagram str>,
    expression: &'diagram str,
}

#[derive(Serialize)]
struct RelationshipBody<'diagram> {
    id: &'diagram str,
    name: Option<&'diagram str>,
    kind: RelationshipKind,
    from: RelationshipEndBody<'diagram>,
    to: RelationshipEndBody<'diagram>,
    on_delete: Option<ReferentialAction>,
    on_update: Option<ReferentialAction>,
    #[serde(flatten)]
    details: Option<RelationshipDetails<'diagram>>,
}

#[derive(Serialize)]
struct RelationshipEndBody<'diagram> {
    table: QualifiedReference<'diagram>,
    columns: Vec<NamedReference<'diagram>>,
}

#[derive(Serialize)]
struct RelationshipDetails<'diagram> {
    from_optional: bool,
    to_optional: bool,
    comment: &'diagram str,
}

#[derive(Serialize)]
struct EnumBody<'diagram> {
    #[serde(flatten)]
    named_enum: QualifiedReference<'diagram>,
    values: Vec<EnumValueBody<'diagram>>,
    #[serde(flatten)]
    details: Option<CommentDetails<'diagram>>,
}

#[derive(Serialize)]
struct EnumValueBody<'diagram> {
    name: &'diagram str,
    #[serde(flatten)]
    details: Option<CommentDetails<'diagram>>,
}

#[derive(Serialize)]
struct CommentDetails<'diagram> {
    comment: &'diagram str,
}

#[derive(Serialize)]
struct GroupBody<'diagram> {
    #[serde(flatten)]
    group: NamedReference<'diagram>,
    comment: &'diagram str,
}

#[derive(Serialize)]
struct NoteBody<'diagram> {
    id: &'diagram str,
    name: Option<&'diagram str>,
    content: &'diagram str,
    group: Option<NamedReference<'diagram>>,
}

/// Makes the answer of a diagram, whose objects it finds by their ids. The file format does not say
/// that an id leads to an object, so what refers to a missing one is answered without it.
struct SchemaNames<'diagram> {
    diagram: &'diagram Diagram,
    schemas: HashMap<&'diagram str, &'diagram str>,
    /// The names of the enums, as the core's type texts take them.
    enum_names: HashMap<&'diagram str, &'diagram str>,
    enums: HashMap<&'diagram str, &'diagram Enum>,
    tables: HashMap<&'diagram str, &'diagram Table>,
    /// The names of the columns by the ids of their table and their own.
    columns: HashMap<(&'diagram str, &'diagram str), &'diagram str>,
    groups: HashMap<&'diagram str, &'diagram Group>,
}

impl<'diagram> SchemaNames<'diagram> {
    fn of(diagram: &'diagram Diagram) -> Self {
        let schema = &diagram.schema;
        let columns = schema.tables.iter().flat_map(|table| {
            let table_id = table.id.as_str();
            let columns = table.columns.iter();
            columns.map(move |column| ((table_id, column.id.as_str()), column.name.as_str()))
        });
        Self {
            diagram,
            schemas: schema
                .schemas
                .iter()
                .map(|namespace| (namespace.id.as_str(), namespace.name.as_str()))
                .collect(),
            enum_names: schema
                .enums
                .iter()
                .map(|named_enum| (named_enum.id.as_str(), named_enum.name.as_str()))
                .collect(),
            enums: schema
                .enums
                .iter()
                .map(|named_enum| (named_enum.id.as_str(), named_enum))
                .collect(),
            tables: schema
                .tables
                .iter()
                .map(|table| (table.id.as_str(), table))
                .collect(),
            columns: columns.collect(),
            groups: schema
                .groups
                .iter()
                .map(|group| (group.id.as_str(), group))
                .collect(),
        }
    }

    fn schema_body(&self, revision: i64, level: SchemaLevel) -> SchemaBody<'diagram> {
        let is_detailed = level == SchemaLevel::Detailed;
        let diagram = self.diagram;
        let schema = &diagram.schema;
        SchemaBody {
            revision,
            name: &diagram.name,
            dialect: diagram.dialect,
            tables: schema
                .tables
                .iter()
                .map(|table| self.table_body(table, is_detailed))
                .collect(),
            relationships: schema
                .relationships
                .iter()
                .filter_map(|relationship| self.relationship_body(relationship, is_detailed))
                .collect(),
            enums: schema
                .enums
                .iter()
                .map(|named_enum| self.enum_body(named_enum, is_detailed))
                .collect(),
            details: is_detailed.then(|| SchemaDetails {
                description: &diagram.description,
                groups: schema
                    .groups
                    .iter()
                    .map(|group| GroupBody {
                        group: group_reference(group),
                        comment: &group.comment,
                    })
                    .collect(),
                notes: schema
                    .notes
                    .iter()
                    .map(|note| self.note_body(note))
                    .collect(),
            }),
        }
    }

    fn schema_name(&self, schema_id: Option<&String>) -> Option<&'diagram str> {
        self.schemas.get(schema_id?.as_str()).copied()
    }

    fn table_reference(&self, table: &'diagram Table) -> QualifiedReference<'diagram> {
        QualifiedReference {
            id: &table.id,
            schema: self.schema_name(table.schema_id.as_ref()),
            name: &table.name,
        }
    }

    fn enum_reference(&self, named_enum: &'diagram Enum) -> QualifiedReference<'diagram> {
        QualifiedReference {
            id: &named_enum.id,
            schema: self.schema_name(named_enum.schema_id.as_ref()),
            name: &named_enum.name,
        }
    }

    fn group(&self, group_id: Option<&String>) -> Option<NamedReference<'diagram>> {
        let group = self.groups.get(group_id?.as_str())?;
        Some(group_reference(group))
    }

    fn column(&self, table_id: &str, column_id: &'diagram str) -> Option<NamedReference<'diagram>> {
        let name = self.columns.get(&(table_id, column_id))?;
        Some(NamedReference {
            id: column_id,
            name,
        })
    }

    fn table_body(&self, table: &'diagram Table, is_detailed: bool) -> TableBody<'diagram> {
        TableBody {
            table: self.table_reference(table),
            columns: table
                .columns
                .iter()
                .map(|column| self.column_body(table, column, is_detailed))
                .collect(),
            details: is_detailed.then(|| TableDetails {
                comment: &table.comment,
                group: self.group(table.group_id.as_ref()),
                indexes: table
                    .indexes
                    .iter()
                    .map(|index| self.index_body(table, index))
                    .collect(),
                checks: check_bodies(&table.checks),
            }),
        }
    }

    fn column_body(
        &self,
        table: &Table,
        column: &'diagram Column,
        is_detailed: bool,
    ) -> ColumnBody<'diagram> {
        let named_enum = match &column.column_type {
            ColumnType::NamedEnum { enum_id, .. } => self.enums.get(enum_id.as_str()),
            ColumnType::Named { .. } => None,
        };
        ColumnBody {
            id: &column.id,
            name: &column.name,
            type_text: self.type_text(column),
            named_enum: named_enum.map(|named_enum| self.enum_reference(named_enum)),
            primary_key: column.primary_key || is_in_primary_index(table, &column.id),
            unique: column.unique,
            details: is_detailed.then(|| ColumnDetails {
                nullable: column.nullable,
                auto_increment: column.auto_increment || column.identity.is_some(),
                identity: column.identity.as_ref().map(|identity| IdentityBody {
                    seed: identity.seed,
                    increment: identity.increment,
                }),
                default: column.default.as_ref().map(default_body),
                checks: check_bodies(&column.checks),
                comment: &column.comment,
            }),
        }
    }

    /// The type as the canvas and Markdown for AI write it; only MySQL and MariaDB have `unsigned`.
    fn type_text(&self, column: &Column) -> String {
        let mut column_type = Cow::Borrowed(&column.column_type);
        let (ColumnType::NamedEnum { array_dims, .. } | ColumnType::Named { array_dims, .. }) =
            &column.column_type;
        if *array_dims > MOST_ARRAY_DIMENSIONS {
            let (ColumnType::NamedEnum { array_dims, .. } | ColumnType::Named { array_dims, .. }) =
                column_type.to_mut();
            *array_dims = MOST_ARRAY_DIMENSIONS;
        }
        let mut text = format_column_type(&column_type, &self.enum_names);
        let has_unsigned = matches!(self.diagram.dialect, Dialect::Mysql | Dialect::Mariadb);
        if column.unsigned && has_unsigned {
            text.push_str(" unsigned");
        }
        text
    }

    fn index_body(&self, table: &Table, index: &'diagram Index) -> IndexBody<'diagram> {
        IndexBody {
            id: &index.id,
            name: index.name.as_deref(),
            kind: index.kind,
            method: index.method.as_deref(),
            parts: index
                .parts
                .iter()
                .map(|part| match part {
                    IndexPart::Column {
                        column_id,
                        order,
                        length,
                    } => IndexPartBody {
                        column: self.column(&table.id, column_id),
                        expression: None,
                        order: *order,
                        length: *length,
                    },
                    IndexPart::Expression { expression, order } => IndexPartBody {
                        column: None,
                        expression: Some(expression),
                        order: *order,
                        length: None,
                    },
                })
                .collect(),
            comment: &index.comment,
        }
    }

    /// `None` when a table of it is missing, as in Markdown for AI.
    fn relationship_body(
        &self,
        relationship: &'diagram Relationship,
        is_detailed: bool,
    ) -> Option<RelationshipBody<'diagram>> {
        Some(RelationshipBody {
            id: &relationship.id,
            name: relationship.name.as_deref(),
            kind: relationship.kind,
            from: self.relationship_end(&relationship.from)?,
            to: self.relationship_end(&relationship.to)?,
            on_delete: relationship.on_delete,
            on_update: relationship.on_update,
            details: is_detailed.then_some(RelationshipDetails {
                from_optional: relationship.from_optional,
                to_optional: relationship.to_optional,
                comment: &relationship.comment,
            }),
        })
    }

    /// The columns of the two ends are pairs, so a missing one keeps its place, with its id as name.
    fn relationship_end(
        &self,
        end: &'diagram RelationshipEnd,
    ) -> Option<RelationshipEndBody<'diagram>> {
        let table = self.tables.get(end.table_id.as_str())?;
        Some(RelationshipEndBody {
            table: self.table_reference(table),
            columns: end
                .column_ids
                .iter()
                .map(|column_id| {
                    let missing = NamedReference {
                        id: column_id,
                        name: column_id,
                    };
                    self.column(&end.table_id, column_id).unwrap_or(missing)
                })
                .collect(),
        })
    }

    fn enum_body(&self, named_enum: &'diagram Enum, is_detailed: bool) -> EnumBody<'diagram> {
        let value_body = |value: &'diagram EnumValue| EnumValueBody {
            name: &value.name,
            details: comment_details(&value.comment, is_detailed),
        };
        EnumBody {
            named_enum: self.enum_reference(named_enum),
            values: named_enum.values.iter().map(value_body).collect(),
            details: comment_details(&named_enum.comment, is_detailed),
        }
    }

    fn note_body(&self, note: &'diagram Note) -> NoteBody<'diagram> {
        NoteBody {
            id: &note.id,
            name: note.name.as_deref(),
            content: &note.content,
            group: self.group(note.group_id.as_ref()),
        }
    }
}

fn group_reference(group: &Group) -> NamedReference<'_> {
    NamedReference {
        id: &group.id,
        name: &group.name,
    }
}

fn comment_details(comment: &str, is_detailed: bool) -> Option<CommentDetails<'_>> {
    is_detailed.then_some(CommentDetails { comment })
}

fn is_in_primary_index(table: &Table, own_id: &str) -> bool {
    table
        .indexes
        .iter()
        .filter(|index| index.kind == IndexKind::Primary)
        .flat_map(|index| &index.parts)
        .any(|part| matches!(part, IndexPart::Column { column_id, .. } if column_id == own_id))
}

fn check_bodies(checks: &[Check]) -> Vec<CheckBody<'_>> {
    checks
        .iter()
        .map(|check| CheckBody {
            id: &check.id,
            name: check.name.as_deref(),
            expression: &check.expression,
        })
        .collect()
}

fn default_body(default: &ColumnDefault) -> DefaultBody<'_> {
    let (kind, value) = match default {
        ColumnDefault::String { value } => ("string", DefaultValue::Text(value)),
        ColumnDefault::Number { value } => ("number", DefaultValue::Number(*value)),
        ColumnDefault::Boolean { value } => ("boolean", DefaultValue::Boolean(*value)),
        ColumnDefault::Null => ("null", DefaultValue::Null),
        ColumnDefault::Expression { value } => ("expression", DefaultValue::Text(value)),
    };
    DefaultBody { kind, value }
}
