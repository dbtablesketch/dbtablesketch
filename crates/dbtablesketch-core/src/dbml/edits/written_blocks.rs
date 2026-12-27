//! The blocks that the edits go over, each beside the object it says, and the places new blocks go
//! by. A whole text gives all of them; `follow_blocks.rs` gives the few that a change concerns.

use std::collections::HashMap;
use std::ops::Range;

use super::super::syntax_tree::SyntaxNode;
use super::super::syntax_view::{
    EnumSyntax, ProjectSyntax, RecordsSyntax, RelationshipSyntax, StickyNoteSyntax, SyntaxView,
    TableGroupSyntax, TableSyntax, blocks_at_the_top,
};
use super::text_changes::bytes;
use crate::model::{Enum, Group, Id, Note, SchemaSection, Table};

/// Blocks of a text with what each says before the change, in text order.
#[derive(Default)]
pub(in crate::dbml) struct WrittenBlocks<'tree, 'schema> {
    pub(in crate::dbml) enums: Vec<(EnumSyntax<'tree>, &'schema Enum)>,
    pub(in crate::dbml) tables: Vec<(TableSyntax<'tree>, &'schema Table)>,
    pub(in crate::dbml) relationships: Vec<RelationshipSyntax<'tree>>,
    pub(in crate::dbml) groups: Vec<(TableGroupSyntax<'tree>, &'schema Group)>,
    pub(in crate::dbml) notes: Vec<(StickyNoteSyntax<'tree>, &'schema Note)>,
    /// The records at the top of the text.
    pub(in crate::dbml) records: Vec<RecordsSyntax<'tree>>,
    /// The first project.
    pub(in crate::dbml) project: Option<ProjectSyntax<'tree>>,
}

impl<'tree, 'schema> WrittenBlocks<'tree, 'schema> {
    /// Every block of a text that says `schema`.
    pub(super) fn of_text(root: &'tree SyntaxNode, schema: &'schema SchemaSection) -> Self {
        Self {
            enums: blocks_at_the_top(root).zip(&schema.enums).collect(),
            tables: blocks_at_the_top(root).zip(&schema.tables).collect(),
            relationships: blocks_at_the_top(root).collect(),
            groups: blocks_at_the_top(root).zip(&schema.groups).collect(),
            notes: blocks_at_the_top(root).zip(&schema.notes).collect(),
            records: blocks_at_the_top(root).collect(),
            project: blocks_at_the_top(root).next(),
        }
    }
}

/// The objects of one kind in the order they have now, each with its block; `None` for a new one.
pub(in crate::dbml) type ObjectPlaces<'schema> = Vec<(&'schema Id, Option<Range<usize>>)>;

/// Where the blocks stand that new ones go beside.
#[derive(Default)]
pub(in crate::dbml) struct BlockPlaces<'schema> {
    pub(in crate::dbml) enums: ObjectPlaces<'schema>,
    pub(in crate::dbml) tables: ObjectPlaces<'schema>,
    pub(in crate::dbml) groups: ObjectPlaces<'schema>,
    pub(in crate::dbml) notes: ObjectPlaces<'schema>,
    /// Every `Ref`, in text order.
    pub(in crate::dbml) relationships: Vec<Range<usize>>,
}

/// The objects `ids` with the blocks of those that `known` has.
pub(in crate::dbml) fn object_places<'schema>(
    known: impl Iterator<Item = (&'schema Id, Range<usize>)>,
    ids: impl Iterator<Item = &'schema Id>,
) -> ObjectPlaces<'schema> {
    let known: HashMap<&Id, Range<usize>> = known.collect();
    ids.map(|id| (id, known.get(id).cloned())).collect()
}

impl<'schema> BlockPlaces<'schema> {
    /// The places of a whole text's blocks for the objects of `after`.
    pub(super) fn of_text(
        blocks: &WrittenBlocks<'_, 'schema>,
        after: &'schema SchemaSection,
    ) -> Self {
        fn node<'tree>(syntax: &impl SyntaxView<'tree>) -> Range<usize> {
            bytes(syntax.syntax().text_range())
        }
        let enums = blocks
            .enums
            .iter()
            .map(|(block, one)| (&one.id, node(block)));
        let tables = blocks
            .tables
            .iter()
            .map(|(block, one)| (&one.id, node(block)));
        let groups = blocks
            .groups
            .iter()
            .map(|(block, one)| (&one.id, node(block)));
        let notes = blocks
            .notes
            .iter()
            .map(|(block, one)| (&one.id, node(block)));
        Self {
            enums: object_places(enums, after.enums.iter().map(|one| &one.id)),
            tables: object_places(tables, after.tables.iter().map(|one| &one.id)),
            groups: object_places(groups, after.groups.iter().map(|one| &one.id)),
            notes: object_places(notes, after.notes.iter().map(|one| &one.id)),
            relationships: blocks.relationships.iter().map(node).collect(),
        }
    }
}
