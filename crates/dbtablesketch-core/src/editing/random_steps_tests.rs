//! Rows of steps that look random, undone and redone, alone and with somebody else's batches in
//! between (RT-05.6). The seeds are fixed, and the last one printed is the one that failed.

use std::collections::BTreeMap;

use serde_json::{Value, json};

use super::own_undo_tests::{SharedDiagram, require_sound};
use crate::dbml::Operations;
use crate::model::{Diagram, Id};

const SEED_COUNT: u64 = 60;
const STEP_COUNT: usize = 10;

/// Sends a random operation as a step until the core takes one. `number` names what is new.
fn make_step(shared: &mut SharedDiagram, operations: &mut Operations, number: &mut usize) {
    loop {
        *number += 1;
        let Some(operation) = operations.any(&shared.diagram(), *number) else {
            continue;
        };
        let payload = json!({ "label": "Edit", "merge_key": null, "ops": [operation] });
        let messages = shared.send("apply", payload);
        if messages.last().expect("an answer")["ok"] == true {
            println!("step {operation}");
            return;
        }
    }
}

// AC: RT-05.6
#[test]
fn ten_steps_undone_and_redone_end_where_they_were() {
    for seed in 0..SEED_COUNT {
        println!("seed {seed}");
        let mut shared = SharedDiagram::new();
        let mut operations = Operations::new(seed);
        let mut number = 0;
        let mut diagrams = vec![shared.undated_diagram()];
        for _ in 0..STEP_COUNT {
            make_step(&mut shared, &mut operations, &mut number);
            diagrams.push(shared.undated_diagram());
        }
        for step in (0..STEP_COUNT).rev() {
            shared.undo();
            let undone = shared.undated_diagram();
            assert!(undone == diagrams[step], "seed {seed}: undo of step {step}");
        }
        assert!(!shared.status().can_undo);
        for (step, diagram) in diagrams.iter().enumerate().skip(1) {
            shared.redo();
            let redone = shared.undated_diagram();
            assert!(redone == *diagram, "seed {seed}: redo of step {step}");
        }
        assert!(!shared.status().can_redo);
    }
}

/// The comment of each table, column, relationship and group, by the kind and the id.
fn comments_in(document: &Diagram) -> BTreeMap<(&'static str, Id), String> {
    let schema = &document.schema;
    let mut comments = BTreeMap::new();
    let mut add = |kind, id: &Id, comment: &String| {
        comments.insert((kind, id.clone()), comment.clone());
    };
    for table in &schema.tables {
        add("table", &table.id, &table.comment);
        for column in &table.columns {
            add("column", &column.id, &column.comment);
        }
    }
    for relationship in &schema.relationships {
        add("relationship", &relationship.id, &relationship.comment);
    }
    for group in &schema.groups {
        add("group", &group.id, &group.comment);
    }
    comments
}

/// Omar, who writes comments no one else writes, on what is there and on what he adds.
struct Omar {
    random_state: u64,
    batch_count: usize,
    /// His comments that no step of one's own took away since.
    comments: BTreeMap<(&'static str, Id), String>,
}

impl Omar {
    fn below(&mut self, limit: usize) -> usize {
        self.random_state = self
            .random_state
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        (self.random_state >> 33) as usize % limit
    }

    /// Runs a batch of his now and then.
    fn may_apply(&mut self, shared: &mut SharedDiagram) {
        if self.below(2) == 0 {
            return;
        }
        self.batch_count += 1;
        let document = shared.diagram();
        let known: Vec<(&'static str, Id)> = comments_in(&document).into_keys().collect();
        let tables = &document.schema.tables;
        if tables.is_empty() {
            return;
        }
        let comment = format!("Omar {}", self.batch_count);
        let id = format!("omars-{}", self.batch_count);
        let table = &tables[self.below(tables.len())];
        let other_table = &tables[self.below(tables.len())];
        let (key, operation) = match self.below(4) {
            0 => (
                Some(("column", id.clone())),
                json!({ "op": "column.add", "table_id": table.id,
                    "column": { "id": id, "name": id, "comment": comment } }),
            ),
            1 if !table.columns.is_empty() && !other_table.columns.is_empty() => (
                Some(("relationship", id.clone())),
                json!({ "op": "relationship.add", "relationship": {
                    "id": id, "kind": "many_to_one", "comment": comment,
                    "from": { "table_id": table.id, "column_ids": [table.columns[0].id] },
                    "to": { "table_id": other_table.id, "column_ids": [other_table.columns[0].id] },
                } }),
            ),
            2 if self.below(3) == 0 => (None, json!({ "op": "table.delete", "id": table.id })),
            _ => {
                let (kind, id) = known[self.below(known.len())].clone();
                let operation = json!({ "op": format!("{kind}.update"), "id": id,
                    "set": { "comment": comment } });
                (Some((kind, id)), operation)
            }
        };
        let outcome = shared.other_applies("omar", json!([operation]));
        println!("Omar {operation}: {}", outcome.is_ok());
        if outcome.is_ok() {
            self.comments.extend(key.map(|key| (key, comment)));
            self.forget_lost(shared);
        }
    }

    /// Leaves out the comments that a step or a delete took away.
    fn forget_lost(&mut self, shared: &mut SharedDiagram) {
        let there = comments_in(&shared.diagram());
        self.comments
            .retain(|key, comment| there.get(key) == Some(comment));
    }

    fn require_comments(&self, shared: &mut SharedDiagram, seed: u64) {
        let there = comments_in(&shared.diagram());
        for (key, comment) in &self.comments {
            assert_eq!(there.get(key), Some(comment), "seed {seed}: {key:?}");
        }
    }
}

/// Undoes or redoes every step while Omar goes on, and gives how many went.
fn turn_all(shared: &mut SharedDiagram, omar: &mut Omar, request_type: &str, seed: u64) -> usize {
    let mut turned_count = 0;
    for _ in 0..STEP_COUNT {
        omar.may_apply(shared);
        let status = shared.status();
        let is_possible = match request_type {
            "undo" => status.can_undo,
            _ => status.can_redo,
        };
        if !is_possible {
            break;
        }
        let before = shared.diagram();
        let messages = shared.send(request_type, json!({}));
        let answer: &Value = messages.last().expect("an answer");
        println!("{request_type} {answer}");
        if answer["ok"] == true {
            turned_count += 1;
            require_sound(&shared.diagram());
        } else {
            assert_eq!(answer["error"]["code"], "conflict", "seed {seed}");
            assert!(shared.diagram() == before, "seed {seed}: nothing changes");
        }
        omar.require_comments(shared, seed);
    }
    turned_count
}

// AC: RT-05.6
#[test]
fn nothing_that_somebody_else_set_changes_while_steps_go_back_and_forth() {
    let (mut undone_count, mut redone_count) = (0, 0);
    for seed in 0..SEED_COUNT {
        println!("seed {seed}");
        let mut shared = SharedDiagram::new();
        let mut operations = Operations::new(seed);
        let mut omar = Omar {
            random_state: seed,
            batch_count: 0,
            comments: BTreeMap::new(),
        };
        let mut number = 0;
        for _ in 0..STEP_COUNT {
            make_step(&mut shared, &mut operations, &mut number);
            omar.forget_lost(&mut shared);
            omar.may_apply(&mut shared);
        }
        undone_count += turn_all(&mut shared, &mut omar, "undo", seed);
        redone_count += turn_all(&mut shared, &mut omar, "redo", seed);
    }
    assert!(undone_count > 100, "only {undone_count} steps went back");
    assert!(redone_count > 50, "only {redone_count} steps came again");
}
