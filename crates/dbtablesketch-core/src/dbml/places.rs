//! Where the tables and relationships of a text stand, by what the text calls them (CM-07), for the
//! jumps between the code and the canvas. A text with mistakes is searched too: what can still be
//! read of it has its place.

use std::ops::Range;

use serde::{Deserialize, Serialize};

use super::edits::{Names, bytes, is_same_relationship};
use super::mapping::{QualifiedName, linked_columns, relationship_of};
use super::parser::ParsedText;
use super::syntax_tree::NodeView;
use super::syntax_view::{
    EndpointSyntax, NamedSyntax, RelationshipOperatorSyntax, RelationshipSyntax, SettingSyntax,
    SyntaxView, SyntaxWithSettings, TableSyntax, WrittenName, blocks_at_the_top, visible_range,
};
use crate::model::{Id, Relationship, RelationshipEnd, SchemaSection};

/// Stands between the parts of a table's name where a text's relationship has the table's id.
const NAME_PART_END: &str = "\u{1f}";

/// An object of the diagram as a text names it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WrittenObject {
    /// The parts of a table's name.
    Table(Vec<String>),
    /// A relationship, and how many lines before it say the very same. A text has no ids: each end
    /// has the name of its table, or the alias, and those of its columns in their place.
    Relationship(Box<Relationship>, usize),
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

/// The end of a relationship with names in place of ids.
fn named_end(table: Vec<String>, column_ids: Vec<String>) -> RelationshipEnd {
    RelationshipEnd {
        table_id: table.join(NAME_PART_END),
        column_ids,
    }
}

fn written_end(endpoint: &EndpointSyntax) -> RelationshipEnd {
    let (table, columns) = endpoint.table_and_columns();
    named_end(texts(&table), texts(&columns))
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

/// Every relationship the text says with the start of its line or setting, those in columns first,
/// as when the text is compared with the diagram.
fn written_relationships(parsed: &ParsedText) -> Vec<(usize, Relationship)> {
    let mut found = Vec::new();
    let mut keep = |range,
                    left,
                    operator: &RelationshipOperatorSyntax,
                    right: &EndpointSyntax,
                    name,
                    settings: &[SettingSyntax]| {
        let said = relationship_of(
            Id::new(),
            left,
            operator,
            written_end(right),
            name,
            settings,
        );
        found.extend(said.map(|said| (bytes(range).start, said)));
    };
    for table in blocks_at_the_top::<TableSyntax>(&parsed.tree) {
        let table_name = table.name().map(|name| texts(&name.written_parts()));
        for column in table.columns() {
            for setting in column.settings() {
                let value = setting.value().filter(|_| setting.name() == "ref");
                let Some((operator, right)) = value.and_then(|value| value.relationship()) else {
                    continue;
                };
                let column_name = column.name().map(|name| name.parts()).unwrap_or_default();
                let left = named_end(table_name.clone().unwrap_or_default(), column_name);
                keep(setting.range(), left, &operator, &right, None, &[]);
            }
        }
    }
    for block in blocks_at_the_top::<RelationshipSyntax>(&parsed.tree) {
        let block_settings = block.settings();
        // The name is the first line's.
        let mut block_name = block.name().and_then(|name| name.parts().pop());
        for line in block.lines() {
            let name = block_name.take();
            let (Some(left), Some(operator), Some(right)) =
                (line.left_side(), line.operator(), line.right_side())
            else {
                continue;
            };
            let settings = [block_settings.clone(), line.settings()].concat();
            keep(
                line.range(),
                written_end(&left),
                &operator,
                &right,
                name,
                &settings,
            );
        }
    }
    found
}

/// What the line of a `Ref` that starts at `line_start` says.
fn relationship_at(parsed: &ParsedText, line_start: usize) -> Option<WrittenObject> {
    let mut all = written_relationships(parsed);
    let number = all.iter().position(|(start, _)| *start == line_start)?;
    let (_, said) = all.swap_remove(number);
    let before = all.iter().take(number);
    let same_before = before.filter(|(_, other)| *other == said).count();
    Some(WrittenObject::Relationship(Box::new(said), same_before))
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
    for (line_number, line) in block.lines().enumerate() {
        let start = bytes(line.range()).start;
        if line_number > 0 {
            if start > offset {
                place.range.end = start - 1;
                break;
            }
            place.range.start = start;
        }
        place.name_start = start;
    }
    place.object = relationship_at(parsed, place.name_start);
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
pub fn id_of_written(schema: &SchemaSection, written: WrittenObject) -> Option<Id> {
    let names = Names::new(schema);
    // Puts the ids where the names are.
    let find_end = |end: &mut RelationshipEnd| -> Option<()> {
        let table_name = end.table_id.split(NAME_PART_END).map(str::to_owned);
        let table = names.table_of(table_name.collect())?;
        end.table_id.clone_from(&table.id);
        for name in &mut end.column_ids {
            let column = table.columns.iter().find(|column| column.name == *name)?;
            name.clone_from(&column.id);
        }
        Some(())
    };
    match written {
        WrittenObject::Table(parts) => {
            // The name of a block is never an alias or a table of another schema.
            let wanted = QualifiedName::from_parts(parts)?;
            let found = schema.tables.iter().find(|table| {
                table.name == wanted.name
                    && names.schema_name(table.schema_id.as_ref()) == wanted.schema_name.as_deref()
            });
            found.map(|table| table.id.clone())
        }
        WrittenObject::Relationship(mut said, mut same_before) => {
            find_end(&mut said.from)?;
            find_end(&mut said.to)?;
            let wanted = linked_columns(&said);
            // Of several on the same columns it is the one that says the same, else the first.
            let mut found: Option<&Relationship> = None;
            for one in &schema.relationships {
                if linked_columns(one) != wanted {
                    continue;
                }
                if is_same_relationship(one, &said) {
                    if same_before == 0 {
                        return Some(one.id.clone());
                    }
                    same_before -= 1;
                }
                found = found.or(Some(one));
            }
            found.map(|one| one.id.clone())
        }
    }
}
