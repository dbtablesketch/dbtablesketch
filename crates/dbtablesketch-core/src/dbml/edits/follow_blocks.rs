//! Lets a text follow a change of its diagram by reading only the blocks the change concerns, since
//! reading 2,000 tables takes longer than a live diagram has for one batch (RT-01.9).
//!
//! `follow_schema` edits the objects and reads the whole text again to see that it says the diagram.
//! Here the same edits go over the blocks of the changed objects and those that name them. Then a
//! small text is read in the same way as a whole one: these blocks as they are now, and a short
//! block with the names of each table and enum that they name. What it says has to be what the
//! diagram has, and every other block has to stand where the parser finds it among them.
//!
//! Whenever that does not show that the whole text would read the same (a mistake, a name that stands
//! twice, a changed schema or enum, many objects at once) nothing changes here, and the whole text is
//! read. Both ways make the same edits, which the tests compare for every change they make.

use std::collections::{HashMap, HashSet, VecDeque};
use std::ops::Range;

use super::super::diagnostics::{Diagnostic, diagnose_alone};
use super::super::mapping::{ProjectDetails, linked_ends};
use super::super::parser::{ParsedText, parse};
use super::super::reread::{Block, KnownText, units_in};
use super::super::syntax_kind::SyntaxKind;
use super::super::syntax_tree::NodeView;
use super::super::syntax_view::{
    EndpointSyntax, NamedSyntax, RelationshipSyntax, StickyNoteSyntax, SyntaxView,
    SyntaxWithSettings, TableGroupSyntax, TableSyntax, WrittenName,
};
use super::super::write_dbml::{DbmlWriter, present};
use super::text_changes::{TextChanges, TextReplacement, bytes, replaced};
use super::written_blocks::{BlockPlaces, ObjectPlaces, WrittenBlocks, object_places};
use super::{Editing, ReadText, differing_ids, indentation_in};
use crate::code_mode::SchemaChange;
use crate::model::{
    CodeRelationships, Column, ColumnType, Dialect, Enum, Id, Relationship, SchemaSection, Table,
};

/// With more blocks than this to read, the whole text is read.
const MOST_BLOCKS: usize = 400;
/// The most tables that these blocks may name.
const MOST_TABLES: usize = 1_000;
/// How many blocks are looked at for a line that shows the indentation.
const MOST_BLOCKS_WITHOUT_INDENTATION: usize = 50;

/// What a block names, and how many relationships it says.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(in crate::dbml) struct BlockNames {
    /// The last part of every name of a table in it, but for the name of its own table.
    tables: Vec<String>,
    relationship_count: usize,
}

impl BlockNames {
    pub(in crate::dbml) fn of(block: NodeView) -> Self {
        let mut names = Self::default();
        if let Some(table) = TableSyntax::cast(block) {
            for setting in table.columns().flat_map(|column| column.settings()) {
                let value = setting.value().filter(|_| setting.name() == "ref");
                if let Some((_, side)) = value.and_then(|value| value.relationship()) {
                    names.add_side(&side);
                    names.relationship_count += 1;
                }
            }
        } else if let Some(relationship) = RelationshipSyntax::cast(block) {
            for line in relationship.lines() {
                let sides = [line.left_side(), line.right_side()];
                sides.iter().flatten().for_each(|side| names.add_side(side));
                names.relationship_count += 1;
            }
        } else if let Some(group) = TableGroupSyntax::cast(block) {
            for name in group.members().filter_map(|member| member.name()) {
                names.add(name.written_parts());
            }
        }
        names
    }

    fn add_side(&mut self, side: &EndpointSyntax) {
        self.add(side.table_and_columns().0);
    }

    fn add(&mut self, mut parts: Vec<WrittenName>) {
        self.tables.extend(parts.pop().map(|part| part.text));
    }
}

/// The names that a text can mean a table by, but for its schema.
fn names_of(table: &Table) -> impl Iterator<Item = &str> {
    std::iter::once(table.name.as_str()).chain(present(table.alias.as_ref()))
}

/// Whether every place that names the table or a column of it can stay.
fn has_same_names(before: &Table, after: &Table) -> bool {
    let has_column = |known: &Column| {
        let mut columns = after.columns.iter();
        columns.any(|column| column.id == known.id && column.name == known.name)
    };
    before.name == after.name
        && before.alias == after.alias
        && before.schema_id == after.schema_id
        && before.columns.iter().all(has_column)
}

/// Which objects the blocks of a text say.
struct BlockObjects {
    /// The place of each block among those of its kind, which is that of its object.
    places: Vec<usize>,
    /// The places of the relationships of each block.
    relationships: Vec<Range<usize>>,
}

impl BlockObjects {
    /// `None` when the text does not have one block for each object of `schema`.
    fn new(blocks: &[Block], schema: &SchemaSection) -> Option<Self> {
        let count_of = |kind: SyntaxKind| blocks.iter().filter(|one| one.kind == kind).count();
        let has_every_block = count_of(SyntaxKind::Enum) == schema.enums.len()
            && count_of(SyntaxKind::Table) == schema.tables.len()
            && count_of(SyntaxKind::TableGroup) == schema.groups.len()
            && count_of(SyntaxKind::StickyNote) == schema.notes.len();
        if !has_every_block {
            return None;
        }
        let tables = blocks.iter().filter(|block| block.is_table());
        // Those written on columns come first, then those of the `Ref` blocks.
        let mut next_on_column = 0;
        let mut next_in_block: usize = tables.map(|table| table.names.relationship_count).sum();
        let mut counts: HashMap<u16, usize> = HashMap::new();
        let mut objects = Self {
            places: Vec::with_capacity(blocks.len()),
            relationships: Vec::with_capacity(blocks.len()),
        };
        for block in blocks {
            let count = counts.entry(block.kind as u16).or_default();
            objects.places.push(*count);
            *count += 1;
            let next = match block.is_table() {
                true => &mut next_on_column,
                false => &mut next_in_block,
            };
            let start = *next;
            *next += block.names.relationship_count;
            objects.relationships.push(start..*next);
        }
        (next_in_block == schema.relationships.len()).then_some(objects)
    }
}

/// What a change concerns.
struct Concerned<'run> {
    /// Whether each block has to be read.
    blocks: Vec<bool>,
    /// The tables of these blocks and those they name.
    tables: HashSet<&'run Id>,
    groups: HashSet<&'run Id>,
    /// All notes or none: one without a name is written by its place among them.
    has_notes: bool,
}

impl Concerned<'_> {
    fn count(&self) -> usize {
        self.blocks
            .iter()
            .filter(|is_concerned| **is_concerned)
            .count()
    }
}

/// A change with what is looked up in it.
struct Change<'run> {
    change: &'run SchemaChange,
    tables: HashMap<&'run Id, &'run Table>,
    relationships: HashSet<&'run Id>,
    removed: HashSet<&'run Id>,
}

impl<'run> Change<'run> {
    fn new(change: &'run SchemaChange) -> Self {
        let set = &change.set;
        Self {
            change,
            tables: set.tables.iter().map(|table| (&table.id, table)).collect(),
            relationships: set.relationships.iter().map(|one| &one.id).collect(),
            removed: change.removed.iter().collect(),
        }
    }

    /// Whether the change is of a kind that is read here.
    fn is_readable(&self, schema: &SchemaSection) -> bool {
        let set = &self.change.set;
        let [schemas, enums, ..] = self.change.orders();
        let touches_names = !set.schemas.is_empty()
            || !set.enums.is_empty()
            || schemas.is_some()
            || enums.is_some();
        let has_many = set.tables.len() + set.relationships.len() > MOST_BLOCKS;
        !touches_names && !has_many && self.has_groups_once(schema)
    }

    /// Whether the groups of the changed tables are there, and no two groups have one name.
    fn has_groups_once(&self, schema: &SchemaSection) -> bool {
        let new = &self.change.set.groups;
        let new_ids: HashSet<&Id> = new.iter().map(|group| &group.id).collect();
        let staying = schema.groups.iter();
        let staying =
            staying.filter(|one| !self.removed.contains(&one.id) && !new_ids.contains(&one.id));
        let groups: Vec<_> = staying.chain(new).collect();
        let ids: HashSet<&Id> = groups.iter().map(|group| &group.id).collect();
        let names: HashSet<&str> = groups.iter().map(|group| group.name.as_str()).collect();
        let mut tables = self.change.set.tables.iter();
        names.len() == groups.len()
            && tables.all(|table| table.group_id.as_ref().is_none_or(|id| ids.contains(id)))
    }

    fn is_gone(&self, table_id: &Id) -> bool {
        self.removed.contains(table_id) && !self.tables.contains_key(table_id)
    }

    /// Whether another relationship, which stays as it is, links the columns of `one`.
    fn is_linked_before(&self, one: &Relationship, schema: &SchemaSection) -> bool {
        let columns = linked_ends(&one.from, &one.to);
        schema.relationships.iter().any(|known| {
            let links_same_tables = (known.from.table_id == one.from.table_id
                && known.to.table_id == one.to.table_id)
                || (known.from.table_id == one.to.table_id
                    && known.to.table_id == one.from.table_id);
            links_same_tables
                && !self.relationships.contains(&known.id)
                && !self.removed.contains(&known.id)
                && linked_ends(&known.from, &known.to) == columns
        })
    }

    /// Finds what the change concerns; `None` when that is too much, or cannot be told.
    fn find_concerned(
        &self,
        blocks: &'run [Block],
        objects: &BlockObjects,
        schema: &'run SchemaSection,
        code_relationships: CodeRelationships,
    ) -> Option<Concerned<'run>> {
        let set = &self.change.set;
        let blocks_of = |kind: SyntaxKind| -> Vec<usize> {
            let places = blocks.iter().enumerate();
            let places = places.filter(|(_, block)| block.kind == kind);
            places.map(|(place, _)| place).collect()
        };
        let mut concerned = Concerned {
            blocks: vec![false; blocks.len()],
            tables: set.tables.iter().map(|table| &table.id).collect(),
            groups: set.groups.iter().map(|group| &group.id).collect(),
            has_notes: !set.notes.is_empty()
                || self.change.orders()[5].is_some()
                || schema
                    .notes
                    .iter()
                    .any(|one| self.removed.contains(&one.id)),
        };
        // The names that mean something else now, or may.
        let mut changed_names: HashSet<&str> = HashSet::new();
        let table_blocks = blocks_of(SyntaxKind::Table);
        let mut table_places: HashMap<&Id, usize> = HashMap::with_capacity(schema.tables.len());
        for (place, table) in schema.tables.iter().enumerate() {
            table_places.insert(&table.id, place);
            let after = self.tables.get(&table.id).copied();
            if after.is_none() && !self.removed.contains(&table.id) {
                continue;
            }
            concerned.blocks[table_blocks[place]] = true;
            concerned.tables.insert(&table.id);
            if after.is_none_or(|after| !has_same_names(table, after)) {
                changed_names.extend(names_of(table).chain(after.into_iter().flat_map(names_of)));
            }
            let group_id = after.and_then(|after| after.group_id.as_ref());
            if table.group_id.as_ref() != group_id {
                let groups = [table.group_id.as_ref(), group_id];
                concerned.groups.extend(groups.into_iter().flatten());
            }
        }
        for table in &set.tables {
            if !table_places.contains_key(&table.id) {
                changed_names.extend(names_of(table));
                concerned.groups.extend(&table.group_id);
            }
        }
        for (block, relationships) in objects.relationships.iter().enumerate() {
            let mut relationships = schema.relationships[relationships.clone()].iter();
            concerned.blocks[block] |= relationships
                .any(|one| self.relationships.contains(&one.id) || self.removed.contains(&one.id));
        }
        for one in &set.relationships {
            for table_id in [&one.from.table_id, &one.to.table_id] {
                let is_there =
                    self.tables.contains_key(table_id) || table_places.contains_key(table_id);
                if !is_there || self.is_gone(table_id) {
                    return None;
                }
                concerned.tables.insert(table_id);
            }
            if self.is_linked_before(one, schema) {
                return None;
            }
            let from = table_places.get(&one.from.table_id);
            if let Some(place) = from.filter(|_| code_relationships == CodeRelationships::InColumn)
            {
                concerned.blocks[table_blocks[*place]] = true;
            }
        }
        for (place, block) in blocks.iter().enumerate() {
            let mut names = block.names.tables.iter();
            concerned.blocks[place] |= names.any(|name| changed_names.contains(name.as_str()))
                || (concerned.has_notes && block.kind == SyntaxKind::StickyNote);
        }
        for (group, block) in schema.groups.iter().zip(blocks_of(SyntaxKind::TableGroup)) {
            if self.removed.contains(&group.id) || concerned.groups.contains(&group.id) {
                concerned.blocks[block] = true;
            }
            if concerned.blocks[block] {
                concerned.groups.insert(&group.id);
            }
        }
        if concerned.count() > MOST_BLOCKS {
            return None;
        }
        self.add_named_tables(&mut concerned, blocks, &table_blocks, schema);
        (concerned.tables.len() <= MOST_TABLES).then_some(concerned)
    }

    /// Adds the tables that the concerned blocks name or have to, and every other one that such a
    /// name can mean.
    fn add_named_tables(
        &self,
        concerned: &mut Concerned<'run>,
        blocks: &'run [Block],
        table_blocks: &[usize],
        schema: &'run SchemaSection,
    ) {
        let mut names: HashSet<&str> = HashSet::new();
        for (block, is_concerned) in blocks.iter().zip(&concerned.blocks) {
            if *is_concerned {
                names.extend(block.names.tables.iter().map(String::as_str));
            }
        }
        for (table, block) in schema.tables.iter().zip(table_blocks) {
            let is_member = table.group_id.as_ref();
            let is_member = is_member.is_some_and(|id| concerned.groups.contains(id));
            if is_member || concerned.blocks[*block] {
                concerned.tables.insert(&table.id);
            }
        }
        let tables = || schema.tables.iter().chain(&self.change.set.tables);
        // First those that are named, then those that have a name of these too.
        for _ in 0..2 {
            for table in tables().filter(|table| concerned.tables.contains(&table.id)) {
                names.extend(names_of(table));
            }
            for table in tables() {
                if names_of(table).any(|name| names.contains(name)) {
                    concerned.tables.insert(&table.id);
                }
            }
        }
    }
}

/// A table with nothing but its names.
fn names_alone(table: &Table) -> Table {
    let columns = table.columns.iter().map(|column| Column {
        id: column.id.clone(),
        name: column.name.clone(),
        column_type: ColumnType::Named {
            name: "int".to_owned(),
            params: Vec::new(),
            array_dims: 0,
            values: None,
        },
        nullable: true,
        primary_key: false,
        unique: false,
        auto_increment: false,
        identity: None,
        unsigned: false,
        default: None,
        checks: Vec::new(),
        comment: String::new(),
    });
    Table {
        id: table.id.clone(),
        schema_id: table.schema_id.clone(),
        name: table.name.clone(),
        alias: table.alias.clone(),
        comment: String::new(),
        color: None,
        group_id: table.group_id.clone(),
        columns: columns.collect(),
        indexes: Vec::new(),
        checks: Vec::new(),
        records: None,
    }
}

/// The part of a schema that the concerned blocks say, with the names they need. A group that is
/// not concerned is left out of its tables.
fn small_schema(
    schema: &SchemaSection,
    blocks: &[Block],
    objects: &BlockObjects,
    concerned: &Concerned,
) -> SchemaSection {
    let mut tables = Vec::new();
    let mut relationships = Vec::new();
    for (number, block) in blocks.iter().enumerate() {
        let is_concerned = concerned.blocks[number];
        if is_concerned {
            let said = &schema.relationships[objects.relationships[number].clone()];
            relationships.extend_from_slice(said);
        }
        if block.is_table() {
            let table = &schema.tables[objects.places[number]];
            if is_concerned {
                tables.push(table.clone());
            } else if concerned.tables.contains(&table.id) {
                tables.push(names_alone(table));
            }
        }
    }
    let enums = schema.enums.iter().map(|one| Enum {
        values: Vec::new(),
        comment: String::new(),
        ..one.clone()
    });
    let groups = schema.groups.iter();
    let groups = groups.filter(|group| concerned.groups.contains(&group.id));
    let mut small = SchemaSection {
        schemas: schema.schemas.clone(),
        enums: enums.collect(),
        tables,
        relationships,
        groups: groups.cloned().collect(),
        notes: if concerned.has_notes {
            schema.notes.clone()
        } else {
            Vec::new()
        },
    };
    leave_groups_out(&mut small.tables, concerned);
    small
}

fn leave_groups_out(tables: &mut [Table], concerned: &Concerned) {
    for table in tables {
        table.group_id = table
            .group_id
            .take()
            .filter(|id| concerned.groups.contains(id));
    }
}

/// The places of the objects of one kind for the new ones among them; nothing when there are none.
/// `None` when the change does not say where they stand.
fn new_places<'run>(
    known_ids: impl Iterator<Item = &'run Id>,
    blocks: &[Block],
    kind: SyntaxKind,
    set_ids: impl Iterator<Item = &'run Id>,
    order: Option<&'run Vec<Id>>,
) -> Option<ObjectPlaces<'run>> {
    let nodes = blocks.iter().filter(|block| block.kind == kind);
    let known: HashMap<&Id, Range<usize>> = known_ids
        .zip(nodes.map(|node| node.range.clone()))
        .collect();
    let new_count = set_ids.filter(|id| !known.contains_key(id)).count();
    if new_count == 0 {
        return Some(ObjectPlaces::new());
    }
    let places = object_places(known.into_iter(), order?.iter());
    let without_block = places.iter().filter(|(_, node)| node.is_none()).count();
    (without_block == new_count).then_some(places)
}

/// The only block of a text that was cut out of another one, with its places there.
fn block_alone<'tree>(parsed: &'tree ParsedText, block: &Block) -> Option<NodeView<'tree>> {
    let mut nodes = NodeView::new(&parsed.tree).children();
    let node = nodes.next()?;
    let is_same = parsed.problems.is_empty()
        && nodes.next().is_none()
        && node.kind() == block.kind
        && bytes(node.text_range()) == (0..block.range.len());
    is_same.then(|| node.moved_to(block.range.start))
}

/// The concerned blocks beside what they say.
fn written_blocks<'tree, 'schema>(
    nodes: &[(usize, NodeView<'tree>)],
    objects: &BlockObjects,
    schema: &SchemaSection,
    small: &'schema SchemaSection,
) -> Option<WrittenBlocks<'tree, 'schema>> {
    let mut blocks = WrittenBlocks::default();
    for (number, node) in nodes {
        let place = objects.places[*number];
        if let Some(syntax) = TableSyntax::cast(*node) {
            let id = &schema.tables[place].id;
            let table = small.tables.iter().find(|table| table.id == *id)?;
            let has_every_place = syntax.columns().count() == table.columns.len()
                && syntax.indexes().count() == table.indexes.len();
            if !has_every_place {
                return None;
            }
            blocks.tables.push((syntax, table));
        } else if let Some(syntax) = RelationshipSyntax::cast(*node) {
            blocks.relationships.push(syntax);
        } else if let Some(syntax) = TableGroupSyntax::cast(*node) {
            let id = &schema.groups[place].id;
            let group = small.groups.iter().find(|group| group.id == *id)?;
            blocks.groups.push((syntax, group));
        } else {
            let syntax = StickyNoteSyntax::cast(*node)?;
            blocks.notes.push((syntax, small.notes.get(place)?));
        }
    }
    Some(blocks)
}

/// A part of the text to read after the edits in it, from a block that stays to one that stays.
struct Window {
    blocks: Range<usize>,
    text: Range<usize>,
    edit_count: usize,
}

fn windows_of(blocks: &[Block], text_length: usize, edits: &[TextReplacement]) -> Vec<Window> {
    let mut windows: Vec<Window> = Vec::new();
    for edit in edits {
        let first = blocks.partition_point(|block| block.range.end < edit.range.start);
        let after = blocks.partition_point(|block| block.range.start <= edit.range.end);
        let after = after.max(first);
        let before = first.checked_sub(1);
        let window = Window {
            blocks: before.unwrap_or(0)..(after + 1).min(blocks.len()),
            text: before.map_or(0, |before| blocks[before].range.start)
                ..blocks.get(after).map_or(text_length, |next| next.range.end),
            edit_count: 1,
        };
        match windows.last_mut() {
            Some(last)
                if last.blocks.end > window.blocks.start || last.text.end > window.text.start =>
            {
                last.blocks.end = last.blocks.end.max(window.blocks.end);
                last.text.end = last.text.end.max(window.text.end);
                last.edit_count += 1;
            }
            _ => windows.push(window),
        }
    }
    windows
}

/// How many bytes more these edits make, which can be less than none.
fn growth_of<'edits>(edits: impl Iterator<Item = &'edits TextReplacement>) -> isize {
    edits
        .map(|edit| edit.insert.len() as isize - edit.range.len() as isize)
        .sum()
}

/// A block of the text after the edits.
enum NewBlock {
    /// One of the blocks before them, by its number, and where it starts now.
    Known(usize, usize),
    Fresh(Block),
}

/// The blocks with these numbers, `growth` bytes further on.
fn moved_blocks(blocks: &[Block], numbers: Range<usize>, growth: isize) -> Option<Vec<NewBlock>> {
    let moved = numbers.map(|number| {
        let start = blocks[number].range.start.checked_add_signed(growth)?;
        Some(NewBlock::Known(number, start))
    });
    moved.collect()
}

/// The blocks after `edits`, which made `new_text`. `None` when the parser reads them in another way
/// than expected.
fn blocks_after(
    blocks: &[Block],
    text_length: usize,
    edits: &[TextReplacement],
    new_text: &str,
    is_concerned: &[bool],
) -> Option<Vec<NewBlock>> {
    let mut new_blocks = Vec::with_capacity(blocks.len() + edits.len());
    let mut growth = 0;
    let moved = |place: usize, growth: isize| place.checked_add_signed(growth);
    let mut next_block = 0;
    let mut edits_left = edits;
    for window in windows_of(blocks, text_length, edits) {
        let untouched = next_block..window.blocks.start;
        new_blocks.extend(moved_blocks(blocks, untouched, growth)?);
        next_block = window.blocks.end;
        let (inside, others) = edits_left.split_at(window.edit_count);
        edits_left = others;
        let mut staying: VecDeque<(usize, Range<usize>)> = VecDeque::new();
        for number in window.blocks.clone() {
            let range = &blocks[number].range;
            let is_changed = inside
                .iter()
                .any(|edit| edit.range.start < range.end && range.start < edit.range.end);
            let is_touched = inside
                .iter()
                .any(|edit| edit.range.start <= range.end && range.start <= edit.range.end);
            if is_concerned[number] && is_touched {
                continue;
            }
            if is_changed {
                return None;
            }
            let before = inside.iter().filter(|edit| edit.range.end <= range.start);
            let start = moved(range.start, growth + growth_of(before))?;
            staying.push_back((number, start..start + range.len()));
        }
        let window_start = moved(window.text.start, growth)?;
        growth += growth_of(inside.iter());
        let window_end = moved(window.text.end, growth)?;
        let parsed = parse(&new_text[window_start..window_end]);
        if !parsed.problems.is_empty() {
            return None;
        }
        for node in NodeView::new(&parsed.tree).children() {
            let node = node.moved_to(window_start);
            let range = bytes(node.text_range());
            let is_same = |(number, expected): &(usize, Range<usize>)| {
                *expected == range && blocks[*number].kind == node.kind()
            };
            if staying.front().is_some_and(is_same) {
                let (number, _) = staying.pop_front()?;
                new_blocks.push(NewBlock::Known(number, range.start));
                continue;
            }
            let is_readable = matches!(
                node.kind(),
                SyntaxKind::Table
                    | SyntaxKind::Relationship
                    | SyntaxKind::TableGroup
                    | SyntaxKind::StickyNote
            );
            if !is_readable {
                return None;
            }
            new_blocks.push(NewBlock::Fresh(Block::new(node)));
        }
        if !staying.is_empty() {
            return None;
        }
    }
    new_blocks.extend(moved_blocks(blocks, next_block..blocks.len(), growth)?);
    Some(new_blocks)
}

/// What the small text has of a block.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Part {
    /// All of it.
    Whole,
    /// The names of its table.
    Names,
    Nothing,
}

/// A text after a change, with what was read of it.
struct Following {
    edits: Vec<TextReplacement>,
    text: String,
    blocks: Vec<(NewBlock, Part)>,
    objects: BlockObjects,
    /// What the small text says.
    read: SchemaSection,
    diagnostics: Vec<Diagnostic>,
}

/// The start of each block in UTF-16 units.
fn unit_starts(text: &str, starts: impl Iterator<Item = usize>) -> Vec<u32> {
    let is_ascii = text.is_ascii();
    let (mut walked_to, mut units) = (0, 0);
    let mut unit_start = |start: usize| {
        let between = &text[walked_to..start];
        units += if is_ascii {
            u32::try_from(between.len()).unwrap_or(u32::MAX)
        } else {
            units_in(between)
        };
        walked_to = start;
        units
    };
    starts.map(&mut unit_start).collect()
}

/// Takes the objects at `places` out of a list whose objects go one by one.
fn take_all<Object>(objects: &mut [Option<Object>], places: Range<usize>, taken: &mut Vec<Object>) {
    taken.extend(objects[places].iter_mut().filter_map(Option::take));
}

fn as_taken_one_by_one<Object>(objects: &mut Vec<Object>) -> Vec<Option<Object>> {
    std::mem::take(objects).into_iter().map(Some).collect()
}

impl KnownText {
    /// Whether the text has a `Project`, which says the diagram's name and description.
    pub fn has_project(&self) -> bool {
        self.blocks
            .iter()
            .any(|block| block.kind == SyntaxKind::Project)
    }

    /// Whether the types in the text were read as `dialect` has them.
    pub fn is_read_as(&self, dialect: Dialect) -> bool {
        self.dialect == dialect
    }

    /// What there is to tell about the text.
    pub fn diagnostics(&self) -> &[Diagnostic] {
        &self.diagnostics
    }

    /// Lets `text`, which is the known one and says `schema`, follow `change`, and takes in what it
    /// says then. Gives the edits. `None`, with nothing changed, when the whole text has to be read.
    pub fn follow(
        &mut self,
        text: &str,
        schema: &mut SchemaSection,
        change: &SchemaChange,
        code_relationships: CodeRelationships,
    ) -> Option<Vec<TextReplacement>> {
        if self.text != text {
            return None;
        }
        let following = self.read_after(schema, change, code_relationships)?;
        Some(self.take_in(following, schema))
    }

    fn read_after(
        &self,
        schema: &SchemaSection,
        schema_change: &SchemaChange,
        code_relationships: CodeRelationships,
    ) -> Option<Following> {
        let change = Change::new(schema_change);
        if !change.is_readable(schema) {
            return None;
        }
        let objects = BlockObjects::new(&self.blocks, schema)?;
        let concerned =
            change.find_concerned(&self.blocks, &objects, schema, code_relationships)?;
        let before = small_schema(schema, &self.blocks, &objects, &concerned);
        let mut after = before.clone();
        let mut small_change = schema_change.clone();
        leave_groups_out(&mut small_change.set.tables, &concerned);
        small_change.apply(&mut after);

        let edits = self.edit_concerned(
            schema,
            schema_change,
            (&objects, &concerned),
            (&before, &after),
            code_relationships,
        )?;
        let text = replaced(&self.text, 0..self.text.len(), &edits);
        let blocks = blocks_after(
            &self.blocks,
            self.text.len(),
            &edits,
            &text,
            &concerned.blocks,
        )?;
        let parts = self.parts_of(&blocks, &objects, &concerned, schema);
        let small_text = self.small_text(&blocks, &parts, &objects, schema, (&text, &after))?;

        let mut has_new_object = false;
        let mut read = ReadText::new(small_text, self.dialect, &after, &mut || {
            has_new_object = true;
            Id::new()
        });
        if has_new_object || read.has_errors() || read.has_problems {
            return None;
        }
        let differing = differing_ids(&read.schema, &after);
        let has_names_alone = |id: &Id| {
            let places = blocks.iter().zip(&parts);
            let mut places = places.filter(|(_, part)| **part == Part::Names);
            places.any(|(block, _)| match block {
                NewBlock::Known(number, _) => schema.tables[objects.places[*number]].id == *id,
                NewBlock::Fresh(_) => false,
            })
        };
        if !differing.iter().all(has_names_alone) {
            return None;
        }
        if !self.has_every_object(&blocks, &parts, &read.schema) {
            return None;
        }
        // The groups that the small text does not have.
        let mut group_ids: HashMap<&Id, Option<&Id>> = HashMap::new();
        let tables = schema.tables.iter().chain(&schema_change.set.tables);
        group_ids.extend(tables.map(|table| (&table.id, table.group_id.as_ref())));
        let notes = schema.notes.iter().chain(&schema_change.set.notes);
        group_ids.extend(notes.map(|note| (&note.id, note.group_id.as_ref())));
        for table in &mut read.schema.tables {
            table.group_id = group_ids.get(&table.id)?.cloned();
        }
        for note in &mut read.schema.notes {
            note.group_id = group_ids.get(&note.id)?.cloned();
        }
        let diagnostics = self.diagnostics_of(&blocks, &text, !read.diagnostics.is_empty());
        Some(Following {
            edits,
            text,
            blocks: blocks.into_iter().zip(parts).collect(),
            objects,
            read: read.schema,
            diagnostics,
        })
    }

    /// The edits of the concerned blocks, and the new ones.
    fn edit_concerned(
        &self,
        schema: &SchemaSection,
        change: &SchemaChange,
        (objects, concerned): (&BlockObjects, &Concerned),
        (before, after): (&SchemaSection, &SchemaSection),
        code_relationships: CodeRelationships,
    ) -> Option<Vec<TextReplacement>> {
        let mut parsed: Vec<(usize, ParsedText)> = Vec::new();
        for (number, block) in self.blocks.iter().enumerate() {
            if concerned.blocks[number] {
                parsed.push((number, parse(&self.text[block.range.clone()])));
            }
        }
        let nodes = parsed.iter().map(|(number, parsed)| {
            let node = block_alone(parsed, &self.blocks[*number])?;
            Some((*number, node))
        });
        let nodes: Vec<(usize, NodeView)> = nodes.collect::<Option<_>>()?;
        let written = written_blocks(&nodes, objects, schema, before)?;

        let set = &change.set;
        let [_, _, tables, _, groups, notes] = change.orders();
        let relationships = self.blocks.iter();
        let relationships = relationships.filter(|one| one.kind == SyntaxKind::Relationship);
        let places = BlockPlaces {
            enums: ObjectPlaces::new(),
            tables: new_places(
                schema.tables.iter().map(|one| &one.id),
                &self.blocks,
                SyntaxKind::Table,
                set.tables.iter().map(|one| &one.id),
                tables.as_ref(),
            )?,
            groups: new_places(
                schema.groups.iter().map(|one| &one.id),
                &self.blocks,
                SyntaxKind::TableGroup,
                set.groups.iter().map(|one| &one.id),
                groups.as_ref(),
            )?,
            notes: new_places(
                schema.notes.iter().map(|one| &one.id),
                &self.blocks,
                SyntaxKind::StickyNote,
                set.notes.iter().map(|one| &one.id),
                notes.as_ref(),
            )?,
            relationships: relationships.map(|one| one.range.clone()).collect(),
        };
        let nothing = HashSet::new();
        let unit = self.indentation_unit()?;
        let editing = Editing::new(&self.text, unit, before, after, &nothing);
        let project = ProjectDetails::default();
        Some(editing.edit_blocks(&written, &places, &project, code_relationships))
    }

    /// What one level of indentation is; `None` when that takes a look at much of the text.
    fn indentation_unit(&self) -> Option<String> {
        let changes = TextChanges::new(&self.text, String::new());
        for block in self.blocks.iter().take(MOST_BLOCKS_WITHOUT_INDENTATION) {
            let parsed = parse(&self.text[block.range.clone()]);
            let mut nodes = NodeView::new(&parsed.tree).children();
            let node = nodes.next()?.moved_to(block.range.start);
            if let Some(unit) = indentation_in(&changes, node) {
                return Some(unit);
            }
        }
        (self.blocks.len() <= MOST_BLOCKS_WITHOUT_INDENTATION).then(|| "  ".to_owned())
    }

    fn parts_of(
        &self,
        blocks: &[NewBlock],
        objects: &BlockObjects,
        concerned: &Concerned,
        schema: &SchemaSection,
    ) -> Vec<Part> {
        let parts = blocks.iter().map(|block| match block {
            NewBlock::Fresh(_) => Part::Whole,
            NewBlock::Known(number, _) if concerned.blocks[*number] => Part::Whole,
            NewBlock::Known(number, _) => {
                let place = objects.places[*number];
                let is_named = match self.blocks[*number].kind {
                    SyntaxKind::Enum => true,
                    SyntaxKind::Table => concerned.tables.contains(&schema.tables[place].id),
                    _ => false,
                };
                if is_named { Part::Names } else { Part::Nothing }
            }
        });
        parts.collect()
    }

    /// The text with the concerned blocks and the names they need, in text order.
    fn small_text(
        &self,
        blocks: &[NewBlock],
        parts: &[Part],
        objects: &BlockObjects,
        schema: &SchemaSection,
        (text, after): (&str, &SchemaSection),
    ) -> Option<String> {
        let writer = DbmlWriter::new(after);
        let tables: HashMap<&Id, &Table> = after
            .tables
            .iter()
            .map(|table| (&table.id, table))
            .collect();
        let mut small_text = String::new();
        for (block, part) in blocks.iter().zip(parts) {
            match (block, part) {
                (_, Part::Nothing) => continue,
                (NewBlock::Known(number, _), Part::Names) => {
                    let place = objects.places[*number];
                    let lines = if self.blocks[*number].is_table() {
                        writer.table_lines(tables.get(&schema.tables[place].id)?)
                    } else {
                        writer.enum_lines(after.enums.get(place)?)
                    };
                    small_text.push_str(&lines.join("\n"));
                }
                (NewBlock::Known(number, start), _) => {
                    let length = self.blocks[*number].range.len();
                    small_text.push_str(&text[*start..start + length]);
                }
                (NewBlock::Fresh(block), _) => small_text.push_str(&text[block.range.clone()]),
            }
            // The comments of a block are its own.
            small_text.push_str("\n\n");
        }
        Some(small_text)
    }

    fn block_of<'blocks>(&'blocks self, block: &'blocks NewBlock) -> &'blocks Block {
        match block {
            NewBlock::Known(number, _) => &self.blocks[*number],
            NewBlock::Fresh(block) => block,
        }
    }

    /// Whether each block of the small text gave one object, and each of its relationships one.
    fn has_every_object(&self, blocks: &[NewBlock], parts: &[Part], read: &SchemaSection) -> bool {
        let blocks = blocks.iter().map(|block| self.block_of(block));
        let blocks: Vec<(&Block, Part)> = blocks.zip(parts.iter().copied()).collect();
        let count_of = |kind: SyntaxKind| {
            let of_kind = blocks.iter().filter(|(block, _)| block.kind == kind);
            of_kind.filter(|(_, part)| *part != Part::Nothing).count()
        };
        let whole = blocks.iter().filter(|(_, part)| *part == Part::Whole);
        let relationships = whole.map(|(block, _)| block.names.relationship_count);
        count_of(SyntaxKind::Table) == read.tables.len()
            && count_of(SyntaxKind::TableGroup) == read.groups.len()
            && count_of(SyntaxKind::StickyNote) == read.notes.len()
            && relationships.sum::<usize>() == read.relationships.len()
    }

    /// What to tell about the text after the edits: of a block that stands as it was the same as
    /// before, at its new place.
    fn diagnostics_of(
        &self,
        blocks: &[NewBlock],
        text: &str,
        has_new_ones: bool,
    ) -> Vec<Diagnostic> {
        if self.diagnostics.is_empty() && !has_new_ones {
            return Vec::new();
        }
        let old_starts = unit_starts(
            &self.text,
            self.blocks.iter().map(|block| block.range.start),
        );
        let new_starts = blocks.iter().map(|block| match block {
            NewBlock::Known(_, start) => *start,
            NewBlock::Fresh(block) => block.range.start,
        });
        let new_starts = unit_starts(text, new_starts);
        let mut known: HashMap<usize, Vec<&Diagnostic>> = HashMap::new();
        for found in &self.diagnostics {
            let after = old_starts.partition_point(|start| *start <= found.from);
            known
                .entry(after.saturating_sub(1))
                .or_default()
                .push(found);
        }
        let mut diagnostics = Vec::new();
        for (block, new_start) in blocks.iter().zip(new_starts) {
            let moved = |found: &Diagnostic, old_start: u32| Diagnostic {
                from: found.from - old_start + new_start,
                to: found.to - old_start + new_start,
                ..found.clone()
            };
            match block {
                NewBlock::Known(number, _) => {
                    let found = known.get(number).into_iter().flatten();
                    diagnostics.extend(found.map(|one| moved(one, old_starts[*number])));
                }
                NewBlock::Fresh(block) if has_new_ones => {
                    let block_text = &text[block.range.clone()];
                    let found = diagnose_alone(block_text, &parse(block_text));
                    diagnostics.extend(found.iter().map(|one| moved(one, 0)));
                }
                NewBlock::Fresh(_) => {}
            }
        }
        diagnostics
    }

    /// Takes the place of the text before, and `schema` says what the new one does, in its order.
    fn take_in(
        &mut self,
        following: Following,
        schema: &mut SchemaSection,
    ) -> Vec<TextReplacement> {
        let Following {
            edits,
            text,
            blocks,
            objects,
            read,
            diagnostics,
        } = following;
        let mut known_tables = as_taken_one_by_one(&mut schema.tables);
        let mut known_relationships = as_taken_one_by_one(&mut schema.relationships);
        let mut known_groups = as_taken_one_by_one(&mut schema.groups);
        let mut known_notes = as_taken_one_by_one(&mut schema.notes);
        let mut known_blocks = as_taken_one_by_one(&mut self.blocks);
        let mut read_tables = read.tables.into_iter();
        let mut read_relationships = read.relationships.into_iter();
        let mut read_groups = read.groups.into_iter();
        let mut read_notes = read.notes.into_iter();
        // Those of the `Ref` blocks stand behind all that are written on columns.
        let mut in_blocks: Vec<(Part, usize, Option<usize>)> = Vec::new();
        for (block, part) in blocks {
            let (number, block) = match block {
                NewBlock::Known(number, start) => {
                    let Some(mut block) = known_blocks[number].take() else {
                        continue;
                    };
                    block.range = start..start + block.range.len();
                    (Some(number), block)
                }
                NewBlock::Fresh(block) => (None, block),
            };
            let place = number.map(|number| objects.places[number]);
            let place = place.map_or(0..0, |place| place..place + 1);
            let relationship_count = block.names.relationship_count;
            match block.kind {
                SyntaxKind::Table => {
                    let read_table = (part != Part::Nothing).then(|| read_tables.next());
                    if part == Part::Whole {
                        schema.tables.extend(read_table.flatten());
                        let of_table = read_relationships.by_ref().take(relationship_count);
                        schema.relationships.extend(of_table);
                    } else {
                        take_all(&mut known_tables, place, &mut schema.tables);
                        let of_table =
                            number.map_or(0..0, |one| objects.relationships[one].clone());
                        take_all(
                            &mut known_relationships,
                            of_table,
                            &mut schema.relationships,
                        );
                    }
                }
                SyntaxKind::Relationship => in_blocks.push((part, relationship_count, number)),
                SyntaxKind::TableGroup if part == Part::Whole => {
                    schema.groups.extend(read_groups.next());
                }
                SyntaxKind::TableGroup => take_all(&mut known_groups, place, &mut schema.groups),
                SyntaxKind::StickyNote if part == Part::Whole => {
                    schema.notes.extend(read_notes.next());
                }
                SyntaxKind::StickyNote => take_all(&mut known_notes, place, &mut schema.notes),
                _ => {}
            }
            self.blocks.push(block);
        }
        for (part, count, number) in in_blocks {
            if part == Part::Whole {
                let of_block = read_relationships.by_ref().take(count);
                schema.relationships.extend(of_block);
            } else if let Some(number) = number {
                let of_block = objects.relationships[number].clone();
                take_all(
                    &mut known_relationships,
                    of_block,
                    &mut schema.relationships,
                );
            }
        }
        let group_ids: HashSet<&Id> = schema.groups.iter().map(|group| &group.id).collect();
        for note in &mut schema.notes {
            note.group_id = note.group_id.take().filter(|id| group_ids.contains(id));
        }
        self.text = text;
        self.diagnostics = diagnostics;
        edits
    }
}
