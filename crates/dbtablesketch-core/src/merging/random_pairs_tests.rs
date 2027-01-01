//! Random changes of two sides put together (PG-19.4). What has to be true of a merge is worked out here
//! from the three documents alone, cut into [`Facts`], and not with the merge's own code. The seeds are
//! fixed. A pair that fails names its seed, and `MERGE_PAIR_SEED=<seed>` runs that one alone.

use std::collections::{BTreeMap, BTreeSet};
use std::panic::{AssertUnwindSafe, catch_unwind};

use serde_json::{Value, json};

use crate::Core;
use crate::dbml::Operations;
use crate::editing::changes_tests::diagram;
use crate::editing::own_undo_tests::require_sound;
use crate::editing::run_operations;
use crate::file_format::write_document;
use crate::model::Diagram;
use crate::operations::OPERATION_TYPES;
use crate::protocol::Bytes;
use crate::validation::validate_document;

/// The pairs of each of the four tests, which run beside each other.
const PAIR_COUNT: u64 = 250;
/// The most operations that lead to the base, and the most of each side.
const MOST_OPERATIONS: usize = 6;

/// The lists whose objects have an id.
const OBJECT_LISTS: [&str; 9] = [
    "schemas",
    "enums",
    "tables",
    "columns",
    "indexes",
    "checks",
    "relationships",
    "groups",
    "notes",
];

/// A clock and random bytes that no step of a side has.
struct MergeEnvironment;

impl crate::CoreEnvironment for MergeEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_798_761_600_000
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

/// Makes the three documents of a pair.
struct PairMaker {
    random_state: u64,
    operations: Operations,
    /// Names what is new, so that no two sides make the same.
    number: usize,
    operation_counts: BTreeMap<String, usize>,
}

impl PairMaker {
    fn new(seed: u64) -> Self {
        Self {
            random_state: seed,
            operations: Operations::new(seed),
            number: 0,
            operation_counts: BTreeMap::new(),
        }
    }

    fn below(&mut self, limit: usize) -> usize {
        self.random_state = self
            .random_state
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        (self.random_state >> 33) as usize % limit
    }

    /// The operation with more of what a merge has to keep: lines with a shape, notes and groups that
    /// move, and every setting.
    fn vary(&mut self, mut operation: Value, document: &Diagram) -> Value {
        let number = self.number;
        match operation["op"].as_str().unwrap_or_default() {
            "layout.bend" if self.below(3) > 0 => {
                operation["bend"] = json!({ "dx": number, "dy": 5 });
            }
            "layout.route" if self.below(3) > 0 => {
                operation["route"] = json!({ "from_side": "left", "to_side": "right",
                    "vertical_xs": [number, 20], "horizontal_ys": [30] });
            }
            "layout.move" => {
                let schema = &document.schema;
                let mut ids: Vec<&String> = schema.tables.iter().map(|one| &one.id).collect();
                ids.extend(schema.notes.iter().map(|one| &one.id));
                ids.extend(schema.groups.iter().map(|one| &one.id));
                let places = json!([{ "x": number, "y": 0 }, { "x": 0, "y": number }]);
                let mut moved = places[self.below(2)].clone();
                if !ids.is_empty() {
                    moved["id"] = json!(ids[self.below(ids.len())]);
                }
                operation["moves"] = json!([moved]);
            }
            "settings.update" => {
                let sets = [
                    json!({ "comments_collapsed": true }),
                    json!({ "code_relationships": "in_column" }),
                    json!({ "default_table_color": format!("#{:06x}", number) }),
                    json!({ "autosave_seconds": number }),
                    json!({ "default_column_type":
                        { "name": "varchar", "params": [number], "array_dims": 0 } }),
                ];
                operation["set"] = sets[self.below(sets.len())].clone();
            }
            _ => {}
        }
        operation
    }

    /// The document after `count` random operations.
    fn changed(&mut self, document: &Diagram, count: usize) -> Diagram {
        let mut document = document.clone();
        for _ in 0..count {
            loop {
                self.number += 1;
                let Some(operation) = self.operations.any(&document, self.number) else {
                    continue;
                };
                let operation = self.vary(operation, &document);
                let number = self.number;
                let mut made_count = 0;
                let mut make_id = || {
                    made_count += 1;
                    format!("made-{number}-{made_count}")
                };
                let operations = std::slice::from_ref(&operation);
                if run_operations(&mut document, operations, &mut make_id, &[]).is_ok() {
                    println!("  {operation}");
                    let name = operation["op"].as_str().expect("a name").to_owned();
                    *self.operation_counts.entry(name).or_default() += 1;
                    break;
                }
            }
        }
        document
    }

    fn side(&mut self, name: &str, base: &Diagram) -> Diagram {
        println!(" {name}");
        let count = 1 + self.below(MOST_OPERATIONS);
        self.changed(base, count)
    }
}

/// One value of a document that can change alone.
#[derive(Debug, Clone, PartialEq)]
struct Fact {
    value: Value,
    /// The ids of the object it is of and of all that it is in, the object first.
    owners: Vec<String>,
    /// The name a conflict has for it; empty for the object itself.
    field: String,
    /// Whether it is a place, a size or a color, about which nobody is asked.
    is_look: bool,
}

/// A document as a list of facts, and the order of each of its lists.
#[derive(Default)]
struct Facts {
    by_path: BTreeMap<String, Fact>,
    orders: BTreeMap<String, Vec<String>>,
}

impl Facts {
    fn of(document: &Diagram) -> Self {
        let json = serde_json::to_value(document).expect("JSON");
        let mut facts = Self::default();
        let owners = [document.id.clone()];
        for (name, value) in json.as_object().expect("a document") {
            match name.as_str() {
                "meta" | "dbml_text" => {}
                "schema" => facts.add_object(&owners, "", value),
                "settings" => facts.add_object(&owners, "settings.", value),
                "layout" => facts.add_places(value),
                _ => facts.add(&owners, name, name, value, false),
            }
        }
        facts
    }

    fn add(&mut self, owners: &[String], place: &str, field: &str, value: &Value, is_look: bool) {
        let fact = Fact {
            value: value.clone(),
            owners: owners.to_vec(),
            field: field.to_owned(),
            is_look,
        };
        let path = format!("{} {place}", owners[0]);
        assert!(self.by_path.insert(path, fact).is_none(), "one id twice");
    }

    fn add_object(&mut self, owners: &[String], prefix: &str, object: &Value) {
        for (name, value) in object.as_object().expect("an object") {
            let field = format!("{prefix}{name}");
            if OBJECT_LISTS.contains(&name.as_str()) {
                let objects = value.as_array().expect("a list");
                let ids = objects.iter().map(|one| one["id"].as_str().expect("an id"));
                let ids: Vec<String> = ids.map(str::to_owned).collect();
                for (id, object) in ids.iter().zip(objects) {
                    let owners = [std::slice::from_ref(id), owners].concat();
                    self.add(&owners, "", "", &json!(true), false);
                    self.add_object(&owners, "", object);
                }
                self.orders.insert(format!("{} {name}", owners[0]), ids);
            } else if name == "records" && !value.is_null() {
                self.add_records(owners, value);
            } else if name != "id" {
                let is_look = ["color", "font_size", "settings.default_table_color"]
                    .contains(&field.as_str());
                self.add(owners, &field, &field, value, is_look);
            }
        }
    }

    /// Sample data cell by cell.
    fn add_records(&mut self, owners: &[String], records: &Value) {
        let rows = records["rows"].as_array().expect("rows");
        let mut add = |owners: &[String], place: &str, value: &Value| {
            self.add(owners, &format!("records {place}"), "records", value, false);
        };
        add(owners, "columns", &records["columns"]);
        add(owners, "row count", &json!(rows.len()));
        let columns = records["columns"].as_array().expect("columns");
        for (position, column) in columns.iter().enumerate() {
            let column = column.as_str().expect("an id").to_owned();
            let owners = [&[column], owners].concat();
            for (row, cells) in rows.iter().enumerate() {
                add(&owners, &row.to_string(), &cells[position]);
            }
        }
    }

    /// What belongs together on the canvas is one fact: both numbers of a place, and the one shape that
    /// a line has.
    fn add_places(&mut self, layout: &Value) {
        for places in layout.as_object().expect("the layout").values() {
            for (id, place) in places.as_object().expect("places") {
                let owners = [id.clone()];
                let mut rest = place.as_object().expect("a place").clone();
                for (name, fields) in [("place", ["x", "y"]), ("shape", ["bend", "route"])] {
                    let values = fields.map(|field| rest.remove(field).unwrap_or_default());
                    if values != [Value::Null, Value::Null] {
                        self.add(&owners, name, "layout", &json!(values), true);
                    }
                }
                for (name, value) in rest {
                    let field = format!("layout {name}");
                    self.add(&owners, &field, "layout", &value, true);
                }
            }
        }
    }

    fn value(&self, path: &str) -> &Value {
        self.by_path
            .get(path)
            .map_or(&Value::Null, |fact| &fact.value)
    }

    fn has_object(&self, id: &str) -> bool {
        self.by_path.contains_key(&format!("{id} "))
    }
}

/// Every id that a conflict names as a whole or with some of its fields.
struct Listed {
    whole: BTreeSet<String>,
    fields: BTreeSet<(String, String)>,
}

impl Listed {
    fn of(conflicts: &[Value]) -> Self {
        let text = |value: &Value| value.as_str().unwrap_or_default().to_owned();
        let mut listed = Self {
            whole: BTreeSet::new(),
            fields: BTreeSet::new(),
        };
        for conflict in conflicts {
            if !conflict["deleted_by"].is_null() {
                listed.whole.insert(text(&conflict["id"]));
            } else if !conflict["field"].is_null() {
                let field = (text(&conflict["id"]), text(&conflict["field"]));
                listed.fields.insert(field);
            }
            for change in conflict["also"].as_array().expect("a list") {
                if change["change"] != "changed" {
                    listed.whole.insert(text(&change["id"]));
                }
                for field in change["fields"].as_array().expect("a list") {
                    listed.fields.insert((text(&change["id"]), text(field)));
                }
            }
        }
        listed
    }

    fn has(&self, fact: &Fact) -> bool {
        // A cell has the question of its column, and sample data as a whole that of its table.
        let holder_count = if fact.field == "records" { 2 } else { 1 };
        let mut holders = fact.owners.iter().take(holder_count);
        holders.any(|id| self.fields.contains(&(id.clone(), fact.field.clone())))
            || fact.owners.iter().any(|id| self.whole.contains(id))
    }

    /// Whether the fact is of a relationship that went with a table or a column of a conflict, which
    /// needs no word of its own.
    fn has_an_end_of(&self, fact: &Fact, base: &Diagram) -> bool {
        let mut relationships = base.schema.relationships.iter();
        let relationship = relationships.find(|one| one.id == fact.owners[0]);
        relationship.is_some_and(|relationship| {
            let ends = [&relationship.from, &relationship.to].into_iter();
            let mut ids = ends.flat_map(|end| end.column_ids.iter().chain([&end.table_id]));
            ids.any(|id| self.whole.contains(id))
        })
    }
}

/// What the core makes of a pair.
struct MergeOutcome {
    conflicts: Vec<Value>,
    choices: BTreeMap<String, &'static str>,
    merged: Diagram,
}

fn send(core: &mut Core, request_type: &str, payload: Value) -> Value {
    let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
    let mut messages = core.handle_message(&request, &mut MergeEnvironment);
    let answer = messages.pop().expect("an answer");
    assert_eq!(answer["ok"], true, "{answer}");
    answer["result"].clone()
}

/// Merges through the two requests, with the side that `choose` gives for each conflict.
fn merge(
    base: &Diagram,
    mine: &Diagram,
    other: &Diagram,
    choose: &mut dyn FnMut(&Value) -> &'static str,
) -> MergeOutcome {
    let bytes = |document: &Diagram| Bytes(write_document(document).into_bytes()).into_json();
    let mut core = Core::new("9.9.9");
    send(&mut core, "open", json!({ "bytes": bytes(mine) }));
    let mut payload = json!({ "base": bytes(base), "other": bytes(other) });
    let review = send(&mut core, "merge.review", payload.clone());
    let conflicts = review["conflicts"].as_array().expect("a list").clone();
    let choices: BTreeMap<String, &'static str> = conflicts
        .iter()
        .map(|conflict| {
            let key = conflict["key"].as_str().expect("a key");
            (key.to_owned(), choose(conflict))
        })
        .collect();
    assert_eq!(choices.len(), conflicts.len(), "every key is there once");
    payload["choices"] = json!(choices);
    payload["label"] = "Merge changes".into();
    send(&mut core, "merge.apply", payload);
    let open = core.state_for_tests().open.take();
    MergeOutcome {
        conflicts,
        choices,
        merged: open.expect("an open diagram").diagram,
    }
}

/// The document as a file without its dates.
fn undated_text(document: &Diagram) -> String {
    let mut document = document.clone();
    document.meta = diagram().meta;
    write_document(&document)
}

/// The errors that two sides can only make together, each with its object.
fn broken_rules(document: &Diagram) -> BTreeSet<String> {
    let errors = validate_document(document).errors.into_iter();
    let errors = errors.filter(|issue| {
        [
            "missing_reference",
            "multiple_primary_keys",
            "relationship_column_count",
        ]
        .contains(&issue.code.as_str())
    });
    errors
        .map(|issue| format!("{} {:?}", issue.code, issue.object_ids.first()))
        .collect()
}

/// The ids of both lists, in the order of the first.
fn shared(list: &[String], other: &[String]) -> Vec<String> {
    let ids = list.iter().filter(|id| other.contains(id));
    ids.cloned().collect()
}

/// A pair with the facts of each of its documents.
struct Pair<'documents> {
    base: &'documents Diagram,
    /// Of the base, of mine and of the other.
    facts: [Facts; 3],
}

impl Pair<'_> {
    fn paths(&self) -> BTreeSet<&String> {
        let paths = self.facts.iter().flat_map(|facts| facts.by_path.keys());
        paths.collect()
    }

    /// Whether both sides gave a look of an object that both have another value: then mine stays, so
    /// it matters which side is mine.
    fn has_look_of_both(&self) -> bool {
        let [base, mine, other] = &self.facts;
        self.paths().into_iter().any(|path| {
            let values = [base, mine, other].map(|facts| facts.value(path));
            let fact = mine.by_path.get(path).or_else(|| other.by_path.get(path));
            let is_shared = fact.is_some_and(|fact| {
                let id = &fact.owners[0];
                fact.is_look && (*id == self.base.id || mine.has_object(id) && other.has_object(id))
            });
            is_shared && values[1] != values[0] && values[2] != values[0] && values[1] != values[2]
        })
    }

    /// Every change of a side is in the result or was listed, and nothing else is in it.
    fn require_every_change(&self, outcome: &MergeOutcome) {
        let listed = Listed::of(&outcome.conflicts);
        let merged = Facts::of(&outcome.merged);
        let [base, mine, other] = &self.facts;
        for path in merged.by_path.keys().chain(self.paths()) {
            let [before, of_mine, of_other, result] =
                [base, mine, other, &merged].map(|facts| facts.value(path));
            assert!(
                result == of_mine || result == of_other,
                "{path} is {result}, which no side has: {of_mine}, {of_other}"
            );
            for (side, value) in [("mine", of_mine), ("other", of_other)] {
                if value == before || value == result {
                    continue;
                }
                let facts = [mine, other, base];
                let mut known = facts.iter().filter_map(|facts| facts.by_path.get(path));
                let fact = known.next().expect("a side has it");
                let is_gone = !merged.has_object(&fact.owners[0]) && fact.owners[0] != self.base.id;
                let is_mine_kept = side == "other" && result == of_mine && of_mine != before;
                let is_settled = fact.is_look && (is_gone || is_mine_kept);
                assert!(
                    is_settled || listed.has(fact) || listed.has_an_end_of(fact, self.base),
                    "{path}: {value} of {side} is lost without a word"
                );
            }
        }
        self.require_orders(&merged);
        self.require_choices(outcome, &merged);
    }

    /// A list that one side put in another order has it, and that of mine when both did.
    fn require_orders(&self, merged: &Facts) {
        let [base, mine, other] = &self.facts;
        for (path, order) in &merged.orders {
            let orders = [base, mine, other].map(|facts| facts.orders.get(path));
            let [Some(before), Some(of_mine), Some(of_other)] = orders else {
                continue;
            };
            let has_changed = |order: &[String]| shared(order, before) != shared(before, order);
            let leading = if has_changed(of_mine) {
                of_mine
            } else {
                of_other
            };
            assert_eq!(shared(order, leading), shared(leading, order), "{path}");
        }
    }

    /// The side that was chosen is the one in the result.
    fn require_choices(&self, outcome: &MergeOutcome, merged: &Facts) {
        let [_, mine, other] = &self.facts;
        for conflict in &outcome.conflicts {
            let key = conflict["key"].as_str().expect("a key");
            let side = outcome.choices[key];
            let chosen = if side == "mine" { mine } else { other };
            let id = conflict["id"].as_str().expect("an id");
            if !conflict["deleted_by"].is_null() {
                let is_deleted = conflict["deleted_by"] == side;
                assert_eq!(merged.has_object(id), !is_deleted, "{key} of {side}");
            } else if let Some(field) = conflict["field"].as_str()
                && field != "records"
            {
                let path = format!("{id} {field}");
                assert_eq!(merged.value(&path), &conflict[side], "{key} of {side}");
                assert_eq!(merged.value(&path), chosen.value(&path), "{key} of {side}");
            }
        }
    }
}

/// How many pairs were of which sort, to know that the seeds try what they should.
#[derive(Debug, Default)]
struct PairCounts {
    operations: BTreeMap<String, usize>,
    asked: usize,
    swapped: usize,
}

/// What a conflict is about, which is the same from both sides: when each side deleted something of one
/// question, either can be its main object.
fn named_in(conflict: &Value) -> Vec<String> {
    let changes = conflict["also"].as_array().expect("a list").iter();
    let mut named: Vec<String> = changes
        .chain([conflict])
        .map(|one| format!("{} {}", one["id"], one["field"]))
        .collect();
    named.sort();
    named.dedup();
    named
}

fn check_pair(seed: u64, counts: &mut PairCounts) {
    println!("seed {seed}");
    let mut maker = PairMaker::new(seed);
    let count = maker.below(MOST_OPERATIONS);
    let base = maker.changed(&diagram(), count);
    let mine = maker.side("mine", &base);
    let other = maker.side("other", &base);

    let unasked: &mut dyn FnMut(&Value) -> &'static str = &mut |_| panic!("nobody has to be asked");
    let merged = merge(&base, &base, &other, unasked).merged;
    assert_eq!(undated_text(&merged), undated_text(&other));
    let merged = merge(&base, &mine, &base, unasked).merged;
    assert_eq!(undated_text(&merged), undated_text(&mine));

    let outcome = merge(&base, &mine, &other, &mut |_| {
        ["mine", "other"][maker.below(2)]
    });
    println!(" choices {:?}", outcome.choices);
    require_sound(&outcome.merged);
    let known: BTreeSet<String> = [&mine, &other].into_iter().flat_map(broken_rules).collect();
    for error in broken_rules(&outcome.merged) {
        assert!(known.contains(&error), "{error} is new");
    }
    let pair = Pair {
        base: &base,
        facts: [&base, &mine, &other].map(Facts::of),
    };
    pair.require_every_change(&outcome);

    // The same answers to the same questions give the same diagram, whichever side is mine.
    let mut answers: BTreeMap<Vec<String>, &str> = BTreeMap::new();
    for conflict in &outcome.conflicts {
        let key = conflict["key"].as_str().expect("a key");
        answers.insert(named_in(conflict), outcome.choices[key]);
    }
    let swapped = merge(&base, &other, &mine, &mut |conflict| {
        let answer = answers.get(&named_in(conflict));
        match *answer.expect("the same question") {
            "mine" => "other",
            _ => "mine",
        }
    });
    assert_eq!(swapped.conflicts.len(), outcome.conflicts.len());
    if !pair.has_look_of_both() {
        // Lists have what is in mine first.
        let facts = [&outcome.merged, &swapped.merged].map(|document| Facts::of(document).by_path);
        for path in facts[0].keys().chain(facts[1].keys()) {
            assert_eq!(facts[0].get(path), facts[1].get(path), "{path} swapped");
        }
        counts.swapped += 1;
    }
    counts.asked += usize::from(!outcome.conflicts.is_empty());
    for (name, count) in maker.operation_counts {
        *counts.operations.entry(name).or_default() += count;
    }
}

fn check_pairs(first_seed: u64) {
    let only_seed: Option<u64> = std::env::var("MERGE_PAIR_SEED")
        .ok()
        .and_then(|seed| seed.parse().ok());
    let mut counts = PairCounts::default();
    let seeds = first_seed..first_seed + PAIR_COUNT;
    let seeds = seeds.filter(|seed| only_seed.is_none_or(|only_seed| only_seed == *seed));
    let failed_seeds: Vec<u64> = seeds
        .filter(|seed| {
            let check = AssertUnwindSafe(|| check_pair(*seed, &mut counts));
            catch_unwind(check).is_err()
        })
        .collect();
    assert!(failed_seeds.is_empty(), "failed: {failed_seeds:?}");
    if only_seed.is_some() {
        return;
    }
    println!("{counts:?}");
    for name in OPERATION_TYPES
        .iter()
        .filter(|name| **name != "diagram.lock")
    {
        let count = counts.operations.get(*name).copied().unwrap_or_default();
        assert!(count >= 3, "{name} ran {count} times");
    }
    assert!(counts.asked >= 40, "only {} with a question", counts.asked);
    assert!(counts.swapped >= 40, "only {} swapped", counts.swapped);
}

// AC: PG-19.4
#[test]
fn both_sides_are_in_the_result_in_the_first_250_pairs() {
    check_pairs(0);
}

// AC: PG-19.4
#[test]
fn both_sides_are_in_the_result_in_the_second_250_pairs() {
    check_pairs(PAIR_COUNT);
}

// AC: PG-19.4
#[test]
fn both_sides_are_in_the_result_in_the_third_250_pairs() {
    check_pairs(2 * PAIR_COUNT);
}

// AC: PG-19.4
#[test]
fn both_sides_are_in_the_result_in_the_last_250_pairs() {
    check_pairs(3 * PAIR_COUNT);
}
