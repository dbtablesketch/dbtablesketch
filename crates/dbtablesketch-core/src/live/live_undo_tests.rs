//! Undo and redo while somebody else edits the same live diagram, and over a lost connection
//! (RT-05.6): random steps with fixed seeds, on two editors and the server. The last seed printed is
//! the one that failed. `editing/random_steps_tests.rs` has the same for one core alone.

use std::collections::BTreeMap;

use serde_json::{Value, json};

use super::live_session_tests::Room;
use super::simulated_network::Dice;
use crate::dbml::Operations;
use crate::model::{Diagram, Id};

const SEED_COUNT: u64 = 40;
const STEP_COUNT: usize = 10;

/// The document without the time of its last change.
fn undated(mut diagram: Diagram) -> Diagram {
    diagram.meta.updated_at = String::new();
    diagram
}

/// Lets Sara make a random step that her core takes.
fn make_step(room: &mut Room, operations: &mut Operations, number: &mut usize) {
    loop {
        *number += 1;
        let Some(operation) = operations.any(&room.sara.diagram(), *number) else {
            continue;
        };
        if room.sara.try_step(&json!([operation])).is_ok() {
            println!("step {operation}");
            return;
        }
    }
}

/// The comment of every column.
fn column_comments(diagram: &Diagram) -> BTreeMap<Id, String> {
    let columns = diagram
        .schema
        .tables
        .iter()
        .flat_map(|table| &table.columns);
    columns
        .map(|column| (column.id.clone(), column.comment.clone()))
        .collect()
}

/// Omar's comments, which nobody else writes, as far as their columns are still there.
struct OmarsComments {
    dice: Dice,
    count: usize,
    written: BTreeMap<Id, String>,
}

impl OmarsComments {
    fn write(&mut self, room: &mut Room) {
        let ids: Vec<Id> = column_comments(&room.omar.diagram()).into_keys().collect();
        if ids.is_empty() {
            return;
        }
        self.count += 1;
        let id = ids[self.dice.below(ids.len())].clone();
        let comment = format!("Omar {}", self.count);
        let set = json!({ "comment": comment });
        let step = json!([{ "op": "column.update", "id": id, "set": set }]);
        room.omar.step(step);
        self.written.insert(id, comment);
    }

    /// Forgets those that a step of Sara's took the place of or deleted.
    fn forget_lost(&mut self, room: &mut Room) {
        let there = column_comments(&room.omar.diagram());
        self.written
            .retain(|id, comment| there.get(id) == Some(comment));
    }

    fn require_kept(&self, room: &mut Room, seed: u64) {
        let there = column_comments(&room.omar.diagram());
        for (id, comment) in &self.written {
            // A column that Sara had added goes with her undo only when nobody changed it.
            assert_eq!(there.get(id), Some(comment), "seed {seed}: {id}");
        }
    }
}

/// Undoes or redoes what there is, and gives how many steps went.
fn turn_all(room: &mut Room, request_type: &str, mut between: impl FnMut(&mut Room)) -> usize {
    let mut turned_count = 0;
    for _ in 0..STEP_COUNT {
        between(room);
        let history = room.sara.history();
        let is_possible = match request_type {
            "undo" => history.can_undo,
            _ => history.can_redo,
        };
        if !is_possible {
            break;
        }
        match room.sara.send(request_type, json!({})) {
            Ok(_) => turned_count += 1,
            Err(failure) => assert_eq!(failure["code"], "conflict", "{failure}"),
        }
        room.settle();
    }
    turned_count
}

/// Sara's connection is lost, and she goes on without it.
fn lose_connection(room: &mut Room) {
    room.sara.send("live.stop", json!({})).expect("it stops");
}

// AC: RT-05.6
#[test]
fn ten_live_steps_undone_and_redone_over_a_lost_connection_end_where_they_were() {
    for seed in 0..SEED_COUNT {
        println!("seed {seed}");
        let mut room = Room::new();
        let mut operations = Operations::new(seed);
        let mut number = 0;
        let before = undated(room.sara.diagram());
        for step in 0..STEP_COUNT {
            if step == STEP_COUNT / 2 {
                lose_connection(&mut room);
            }
            make_step(&mut room, &mut operations, &mut number);
        }
        room.sara.start();
        room.settle();
        let after = undated(room.sara.diagram());

        assert_eq!(turn_all(&mut room, "undo", |_| {}), STEP_COUNT);
        assert!(
            undated(room.sara.diagram()) == before,
            "seed {seed}: undone"
        );
        assert!(!room.sara.history().can_undo);
        assert_eq!(turn_all(&mut room, "redo", |_| {}), STEP_COUNT);
        assert!(undated(room.sara.diagram()) == after, "seed {seed}: redone");
        assert!(!room.sara.history().can_redo);
    }
}

// AC: RT-05.6
#[test]
fn undo_and_redo_change_nothing_that_somebody_else_set_in_a_live_diagram() {
    let (mut undone_count, mut redone_count) = (0, 0);
    for seed in 0..SEED_COUNT {
        println!("seed {seed}");
        let mut room = Room::new();
        let mut operations = Operations::new(seed);
        let mut omars = OmarsComments {
            dice: Dice::new(seed),
            count: 0,
            written: BTreeMap::new(),
        };
        let mut number = 0;
        for _ in 0..STEP_COUNT {
            make_step(&mut room, &mut operations, &mut number);
            room.settle();
            omars.forget_lost(&mut room);
            omars.write(&mut room);
            room.settle();
        }
        for request_type in ["undo", "redo"] {
            let turned = turn_all(&mut room, request_type, |room| {
                omars.require_kept(room, seed);
                omars.write(room);
                room.settle();
            });
            omars.require_kept(&mut room, seed);
            if request_type == "undo" {
                undone_count += turned;
            } else {
                redone_count += turned;
            }
        }
    }
    assert!(undone_count > 60, "only {undone_count} steps went back");
    assert!(redone_count > 30, "only {redone_count} steps came again");
}

// AC: RT-05.6
#[test]
fn the_history_has_only_ones_own_steps_and_stays_through_a_lost_connection() {
    let mut room = Room::new();
    let comment = |comment: &str| -> Value {
        json!([{ "op": "table.update", "id": "users", "set": { "comment": comment } }])
    };
    room.omar.step(comment("Omar's"));
    room.settle();
    assert!(!room.sara.history().can_undo);

    room.sara
        .step(json!([{ "op": "table.update", "id": "users", "set": { "color": "#123456" } }]));
    room.settle();
    lose_connection(&mut room);
    room.sara.start();
    assert!(room.sara.history().can_undo);
    room.sara.send("undo", json!({})).expect("an undo");
    room.settle();
    let table = &room.diagram().schema.tables[0];
    assert_eq!(table.comment, "Omar's");
    assert!(!room.sara.history().can_undo);
}
