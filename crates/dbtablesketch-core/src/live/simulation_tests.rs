//! Three editors and the server with batches of every operation that look random, messages that take
//! their time, refusals and lost connections (RT-01.1). The seeds are fixed. A run that fails names
//! its seed, and `LIVE_RUN_SEED=<seed>` runs that one alone.

use std::collections::{BTreeMap, VecDeque};

use serde_json::{Value, json};

use super::simulated_network::{Answer, Dice, Editor, EditorEnvironment, Server};
use crate::Core;
use crate::dbml::{Operations, whole_text};
use crate::editing::changes_tests::diagram;
use crate::editing::own_undo_tests::require_sound;
use crate::model::Diagram;
use crate::operations::OPERATION_TYPES;
use crate::protocol::Bytes;

/// The runs of each of the four tests, which run beside each other.
const RUN_COUNT: u64 = 250;
const STEPS_OF_EACH: usize = 10;

/// An editor with the messages that are on their way.
pub(super) struct Connection {
    pub(super) editor: Editor,
    pub(super) is_connected: bool,
    pub(super) to_server: VecDeque<String>,
    pub(super) to_editor: VecDeque<String>,
    /// Names what is new, in no other editor's numbers.
    pub(super) number: usize,
    pub(super) steps_left: usize,
}

/// What happened in the runs, to know that they try what they should.
#[derive(Default)]
pub(super) struct Counts {
    pub(super) operations: BTreeMap<String, usize>,
    pub(super) others: BTreeMap<&'static str, usize>,
}

impl Counts {
    pub(super) fn add(&mut self, name: &'static str) {
        *self.others.entry(name).or_default() += 1;
    }
}

pub(super) struct Simulation<'counts> {
    pub(super) dice: Dice,
    operations: Operations,
    pub(super) server: Server,
    pub(super) connections: Vec<Connection>,
    pub(super) counts: &'counts mut Counts,
    /// Whether the diagram is locked now and then. Typed code has tests of its own for that.
    may_lock: bool,
}

impl<'counts> Simulation<'counts> {
    pub(super) fn new(seed: u64, diagram: Diagram, counts: &'counts mut Counts) -> Self {
        let server = Server::new(diagram);
        // Two tabs of one person now and then.
        let user_ids = if seed.is_multiple_of(4) {
            ["omar", "omar", "sara"]
        } else {
            ["omar", "lina", "sara"]
        };
        let connections = user_ids.iter().zip(1..).map(|(user_id, place)| Connection {
            editor: Editor::new(user_id, seed * 10 + place, &server),
            is_connected: true,
            to_server: VecDeque::new(),
            to_editor: VecDeque::new(),
            number: place as usize * 100_000,
            steps_left: STEPS_OF_EACH,
        });
        Self {
            dice: Dice::new(seed),
            operations: Operations::new(seed),
            connections: connections.collect(),
            server,
            counts,
            may_lock: false,
        }
    }

    fn run(&mut self) {
        while self.connections.iter().any(|one| one.steps_left > 0) {
            let position = self.dice.below(self.connections.len());
            match self.dice.below(20) {
                0..6 => self.make_step(position),
                6..12 => self.serve(position, true),
                12..19 => self.deliver(position),
                _ if self.connections[position].is_connected => self.disconnect(position),
                _ => self.connect(position),
            }
        }
        for position in 0..self.connections.len() {
            if !self.connections[position].is_connected {
                self.connect(position);
            }
        }
        let is_on_its_way =
            |one: &Connection| !(one.to_server.is_empty() && one.to_editor.is_empty());
        while self.connections.iter().any(is_on_its_way) {
            let position = self.dice.below(self.connections.len());
            if self.dice.is_one_in(2) {
                self.serve(position, false);
            } else {
                self.deliver(position);
            }
        }
    }

    /// Lets one person do something their own core takes: a step, an undo or a redo.
    pub(super) fn make_step(&mut self, position: usize) {
        let connection = &mut self.connections[position];
        if connection.steps_left == 0 {
            return;
        }
        connection.steps_left -= 1;
        let history = connection.editor.history();
        let turn = match self.dice.below(8) {
            0 | 1 if history.can_undo => Some("undo"),
            2 if history.can_redo => Some("redo"),
            _ => None,
        };
        if let Some(request_type) = turn {
            // One that finds nothing to take back is passed over.
            let outcome = connection.editor.send(request_type, json!({}));
            self.counts.add(match (request_type, outcome.is_ok()) {
                ("undo", true) => "undone",
                ("redo", true) => "redone",
                _ => "passed over",
            });
        } else {
            loop {
                let operation_count = 1 + self.dice.below(2);
                let document = connection.editor.diagram();
                let mut made = Vec::new();
                let is_locked = document.settings.locked;
                if is_locked || (self.may_lock && self.dice.is_one_in(30)) {
                    let operations = json!([{ "op": "diagram.lock", "locked": !is_locked }]);
                    connection.editor.step(operations);
                    break;
                }
                while made.len() < operation_count {
                    connection.number += 1;
                    if self.dice.is_one_in(12)
                        && let Some(table) = document.schema.tables.first()
                    {
                        // A place whose number has every digit there is.
                        let x = self.dice.below(1_000_000_007) as f64 / 7_919.0;
                        let y = -(self.dice.below(1_000_000_007) as f64) / 104_729.0;
                        let moves = [json!({ "id": table.id, "x": x, "y": y })];
                        made.push(json!({ "op": "layout.move", "moves": moves }));
                        continue;
                    }
                    let Some(operation) = self.operations.any(&document, connection.number) else {
                        continue;
                    };
                    // Whole tables go rarely, or nothing is left to meet at.
                    let is_large = matches!(
                        operation["op"].as_str(),
                        Some(
                            "document.replace" | "objects.delete" | "table.delete" | "group.delete"
                        )
                    );
                    if !is_large || self.dice.is_one_in(4) {
                        made.push(operation);
                    }
                }
                let is_merged = self.dice.is_one_in(3);
                let merge_key = is_merged.then_some("key");
                let payload = json!({ "label": "Edit", "merge_key": merge_key, "ops": made });
                if connection.editor.send("apply", payload).is_ok() {
                    break;
                }
            }
        }
        self.take_sent(position);
    }

    /// Puts what the editor sent on its way, now and then twice. Code goes twice only after a lost
    /// connection, since each refusal of it is the answer to one try.
    pub(super) fn take_sent(&mut self, position: usize) {
        let connection = &mut self.connections[position];
        for text in std::mem::take(&mut connection.editor.sent) {
            let is_doubled = self.dice.is_one_in(20);
            if is_doubled && !is_typed_code(&text) {
                connection.to_server.push_back(text.clone());
            }
            connection.to_server.push_back(text);
        }
    }

    /// Lets the server take the next message of one editor.
    pub(super) fn serve(&mut self, position: usize, may_refuse: bool) {
        let connection = &mut self.connections[position];
        let Some(text) = connection.to_server.pop_front() else {
            return;
        };
        let answer = if may_refuse && self.dice.is_one_in(15) {
            Server::refuse(&text)
        } else {
            self.server.accept(&connection.editor.user_id, &text)
        };
        match answer {
            Answer::Sender(text) => {
                self.counts.add("answered alone");
                connection.to_editor.push_back(text);
            }
            Answer::Everybody(text) => {
                for connection in self.connections.iter_mut().filter(|one| one.is_connected) {
                    connection.to_editor.push_back(text.clone());
                }
            }
        }
    }

    pub(super) fn deliver(&mut self, position: usize) {
        let connection = &mut self.connections[position];
        if let Some(text) = connection.to_editor.pop_front() {
            for _ in connection.editor.receive(&text) {
                self.counts.add("not applied");
            }
        }
    }

    /// Loses everything on its way in both directions. The person goes on.
    pub(super) fn disconnect(&mut self, position: usize) {
        self.counts.add("disconnected");
        let connection = &mut self.connections[position];
        connection.is_connected = false;
        connection.to_server.clear();
        connection.to_editor.clear();
        let stopped = connection.editor.send("live.stop", json!({}));
        stopped.expect("it stops");
    }

    /// Sends the editor what it missed, and what it made meanwhile to the server.
    pub(super) fn connect(&mut self, position: usize) {
        let connection = &mut self.connections[position];
        connection.is_connected = true;
        let missing = self.server.batches_after(connection.editor.revision);
        connection.to_editor.extend(missing.iter().cloned());
        connection.editor.start();
        self.take_sent(position);
    }

    /// Fails with the first difference between a copy and the server's document.
    pub(super) fn compare_copies(&mut self, seed: u64) -> Result<(), String> {
        let batch_count = self.server.batch_count();
        let expected = self.server.document.to_json();
        for (position, connection) in self.connections.iter_mut().enumerate() {
            let editor = &mut connection.editor;
            let context = format!("seed {seed}, {batch_count} batches, editor {position}");
            assert!(editor.is_saved(), "{context}: something still waits");
            let copy = editor.document_json();
            if copy != expected {
                let place = copy.bytes().zip(expected.bytes());
                let place = place.take_while(|(one, other)| one == other).count();
                let around = |text: &str| -> String {
                    let start = text.char_indices().map(|(start, _)| start);
                    let start = start.take_while(|start| *start + 200 < place).last();
                    let rest = &text[start.unwrap_or_default()..];
                    rest.chars().take(400).collect()
                };
                return Err(format!(
                    "{context}: the copies differ\neditor {}\nserver {}",
                    around(&copy),
                    around(&expected)
                ));
            }
        }
        require_sound(self.server.document.diagram());
        Ok(())
    }
}

/// Whether the message is a batch of typed code.
pub(super) fn is_typed_code(text: &str) -> bool {
    let message: Value = serde_json::from_str(text).expect("a message");
    message["code_changes"].is_array()
}

/// The diagram of a text with every kind of object, and comments everywhere.
pub(super) fn diagram_of_whole_text() -> Diagram {
    let mut core = Core::new("9.9.9");
    let mut environment = EditorEnvironment::new(1);
    let bytes = Bytes(whole_text().into_bytes()).into_json();
    let request = json!({ "v": 1, "id": 1, "type": "open",
        "payload": { "bytes": bytes, "format": "dbml" } });
    let mut messages = core.handle_message(&request, &mut environment);
    while core.has_pending_work() {
        messages.extend(core.run_pending_work(&mut environment));
    }
    let is_open = messages.iter().any(|message| message["ok"] == true);
    assert!(is_open, "{:?}", messages.last());
    let open = core.state_for_tests().open.take();
    let mut diagram = open.expect("a diagram").diagram;
    diagram.dbml_text = Some(whole_text());
    diagram
}

/// A diagram with every kind of object, sample data, checks and enums among them, and no text.
fn whole_diagram() -> Diagram {
    let mut diagram = diagram_of_whole_text();
    diagram.dbml_text = None;
    let tables = &mut diagram.schema.tables;
    let table = tables.iter_mut().find(|table| table.records.is_some());
    let table = table.expect("a table with sample data");
    let check: Value = json!({ "id": "first-check", "name": null, "expression": "id > 0" });
    table.checks = vec![serde_json::from_value(check).expect("a check")];
    diagram
}

fn check_runs(first_seed: u64) {
    let whole = whole_diagram();
    let only_seed: Option<u64> = std::env::var("LIVE_RUN_SEED")
        .ok()
        .and_then(|seed| seed.parse().ok());
    let seeds = first_seed..first_seed + RUN_COUNT;
    let mut counts = Counts::default();
    let mut differences = Vec::new();
    for seed in seeds.filter(|seed| only_seed.is_none_or(|only_seed| only_seed == *seed)) {
        println!("seed {seed}");
        let start = if seed.is_multiple_of(3) {
            diagram()
        } else {
            whole.clone()
        };
        let mut simulation = Simulation::new(seed, start, &mut counts);
        simulation.may_lock = true;
        simulation.run();
        differences.extend(simulation.compare_copies(seed).err());
        println!("{} batches", simulation.server.batch_count());
        let names = std::mem::take(&mut simulation.server.operation_names);
        for name in names {
            *counts.operations.entry(name).or_default() += 1;
        }
    }
    let count = differences.len();
    assert!(count == 0, "{count} runs:\n{}", differences.join("\n"));
    if only_seed.is_some() {
        return;
    }
    println!("{:?}\n{:?}", counts.operations, counts.others);
    for name in OPERATION_TYPES {
        let count = counts.operations.get(name).copied().unwrap_or_default();
        assert!(count >= 3, "{name} ran {count} times");
    }
    for name in [
        "undone",
        "redone",
        "answered alone",
        "not applied",
        "disconnected",
    ] {
        let count = counts.others.get(name).copied().unwrap_or_default();
        assert!(count >= 50, "{name}: only {count} times");
    }
}

// AC: RT-01.1
#[test]
fn copies_end_equal_in_the_first_250_runs() {
    check_runs(0);
}

// AC: RT-01.1
#[test]
fn copies_end_equal_in_the_second_250_runs() {
    check_runs(RUN_COUNT);
}

// AC: RT-01.1
#[test]
fn copies_end_equal_in_the_third_250_runs() {
    check_runs(2 * RUN_COUNT);
}

// AC: RT-01.1
#[test]
fn copies_end_equal_in_the_last_250_runs() {
    check_runs(3 * RUN_COUNT);
}
