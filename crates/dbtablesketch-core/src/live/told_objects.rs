//! What a person is told of a change that met one of somebody else's (RT-01.4 to RT-01.6): the
//! objects by their names, and what a field was before and after. The messages of the server have
//! ids only, which say nothing to people, and an object that is gone has its name nowhere else.

use std::collections::{BTreeMap, HashMap, HashSet};

use serde::Serialize;
use serde_json::{Value, json};

use super::same_moment::ReplacedValue;
use crate::document_lookup::{ObjectKind, ids_in_table};
use crate::editing::{Change, DiagramValue, DocumentObject, ObjectChange, OwnerPlace};
use crate::model::{Column, Diagram, Id, Records, Relationship, RelationshipEnd, Table};

/// An object as a sentence names it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct NamedObject {
    /// Its kind, `diagram` for the diagram as a whole.
    pub kind: &'static str,
    /// Its name, or none when it has no name. A relationship without one is named by its ends.
    pub name: Option<String>,
    /// The name of the table that it is in.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub table: Option<String>,
}

/// The names of all objects of a document, by their ids.
#[derive(Debug, Default)]
pub(super) struct ObjectNames(HashMap<Id, NamedObject>);

impl ObjectNames {
    pub(super) fn of(document: &Diagram) -> Self {
        let mut names = Self::default();
        let schema = &document.schema;
        names.add(&document.id, ObjectKind::Diagram, Some(&document.name));
        for namespace in &schema.schemas {
            names.add(&namespace.id, ObjectKind::Schema, Some(&namespace.name));
        }
        for named_enum in &schema.enums {
            names.add(&named_enum.id, ObjectKind::Enum, Some(&named_enum.name));
        }
        for group in &schema.groups {
            names.add(&group.id, ObjectKind::Group, Some(&group.name));
        }
        for note in &schema.notes {
            names.add(&note.id, ObjectKind::Note, note.name.as_ref());
        }
        for table in &schema.tables {
            names.add_table(table);
        }
        for relationship in &schema.relationships {
            names.add_relationship(relationship);
        }
        names
    }

    /// Adds what `changes` took away.
    fn add_deleted(&mut self, changes: &[Change]) {
        // A relationship is named by its tables, which may be gone after it.
        let (relationships, others): (Vec<_>, Vec<_>) = deleted_objects(changes)
            .partition(|(_, object)| matches!(object, DocumentObject::Relationship(_)));
        for (change, object) in others.into_iter().chain(relationships) {
            let table = self.table_of(&change.owner);
            match object {
                DocumentObject::Table(table) => self.add_table(table),
                DocumentObject::Column(column) => self.add_column(column, table),
                DocumentObject::Relationship(relationship) => self.add_relationship(relationship),
                object => {
                    let name = match object {
                        DocumentObject::Schema(namespace) => Some(&namespace.name),
                        DocumentObject::Enum(named_enum) => Some(&named_enum.name),
                        DocumentObject::Group(group) => Some(&group.name),
                        DocumentObject::Note(note) => note.name.as_ref(),
                        DocumentObject::Index(index) => index.name.as_ref(),
                        DocumentObject::Check(check) => check.name.as_ref(),
                        _ => None,
                    };
                    self.add_part(object.id(), object.kind(), name, table);
                }
            }
        }
    }

    fn table_of(&self, owner: &OwnerPlace) -> Option<String> {
        let (OwnerPlace::Table(table) | OwnerPlace::Column { table, .. }) = owner else {
            return None;
        };
        self.name_of(&table.id).map(str::to_owned)
    }

    fn add(&mut self, id: &Id, kind: ObjectKind, name: Option<&String>) {
        self.add_part(id, kind, name, None);
    }

    /// Adds an object, but not in the place of one that is there: that has the name of now.
    fn add_part(
        &mut self,
        id: &Id,
        kind: ObjectKind,
        name: Option<&String>,
        table: Option<String>,
    ) {
        self.0.entry(id.clone()).or_insert_with(|| NamedObject {
            kind: kind.name(),
            name: name.filter(|name| !name.trim().is_empty()).cloned(),
            table,
        });
    }

    fn add_table(&mut self, table: &Table) {
        self.add(&table.id, ObjectKind::Table, Some(&table.name));
        let owner = || Some(table.name.clone());
        for column in &table.columns {
            self.add_column(column, owner());
        }
        for index in &table.indexes {
            self.add_part(&index.id, ObjectKind::Index, index.name.as_ref(), owner());
        }
        for check in &table.checks {
            self.add_part(&check.id, ObjectKind::Check, check.name.as_ref(), owner());
        }
    }

    fn add_column(&mut self, column: &Column, table: Option<String>) {
        for check in &column.checks {
            let table = table.clone();
            self.add_part(&check.id, ObjectKind::Check, check.name.as_ref(), table);
        }
        self.add_part(&column.id, ObjectKind::Column, Some(&column.name), table);
    }

    fn add_relationship(&mut self, relationship: &Relationship) {
        let by_ends = || {
            let (from, to) = (&relationship.from, &relationship.to);
            Some(format!(
                "{} to {}",
                self.end_text(from)?,
                self.end_text(to)?
            ))
        };
        let name = relationship.name.clone().or_else(by_ends);
        self.add(&relationship.id, ObjectKind::Relationship, name.as_ref());
    }

    /// `posts.user_id`.
    fn end_text(&self, end: &RelationshipEnd) -> Option<String> {
        let columns = end.column_ids.iter().map(|id| self.name_of(id));
        let columns = columns.collect::<Option<Vec<_>>>()?;
        Some(format!(
            "{}.{}",
            self.name_of(&end.table_id)?,
            columns.join(", ")
        ))
    }

    fn name_of(&self, id: &str) -> Option<&str> {
        self.0.get(id)?.name.as_deref()
    }

    /// The message with names in the place of the ids in it.
    pub(super) fn put_in(&self, message: &str) -> String {
        let is_beside_id = |sign: char| " ,;:()".contains(sign);
        let words = message.split_inclusive(is_beside_id).map(|part| {
            let word = part.trim_end_matches(is_beside_id);
            match self.name_of(word) {
                Some(name) => format!("{name}{}", &part[word.len()..]),
                None => part.to_owned(),
            }
        });
        words.collect()
    }

    /// The names of the objects whose ids are in the values, such as the enum of a type.
    fn in_values(&self, values: [&Value; 2]) -> BTreeMap<Id, String> {
        let mut found = BTreeMap::new();
        for value in values {
            self.collect_names(value, &mut found);
        }
        found
    }

    fn collect_names(&self, value: &Value, found: &mut BTreeMap<Id, String>) {
        match value {
            Value::String(text) => {
                if let Some(name) = self.name_of(text) {
                    found.insert(text.clone(), name.to_owned());
                }
            }
            Value::Array(values) => values
                .iter()
                .for_each(|value| self.collect_names(value, found)),
            Value::Object(fields) => fields
                .values()
                .for_each(|value| self.collect_names(value, found)),
            _ => {}
        }
    }
}

/// The objects that `changes` took away, each with its parts.
fn deleted_objects(changes: &[Change]) -> impl Iterator<Item = (&ObjectChange, &DocumentObject)> {
    changes.iter().filter_map(|change| match change {
        Change::Object(change) if change.after.is_none() => {
            change.before.as_ref().map(|object| (change, object))
        }
        _ => None,
    })
}

fn is_whole_document(changes: &[Change]) -> bool {
    changes.iter().any(Change::is_of_whole_document)
}

fn has_part(object: &DocumentObject, id: &str) -> bool {
    match object {
        DocumentObject::Table(table) => ids_in_table(table).contains(&id),
        DocumentObject::Column(column) => column.checks.iter().any(|check| check.id == id),
        _ => false,
    }
}

/// What one batch of somebody else's deleted, for the own ones that need it.
#[derive(Debug)]
pub(super) struct DeletedObjects {
    /// The document's revision after the batch.
    pub(super) revision: u64,
    /// Each object with the ids of its parts and its own.
    objects: Vec<(HashSet<Id>, NamedObject)>,
    /// The diagram, when another document took its place.
    whole: Option<NamedObject>,
}

impl DeletedObjects {
    /// What `changes` deleted, which made `document`.
    pub(super) fn of(document: &Diagram, revision: u64, changes: &[Change]) -> Self {
        let mut deleted = Self {
            revision,
            objects: Vec::new(),
            whole: is_whole_document(changes).then(|| whole_diagram(document)),
        };
        if deleted_objects(changes).next().is_none() {
            return deleted;
        }
        let mut names = ObjectNames::of(document);
        names.add_deleted(changes);
        deleted.take_in(&names, changes);
        deleted
    }

    fn take_in(&mut self, names: &ObjectNames, changes: &[Change]) {
        for (_, object) in deleted_objects(changes) {
            let mut ids = HashSet::from([object.id().clone()]);
            match object {
                DocumentObject::Table(table) => {
                    ids.extend(ids_in_table(table).into_iter().map(Id::from));
                }
                DocumentObject::Column(column) => {
                    ids.extend(column.checks.iter().map(|check| check.id.clone()));
                }
                _ => {}
            }
            if let Some(named) = names.0.get(object.id()) {
                self.objects.push((ids, named.clone()));
            }
        }
    }

    /// The object that went with this id: its own, or the one it was a part of.
    pub(super) fn find(&self, id: &str) -> Option<&NamedObject> {
        // The last one is the outermost: what an object holds goes before it.
        let mut objects = self.objects.iter().rev();
        let found = objects.find(|(ids, _)| ids.contains(id));
        found.map(|(_, object)| object).or(self.whole.as_ref())
    }
}

fn whole_diagram(document: &Diagram) -> NamedObject {
    NamedObject {
        kind: ObjectKind::Diagram.name(),
        name: Some(document.name.clone()),
        table: None,
    }
}

/// A value of somebody else's that a batch took the place of, in words and with both values.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ReplacedChange {
    /// Who had set it.
    pub user_id: Option<Id>,
    /// The object, or none when nothing here has it.
    pub object: Option<NamedObject>,
    /// The field, or none for an object they had added.
    pub field: Option<String>,
    /// The name of the column, when the field is `cell`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub column: Option<String>,
    /// The row, when the field is `cell`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub row: Option<usize>,
    /// Their value, as the file has it; null when it is not known.
    pub before: Value,
    /// The one in its place.
    pub after: Value,
    /// What the batch deleted with their change: the object itself, the one it was in, or the
    /// diagram when another document took its place.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub deleted: Option<NamedObject>,
    /// The names of the objects whose ids are in the values.
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub names: BTreeMap<Id, String>,
}

/// Says what `replaced` was, from the `changes` of the batch, which made `document`.
pub(super) fn describe_replaced(
    document: &Diagram,
    changes: &[Change],
    replaced: &[ReplacedValue],
) -> Vec<ReplacedChange> {
    if replaced.is_empty() {
        return Vec::new();
    }
    let mut names = ObjectNames::of(document);
    names.add_deleted(changes);
    let mut deleted = DeletedObjects {
        revision: 0,
        objects: Vec::new(),
        whole: is_whole_document(changes).then(|| whole_diagram(document)),
    };
    deleted.take_in(&names, changes);
    let document_before = changes.iter().find_map(|change| match change {
        Change::Diagram(change) => match &change.before {
            DiagramValue::Whole(Some(before)) => Some(before),
            _ => None,
        },
        _ => None,
    });
    let document_before = document_before.map(|before| json!(before));
    let describe = |value: &ReplacedValue| {
        let (before, after) = match (&document_before, &value.field) {
            (Some(document), Some(field)) => {
                let object = find_by_id(document, &value.id);
                let before = object.map(|object| object[field.as_str()].clone());
                (before.unwrap_or_default(), Value::Null)
            }
            (None, Some(field)) => values_of(changes, value, field),
            (_, None) => (Value::Null, Value::Null),
        };
        let column = value.column_id.as_ref();
        let gone_column = column.and_then(|column_id| deleted.find(column_id));
        ReplacedChange {
            user_id: value.user_id.clone(),
            object: names.0.get(&value.id).cloned(),
            field: value.field.clone(),
            column: column.and_then(|id| names.name_of(id)).map(str::to_owned),
            row: value.row,
            names: names.in_values([&before, &after]),
            before,
            after,
            deleted: deleted.find(&value.id).or(gone_column).cloned(),
        }
    };
    replaced.iter().map(describe).collect()
}

/// The object with this id in a document's JSON.
fn find_by_id<'value>(value: &'value Value, id: &str) -> Option<&'value Value> {
    match value {
        Value::Object(fields) => {
            if fields.get("id").and_then(Value::as_str) == Some(id) {
                return Some(value);
            }
            fields.values().find_map(|value| find_by_id(value, id))
        }
        Value::Array(values) => values.iter().find_map(|value| find_by_id(value, id)),
        _ => None,
    }
}

/// What the field was before the first of the changes that is about it, and after the last.
fn values_of(changes: &[Change], value: &ReplacedValue, field: &str) -> (Value, Value) {
    let mut before = None;
    let mut after = Value::Null;
    for change in changes {
        let Some((old, new)) = values_in(change, value, field) else {
            continue;
        };
        before.get_or_insert(old);
        after = new;
    }
    (before.unwrap_or_default(), after)
}

fn values_in(change: &Change, value: &ReplacedValue, field: &str) -> Option<(Value, Value)> {
    match change {
        Change::Object(change) => {
            let object = change.before.as_ref().or(change.after.as_ref())?;
            if object.id() != &value.id && !has_part(object, &value.id) {
                return None;
            }
            if field == "position" {
                return Some((json!(change.position_before), json!(change.position_after)));
            }
            let value_in = |object: &Option<DocumentObject>| {
                let object = object.as_ref().map(DocumentObject::to_json);
                let own = object.as_ref().and_then(|json| find_by_id(json, &value.id));
                own.map(|own| own[field].clone()).unwrap_or_default()
            };
            Some((value_in(&change.before), value_in(&change.after)))
        }
        Change::Records(change) if change.table.id == value.id => {
            let value_in = |records: &Option<Records>| match (&value.column_id, value.row) {
                (Some(column_id), Some(row)) => cell_of(records.as_ref(), row, column_id),
                _ => json!(records),
            };
            Some((value_in(&change.before), value_in(&change.after)))
        }
        Change::Cell(change)
            if change.table.id == value.id
                && Some(change.row) == value.row
                && Some(&change.column_id) == value.column_id.as_ref() =>
        {
            Some((json!(change.before), json!(change.after)))
        }
        Change::Diagram(change) => {
            let old = diagram_value(&change.before, field)?;
            Some((old, diagram_value(&change.after, field)?))
        }
        _ => None,
    }
}

fn cell_of(records: Option<&Records>, row: usize, column_id: &Id) -> Value {
    let cell = records.and_then(|records| {
        let position = records.columns.iter().position(|id| id == column_id)?;
        records.rows.get(row)?.get(position)
    });
    json!(cell)
}

/// The value when it is the one of `field`, which is `settings.` and a name for one of the settings.
fn diagram_value(value: &DiagramValue, field: &str) -> Option<Value> {
    if let (DiagramValue::Settings(settings), Some(name)) = (value, field.strip_prefix("settings."))
    {
        return Some(json!(settings)[name].clone());
    }
    if value.field() != field {
        return None;
    }
    match value {
        DiagramValue::Name(text) | DiagramValue::Description(text) => Some(json!(text)),
        DiagramValue::Dialect(dialect) => Some(json!(dialect)),
        DiagramValue::IsLocked(is_locked) => Some(json!(is_locked)),
        DiagramValue::Settings(_) | DiagramValue::Whole(_) => None,
    }
}

/// The longest text that a person wrote in the operations, which is nowhere else once they are not
/// applied.
pub(super) fn written_text(operations: &[Value]) -> Option<String> {
    const TEXT_FIELDS: [&str; 6] = [
        "name",
        "alias",
        "comment",
        "content",
        "description",
        "expression",
    ];
    let set = operations.iter().map(|operation| &operation["set"]);
    let texts = set.flat_map(|set| TEXT_FIELDS.iter().filter_map(|field| set[*field].as_str()));
    let texts = texts.filter(|text| !text.trim().is_empty());
    texts.max_by_key(|text| text.len()).map(str::to_owned)
}
