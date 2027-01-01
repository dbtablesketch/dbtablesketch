//! Where the tables and relationships of a text stand, by what the text calls them (CM-07), for the
//! jumps between the code and the canvas. A text with mistakes is searched too: what can still be
//! read of it has its place.

use std::ops::Range;

use serde::{Deserialize, Serialize};

use super::edits::{Names, bytes, is_same_relationship};
use super::mapping::{QualifiedName, linked_columns, relationship_of};
use super::parser::ParsedText;
use super::syntax_kind::SyntaxKind;
use super::syntax_tree::NodeView;
use super::syntax_view::{
    EndpointSyntax, NamedSyntax, RelationshipOperatorSyntax, RelationshipSyntax, SettingSyntax,
    SyntaxView, SyntaxWithSettings, TableSyntax, WrittenName, blocks_at_the_top, visible_range,
};
use crate::model::{Id, Relationship, RelationshipEnd, SchemaSection};

/// One side of a relationship as a text names it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WrittenEnd {
    /// The parts of the table's name, or its alias.
    pub table: Vec<String>,
    /// The columns, in order.
    pub columns: Vec<String>,
}

/// A relationship as a text says it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WrittenRelationship {
    /// The side with the foreign key, as the model has it.
    pub from: WrittenEnd,
    /// The other side.
    pub to: WrittenEnd,
    /// The rest of it. Its ends are empty, since a text has no ids.
    pub said: Relationship,
    /// How many lines before this one say the very same.
    pub same_before: usize,
}

/// An object of the diagram as a text names it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WrittenObject {
    /// The parts of a table's name.
    Table(Vec<String>),
    /// A relationship.
    Relationship(Box<WrittenRelationship>),
}

/// A block of a text, or one line of a `Ref` that has several.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WrittenPlace {
    /// The bytes it stands in.
    pub range: Range<usize>,
    /// Where its name starts, or the block when it has none.
    pub name_start: usize,
    /// What it is; `None` for a block that is neither a table nor a relationship.
    pub object: Option<WrittenObject>,
}

fn texts(parts: &[WrittenName]) -> Vec<String> {
    parts.iter().map(|part| part.text.clone()).collect()
}

fn written_end(endpoint: &EndpointSyntax) -> WrittenEnd {
    let (table, columns) = endpoint.table_and_columns();
    WrittenEnd {
        table: texts(&table),
        columns: texts(&columns),
    }
}

fn table_place(table: &TableSyntax) -> WrittenPlace {
    let range = bytes(table.range());
    let name = table.name();
    WrittenPlace {
        name_start: name
            .as_ref()
            .map_or(range.start, |name| bytes(name.range()).start),
        object: name.map(|name| WrittenObject::Table(texts(&name.written_parts()))),
        range,
    }
}

/// The relationship of a line or a `ref` setting; `None` when its operator has no sign.
fn written_relationship(
    left: WrittenEnd,
    operator: &RelationshipOperatorSyntax,
    right: WrittenEnd,
    name: Option<String>,
    settings: &[SettingSyntax],
) -> Option<WrittenRelationship> {
    let no_end = || RelationshipEnd {
        table_id: Id::new(),
        column_ids: Vec::new(),
    };
    let said = relationship_of(Id::new(), no_end(), operator, no_end(), name, settings)?;
    let is_turned = operator.sign() == Some(SyntaxKind::LessThan);
    let (from, to) = if is_turned {
        (right, left)
    } else {
        (left, right)
    };
    Some(WrittenRelationship {
        from,
        to,
        said,
        same_before: 0,
    })
}

/// The lines of a `Ref`: where each starts and what it says.
fn written_lines(block: &RelationshipSyntax) -> Vec<(usize, Option<WrittenRelationship>)> {
    let block_settings = block.settings();
    // The name is the first line's.
    let mut block_name = block.name().and_then(|name| name.parts().pop());
    let lines = block.lines().map(|line| {
        let name = block_name.take();
        let sides = line.left_side().zip(line.right_side());
        let said = sides
            .zip(line.operator())
            .and_then(|((left, right), operator)| {
                let settings = [block_settings.clone(), line.settings()].concat();
                let (left, right) = (written_end(&left), written_end(&right));
                written_relationship(left, &operator, right, name, &settings)
            });
        (bytes(line.range()).start, said)
    });
    lines.collect()
}

/// The relationships in the settings of a table's columns.
fn written_in_columns(table: &TableSyntax) -> Vec<WrittenRelationship> {
    let Some(table_name) = table.name() else {
        return Vec::new();
    };
    let table_name = texts(&table_name.written_parts());
    let mut found = Vec::new();
    for column in table.columns() {
        for setting in column.settings() {
            let value = setting.value().filter(|_| setting.name() == "ref");
            let relationship = value.and_then(|value| value.relationship());
            let Some(((operator, endpoint), column_name)) = relationship.zip(column.name()) else {
                continue;
            };
            let left = WrittenEnd {
                table: table_name.clone(),
                columns: column_name.parts(),
            };
            let right = written_end(&endpoint);
            found.extend(written_relationship(left, &operator, right, None, &[]));
        }
    }
    found
}

/// How many relationships before the line that starts at `line_start` say the very same. Those in
/// columns come first, as when the text is compared with the diagram.
fn count_same_before(
    parsed: &ParsedText,
    line_start: usize,
    wanted: &WrittenRelationship,
) -> usize {
    let in_columns =
        blocks_at_the_top::<TableSyntax>(&parsed.tree).flat_map(|table| written_in_columns(&table));
    let in_blocks = blocks_at_the_top::<RelationshipSyntax>(&parsed.tree)
        .flat_map(|block| written_lines(&block))
        .take_while(|(start, _)| *start < line_start)
        .filter_map(|(_, said)| said);
    in_columns
        .chain(in_blocks)
        .filter(|said| said == wanted)
        .count()
}

/// The line of a `Ref` that `offset` belongs to: the last one that starts before it, else the first.
fn relationship_place(
    parsed: &ParsedText,
    block: &RelationshipSyntax,
    offset: usize,
) -> WrittenPlace {
    let whole = bytes(block.range());
    let mut place = WrittenPlace {
        range: whole.clone(),
        name_start: whole.start,
        object: None,
    };
    let mut line_said = None;
    for (line_number, (start, said)) in written_lines(block).into_iter().enumerate() {
        if line_number > 0 {
            if start > offset {
                place.range.end = start - 1;
                break;
            }
            place.range.start = start;
        }
        place.name_start = start;
        line_said = said;
    }
    place.object = line_said.map(|mut said| {
        said.same_before = count_same_before(parsed, place.name_start, &said);
        WrittenObject::Relationship(Box::new(said))
    });
    place
}

/// The block at the byte `offset`, its ends included; `None` between two blocks.
pub fn place_at(parsed: &ParsedText, offset: usize) -> Option<WrittenPlace> {
    let block = NodeView::new(&parsed.tree).children().find(|block| {
        let range = bytes(visible_range(*block));
        range.start <= offset && offset <= range.end
    })?;
    if let Some(table) = TableSyntax::cast(block) {
        return Some(table_place(&table));
    }
    if let Some(relationship) = RelationshipSyntax::cast(block) {
        return Some(relationship_place(parsed, &relationship, offset));
    }
    let range = bytes(visible_range(block));
    Some(WrittenPlace {
        name_start: range.start,
        range,
        object: None,
    })
}

/// The block of the table with this name, whose parts are as [`table_name_parts`] gives them.
pub fn place_of_table(parsed: &ParsedText, name_parts: &[String]) -> Option<WrittenPlace> {
    let wanted = QualifiedName::from_parts(name_parts.to_vec())?;
    blocks_at_the_top::<TableSyntax>(&parsed.tree)
        .find(|table| {
            let name = table.name().map(|name| texts(&name.written_parts()));
            name.and_then(QualifiedName::from_parts).as_ref() == Some(&wanted)
        })
        .map(|table| table_place(&table))
}

/// The parts of the name a text has for a table; `None` when the diagram has no such table.
pub fn table_name_parts(schema: &SchemaSection, table_id: &str) -> Option<Vec<String>> {
    let table = schema.tables.iter().find(|table| table.id == table_id)?;
    let schema_id = table.schema_id.as_ref();
    let namespace = schema_id.and_then(|id| schema.schemas.iter().find(|one| one.id == *id));
    let schema_name = namespace.map(|namespace| namespace.name.clone());
    Some(
        schema_name
            .into_iter()
            .chain([table.name.clone()])
            .collect(),
    )
}

/// The id of the object a text means by `written`; `None` when the diagram does not have it.
pub fn id_of_written(schema: &SchemaSection, written: &WrittenObject) -> Option<Id> {
    let names = Names::new(schema);
    let end_of = |end: &WrittenEnd| -> Option<RelationshipEnd> {
        let table = names.table_of(end.table.clone())?;
        let column_id = |name: &String| {
            let mut columns = table.columns.iter();
            columns
                .find(|column| column.name == *name)
                .map(|column| column.id.clone())
        };
        Some(RelationshipEnd {
            table_id: table.id.clone(),
            column_ids: end.columns.iter().map(column_id).collect::<Option<_>>()?,
        })
    };
    match written {
        WrittenObject::Table(parts) => {
            // The name of a block is never an alias or a table of another schema.
            let wanted = QualifiedName::from_parts(parts.clone())?;
            let found = schema.tables.iter().find(|table| {
                table.name == wanted.name
                    && names.schema_name(table.schema_id.as_ref()) == wanted.schema_name.as_deref()
            });
            found.map(|table| table.id.clone())
        }
        WrittenObject::Relationship(written) => {
            let said = Relationship {
                from: end_of(&written.from)?,
                to: end_of(&written.to)?,
                ..written.said.clone()
            };
            let wanted = linked_columns(&said);
            let relationships = schema.relationships.iter();
            let same_columns: Vec<&Relationship> = relationships
                .filter(|one| linked_columns(one) == wanted)
                .collect();
            // Of several on the same columns it is the one that says the same.
            let mut same = same_columns
                .iter()
                .filter(|one| is_same_relationship(one, &said));
            let found = same.nth(written.same_before).or(same_columns.first());
            found.map(|one| one.id.clone())
        }
    }
}
