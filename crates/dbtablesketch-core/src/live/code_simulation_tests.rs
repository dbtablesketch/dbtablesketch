//! The simulation of `simulation_tests.rs` with typed code among the batches (RT-06.3, RT-06.6):
//! three people who type, draw with the code open or draw with it closed, a server that reads the
//! code, and a copy that reads nothing. After each batch the server's text says what its diagram has.
//!
//! Every change of a diagram that a text follows without being read as a whole is made by reading the
//! whole text too, and both have to give the same (`CodeReader::compare_with_whole_text`).
//!
//! The seeds are fixed. All runs go to their end; the report names every seed that failed and prints
//! what happened in the shortest of them. `LIVE_RUN_SEED=<seed>` runs one alone.

use std::collections::{HashMap, HashSet};
use std::ops::Range;
use std::panic::{AssertUnwindSafe, catch_unwind};

use serde_json::Value;

use super::live_code_tests::{SHOP, can_be_said, diagram_with_text, read_beside};
use super::simulated_network::{Dice, Server};
use super::simulation_tests::{Counts, Simulation, diagram_of_whole_text, is_typed_code};
use super::{CodeBatch, LiveBatch, LiveDocument, TypedChange};
use crate::code_mode::shown_text;
use crate::dbml::differing_ids;
use crate::editing::changes_tests::diagram;
use crate::model::Diagram;
use crate::protocol::TextChange;

/// The runs of each of the four tests, which run beside each other.
const RUN_COUNT: u64 = 250;
const STEPS_OF_EACH: usize = 7;

/// What somebody does all the time.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Person {
    /// Types code, and draws now and then.
    Types,
    /// Draws with the code open.
    DrawsBesideCode,
    /// Draws with the code closed.
    Draws,
}

/// The tries of one batch of code in one connection: the `base_revision` and the own batches before it.
type Tries = HashMap<String, HashSet<(u64, String)>>;

struct CodeSimulation<'run> {
    network: Simulation<'run>,
    people: [Person; 3],
    tries: [Tries; 3],
    start: Diagram,
    has_typed: bool,
    /// What happened, for the report.
    log: &'run mut Vec<String>,
}

fn shorten(text: &str, length: usize) -> String {
    text.chars().take(length).collect()
}

/// The places of the lines, each with its end.
fn line_places(text: &str) -> Vec<Range<usize>> {
    let mut from = 0;
    let lines = text.split_inclusive('\n').map(|line| {
        let place = from..from + line.len();
        from = place.end;
        place
    });
    lines.collect()
}

/// Every place of `word` with no letter, digit or underscore beside it.
fn word_places(text: &str, word: &str) -> Vec<Range<usize>> {
    let is_part = |character: char| character.is_alphanumeric() || character == '_';
    let places = text
        .match_indices(word)
        .map(|(from, _)| from..from + word.len());
    let is_alone = |place: &Range<usize>| {
        let before = text[..place.start].chars().next_back();
        let after = text[place.end..].chars().next();
        !before.is_some_and(is_part) && !after.is_some_and(is_part)
    };
    places.filter(is_alone).collect()
}

/// The name in the head of a table's block, when it is a plain one.
fn table_name(line: &str) -> Option<&str> {
    let name = line.strip_prefix("Table ")?.split_whitespace().next()?;
    let is_plain = |character: char| character.is_ascii_alphanumeric() || character == '_';
    name.chars().all(is_plain).then_some(name)
}

/// One thing that somebody does to the text; `None` when the text has nothing for it.
fn pick_typing(dice: &mut Dice, text: &str, number: usize) -> Option<Vec<(Range<usize>, String)>> {
    let lines = line_places(text);
    let line = lines.get(dice.below(lines.len().max(1)))?.clone();
    let mut one_with = |is_wanted: &dyn Fn(&str) -> bool| {
        let mut wanted = lines.clone();
        wanted.retain(|place| is_wanted(&text[place.clone()]));
        let place = dice.below(wanted.len().max(1));
        wanted.get(place).cloned()
    };
    let is_column = |line: &str| line.contains(" int");
    let is_table = |line: &str| table_name(line).is_some();
    let is_block = |line: &str| {
        ["Table ", "Enum ", "Ref ", "Note ", "TableGroup "]
            .iter()
            .any(|start| line.starts_with(start))
    };
    let column = one_with(&is_column);
    let table = one_with(&is_table);
    let block = one_with(&is_block);
    // What a change on the canvas wrote.
    let drawn = one_with(&|line| {
        ["made_", "Made up_", "select_"]
            .iter()
            .any(|name| line.contains(name))
    });
    let insert = |place: usize, inserted: String| Some(vec![(place..place, inserted)]);
    match dice.below(17) {
        0 | 1 => insert(column?.end, format!("    added_{number} int // 😀\n")),
        2 => insert(line.end, format!("// remark {number} é\n")),
        3 => insert(line.end, "\n".to_owned()),
        4 => Some(vec![(line, String::new())]),
        5 | 6 => {
            let column = column?;
            let from = column.start + text[column].find(" int")? + 1;
            let other = ["bigint", "text", "varchar(20)"][dice.below(3)];
            Some(vec![(from..from + 3, other.to_owned())])
        }
        7 => {
            // One column of it, so whatever names the column has an error.
            let column = column?;
            let word = text[column.clone()].split_whitespace().next()?;
            let from = column.start + text[column.clone()].find(word)?;
            let end = from + word.len();
            insert(end, format!("_{number}"))
        }
        8 | 9 => {
            let name = table_name(&text[table?])?;
            let places = word_places(text, name).into_iter();
            Some(
                places
                    .map(|place| (place, format!("typed_{number}")))
                    .collect(),
            )
        }
        10 | 11 => {
            let place = match dice.below(2) {
                0 => text.len(),
                _ => block?.start,
            };
            let reference = match one_name(dice, text, &lines) {
                Some(name) => format!("    other_id int [ref: > {name}.id]\n"),
                None => String::new(),
            };
            insert(
                place,
                format!("Table new_{number} {{ // new\n    id int [pk]\n{reference}}}\n\n"),
            )
        }
        12 => {
            let block = block?;
            let rest = &text[block.start..];
            let length = match text[block.clone()].contains('{') {
                true => rest.find("\n}\n")? + 3,
                false => block.len(),
            };
            Some(vec![(block.start..block.start + length, String::new())])
        }
        13 => insert(line.end, format!("    broken_{number} int [\n")),
        14 => {
            let end = line.end - usize::from(text[line].ends_with('\n'));
            insert(end, format!(" // end {number}"))
        }
        15 => Some(vec![(drawn?, String::new())]),
        _ => {
            let places: Vec<usize> = text.char_indices().map(|(place, _)| place).collect();
            let from = dice.below(places.len());
            let to = from + 1 + dice.below(6);
            let to = places.get(to).copied().unwrap_or(text.len());
            Some(vec![(places[from]..to, String::new())])
        }
    }
}

fn one_name(dice: &mut Dice, text: &str, lines: &[Range<usize>]) -> Option<String> {
    let names = lines.iter();
    let names = names.filter_map(|line| table_name(&text[line.clone()]));
    let names: Vec<&str> = names.collect();
    let name = names.get(dice.below(names.len() * 2 + 1))?;
    Some((*name).to_owned())
}

impl<'run> CodeSimulation<'run> {
    fn new(
        seed: u64,
        start: Diagram,
        people: [Person; 3],
        counts: &'run mut Counts,
        log: &'run mut Vec<String>,
    ) -> Self {
        let mut network = Simulation::new(seed, start.clone(), counts);
        for (connection, person) in network.connections.iter_mut().zip(people) {
            connection.steps_left = STEPS_OF_EACH;
            if person != Person::Draws {
                connection.editor.open_code();
            }
        }
        Self {
            network,
            people,
            tries: Default::default(),
            start,
            has_typed: false,
            log,
        }
    }

    fn run(&mut self) {
        while self
            .network
            .connections
            .iter()
            .any(|one| one.steps_left > 0)
        {
            let position = self.network.dice.below(3);
            match self.network.dice.below(20) {
                0..6 => self.make_step(position),
                6..12 => self.serve(position, true),
                12..18 => self.deliver(position),
                18 => self.act(position, |network| {
                    network.connections[position].editor.finish();
                }),
                _ if self.network.connections[position].is_connected => {
                    self.log.push(format!("{position} loses the connection"));
                    self.network.disconnect(position);
                }
                _ => self.connect(position),
            }
        }
        self.settle();
    }

    /// Lets something happen in one editor, and looks at what it sends then.
    fn act(&mut self, position: usize, happen: impl FnOnce(&mut Simulation<'run>)) {
        let count = self.network.connections[position].to_server.len();
        happen(&mut self.network);
        self.network.take_sent(position);
        let sent = self.network.connections[position].to_server.iter();
        for text in sent.skip(count) {
            self.log
                .push(format!("{position} sends {}", shorten(text, 900)));
            if !is_typed_code(text) {
                continue;
            }
            let message: Value = serde_json::from_str(text).expect("a message");
            let batch_id = message["batch_id"].as_str().expect("an id").to_owned();
            let own_waiting = message["own_waiting"].as_array().expect("a list").iter();
            let own_waiting: Vec<String> =
                own_waiting.map(|own| own["batch_id"].to_string()).collect();
            let base_revision = message["base_revision"].as_u64().expect("a revision");
            let tries = self.tries[position].entry(batch_id).or_default();
            if !tries.is_empty() {
                self.network.counts.add("sent again");
            }
            // The server would answer the same for ever.
            assert!(
                tries.insert((base_revision, own_waiting.join(" "))),
                "{position} sends the same code again: {text}"
            );
        }
    }

    /// The editor reads what there is to read at once, in a worker that takes its time, or not yet.
    fn let_read(&mut self, position: usize) {
        let turn = self.network.dice.below(4);
        self.act(position, |network| {
            let editor = &mut network.connections[position].editor;
            match turn {
                0 => editor.start_reading(),
                1 => {}
                _ => drop(editor.finish()),
            }
        });
    }

    fn make_step(&mut self, position: usize) {
        if self.network.connections[position].steps_left == 0 {
            return;
        }
        if self.people[position] == Person::Types && self.network.dice.below(10) >= 3 {
            self.type_something(position);
        } else {
            self.log.push(format!("{position} draws, undoes or redoes"));
            self.act(position, |network| network.make_step(position));
        }
        self.let_read(position);
    }

    fn type_something(&mut self, position: usize) {
        self.has_typed = true;
        let is_read_before = self.network.dice.is_one_in(2);
        self.act(position, |network| {
            let connection = &mut network.connections[position];
            connection.steps_left -= 1;
            // The editor hears of a text that was written again before anybody can type in it.
            if is_read_before || connection.editor.is_text_due() {
                connection.editor.finish();
            }
        });
        let Simulation {
            dice, connections, ..
        } = &mut self.network;
        let connection = &mut connections[position];
        if connection.editor.has_unsent_code() && dice.is_one_in(3) {
            self.network.counts.add("given up");
            self.log.push(format!("{position} gives up"));
            self.act(position, |network| {
                network.connections[position].editor.take_unsent_code_away();
            });
            return;
        }
        connection.number += 1;
        let (text, number) = (connection.editor.code().to_owned(), connection.number);
        let mut picked = (0..20).filter_map(|_| pick_typing(dice, &text, number));
        let edits = picked.next();
        let edits = edits.unwrap_or_else(|| vec![(0..0, format!("// first {number}\n"))]);
        for (place, insert) in &edits {
            let line = format!("{position} types {insert:?} for {:?}", &text[place.clone()]);
            self.log.push(line);
        }
        self.network.counts.add("typed");
        self.act(position, |network| {
            network.connections[position].editor.type_in_places(&edits);
        });
    }

    /// Lets the server take the next message of one editor, and looks at its text then.
    fn serve(&mut self, position: usize, may_refuse: bool) {
        let connection = &mut self.network.connections[position];
        let Some(text) = connection.to_server.front() else {
            return;
        };
        let is_code = is_typed_code(text);
        if may_refuse && is_code && self.network.dice.is_one_in(12) {
            let refusal = Server::refuse_place(text);
            connection.to_server.pop_front();
            connection.to_editor.push_back(refusal.text().to_owned());
            self.network.counts.add("place refused");
            self.log.push(format!("{position} is refused a place"));
            return;
        }
        let batch_count = self.network.server.batch_count();
        let short_way_count = self.network.server.document.short_way_count();
        self.network.serve(position, may_refuse);
        if self.network.server.batch_count() > batch_count {
            let batch = self.network.server.batches().last().expect("a batch");
            self.log
                .push(format!("server: {position}, {}", shorten(batch, 1_500)));
            let counts = &mut self.network.counts;
            counts.add(if is_code {
                "code taken"
            } else {
                "drawing taken"
            });
            if self.network.server.document.short_way_count() > short_way_count {
                counts.add("followed the short way");
            }
            self.check_text();
            return;
        }
        let answers = &self.network.connections[position].to_editor;
        let answer = answers.back().map_or("nothing", String::as_str);
        let line = format!("server to {position}: {}", shorten(answer, 600));
        self.log.push(line);
        let counts = &mut self.network.counts;
        if !answer.contains(r#""type":"refused""#) {
            counts.add("answered again");
        } else if is_code {
            counts.add("code refused");
        }
    }

    /// The server's text says what its diagram has, and there is none before somebody typed one.
    fn check_text(&mut self) {
        let diagram = self.network.server.document.diagram();
        let Some(text) = &diagram.dbml_text else {
            return;
        };
        assert!(
            self.has_typed || self.start.dbml_text.is_some(),
            "nobody typed this text:\n{text}"
        );
        let read = read_beside(text, diagram);
        let differing = differing_ids(&read.schema, &diagram.schema);
        if !read.has_errors() && differing.is_empty() {
            return;
        }
        // Two tables can have one name, which no text says.
        assert!(
            !can_be_said(diagram),
            "the text says something else: {:?} {differing:?}\n{text}",
            read.diagnostics
        );
        self.network.counts.add("cannot be said");
    }

    fn deliver(&mut self, position: usize) {
        let Some(text) = self.network.connections[position].to_editor.front() else {
            return;
        };
        let message: Value = serde_json::from_str(text).expect("a message");
        self.log.push(format!(
            "{position} gets {} {}",
            message["type"], message["batch_id"]
        ));
        self.act(position, |network| network.deliver(position));
        self.let_read(position);
    }

    fn connect(&mut self, position: usize) {
        self.log.push(format!("{position} is back"));
        self.tries[position].clear();
        self.act(position, |network| network.connect(position));
        self.let_read(position);
    }

    /// Brings everything to everybody. Whoever still has code that does not fit gives it up.
    fn settle(&mut self) {
        for position in 0..3 {
            if !self.network.connections[position].is_connected {
                self.connect(position);
            }
        }
        for _ in 0..10 {
            self.exchange();
            let mut has_unsent_code = false;
            for position in 0..3 {
                let editor = &mut self.network.connections[position].editor;
                if editor.has_unsent_code() {
                    has_unsent_code = true;
                    self.log.push(format!("{position} gives up at the end"));
                    self.act(position, |network| {
                        network.connections[position].editor.take_unsent_code_away();
                    });
                }
            }
            if !has_unsent_code {
                return;
            }
        }
        panic!("somebody's code is never sent");
    }

    fn exchange(&mut self) {
        for _ in 0..10_000 {
            let connections = self.network.connections.iter();
            let mut on_their_way = connections.map(|one| one.to_server.len() + one.to_editor.len());
            if on_their_way.any(|count| count > 0) {
                let position = self.network.dice.below(3);
                if self.network.dice.is_one_in(2) {
                    self.serve(position, false);
                } else {
                    self.deliver(position);
                }
                continue;
            }
            for position in 0..3 {
                self.act(position, |network| {
                    network.connections[position].editor.finish();
                });
            }
            let mut connections = self.network.connections.iter();
            if connections.all(|one| one.to_server.is_empty()) {
                return;
            }
        }
        panic!("they never stop sending");
    }

    /// Every copy is the server's document, byte for byte, and so is the code on every screen.
    fn check_copies(&mut self, seed: u64) {
        if let Err(difference) = self.network.compare_copies(seed) {
            panic!("{difference}");
        }
        let diagram = self.network.server.document.diagram();
        let kept = diagram.dbml_text.clone();
        let text = kept.unwrap_or_else(|| shown_text(diagram));
        for (position, connection) in self.network.connections.iter().enumerate() {
            if self.people[position] != Person::Draws {
                assert_eq!(connection.editor.code(), text, "the code of {position}");
            }
        }
        self.check_copy_without_reader();
    }

    /// Runs what the server stored once more, on a copy that reads no code.
    fn check_copy_without_reader(&self) {
        let server = &self.network.server;
        let first_revision = server.document.revision() - server.batch_count() as u64;
        let mut copy = LiveDocument::new(self.start.clone(), first_revision);
        for text in server.batches() {
            let batch: Value = serde_json::from_str(text).expect("a batch");
            let created_ids: Vec<String> =
                serde_json::from_value(batch["created_ids"].clone()).expect("ids");
            let code_changes: Option<Vec<TextChange>> =
                serde_json::from_value(batch["code_changes"].clone()).expect("changes");
            let updated_at = batch["updated_at"].as_str().expect("a time");
            let run = if batch["operations"].is_null() {
                let schema_change: TypedChange =
                    serde_json::from_value(batch["schema_change"].clone()).expect("a change");
                copy.run_code(CodeBatch {
                    schema_change: &schema_change,
                    code_changes: code_changes.as_deref().expect("changes of the code"),
                    created_ids: &created_ids,
                    updated_at,
                    first_text: None,
                })
            } else {
                let batch = LiveBatch {
                    operations: &batch["operations"],
                    created_ids: &created_ids,
                    updated_at,
                    code_changes: code_changes.as_deref(),
                };
                copy.run(batch, &mut || unreachable!("the batch has its ids"))
            };
            if let Err(failure) = run {
                panic!(
                    "a copy without a reader: {failure:?}\n{}",
                    shorten(text, 2_000)
                );
            }
        }
        assert!(
            copy.to_json() == server.document.to_json(),
            "a copy without a reader differs"
        );
    }
}

/// The diagram and the people of a run.
fn choose_run(seed: u64, whole: &Diagram) -> (Diagram, [Person; 3]) {
    use Person::{Draws, DrawsBesideCode, Types};
    match seed % 10 {
        0 | 5 => (diagram(), [DrawsBesideCode, Draws, DrawsBesideCode]),
        1 | 6 => (diagram(), [Types, DrawsBesideCode, Types]),
        2 | 7 => (diagram_with_text(SHOP), [Types, Types, Draws]),
        3 | 8 => (diagram_with_text(SHOP), [Types; 3]),
        4 => (diagram_with_text(SHOP), [Types, DrawsBesideCode, Draws]),
        // Reading this one takes longer.
        _ => (whole.clone(), [Types, DrawsBesideCode, Draws]),
    }
}

struct FailedRun {
    seed: u64,
    message: String,
    log: Vec<String>,
}

fn check_runs(first_seed: u64) {
    let whole = diagram_of_whole_text();
    let only_seed: Option<u64> = std::env::var("LIVE_RUN_SEED")
        .ok()
        .and_then(|seed| seed.parse().ok());
    let seeds = first_seed..first_seed + RUN_COUNT;
    let mut counts = Counts::default();
    let mut failed: Vec<FailedRun> = Vec::new();
    for seed in seeds.filter(|seed| only_seed.is_none_or(|only_seed| only_seed == *seed)) {
        println!("seed {seed}");
        let (start, people) = choose_run(seed, &whole);
        let mut log = Vec::new();
        let run = catch_unwind(AssertUnwindSafe(|| {
            let mut simulation = CodeSimulation::new(seed, start, people, &mut counts, &mut log);
            simulation.run();
            simulation.check_copies(seed);
        }));
        if let Err(panic) = run {
            let message = panic.downcast_ref::<String>().cloned();
            let message = message.or_else(|| panic.downcast_ref::<&str>().map(|&one| one.into()));
            failed.push(FailedRun {
                seed,
                message: message.unwrap_or_default(),
                log,
            });
        }
    }
    println!("{:?}", counts.others);
    failed.sort_by_key(|run| run.log.len());
    for run in failed.iter().take(2) {
        println!("== seed {}\n{}", run.seed, run.log.join("\n"));
    }
    for run in &failed {
        println!("-- seed {}: {}", run.seed, shorten(&run.message, 900));
    }
    let failed_seeds: Vec<u64> = failed.iter().map(|run| run.seed).collect();
    assert!(failed.is_empty(), "these runs failed: {failed_seeds:?}");
    if only_seed.is_some() {
        return;
    }
    for name in [
        "typed",
        "given up",
        "undone",
        "redone",
        "code taken",
        "code refused",
        "followed the short way",
        "place refused",
        "sent again",
        "answered again",
        "disconnected",
    ] {
        let count = counts.others.get(name).copied().unwrap_or_default();
        assert!(count >= 20, "{name}: only {count} times");
    }
}

// AC: RT-06.3
// AC: RT-06.6
#[test]
fn code_and_drawings_end_equal_in_the_first_250_runs() {
    check_runs(0);
}

// AC: RT-06.3
// AC: RT-06.6
#[test]
fn code_and_drawings_end_equal_in_the_second_250_runs() {
    check_runs(RUN_COUNT);
}

// AC: RT-06.3
// AC: RT-06.6
#[test]
fn code_and_drawings_end_equal_in_the_third_250_runs() {
    check_runs(2 * RUN_COUNT);
}

// AC: RT-06.3
// AC: RT-06.6
#[test]
fn code_and_drawings_end_equal_in_the_last_250_runs() {
    check_runs(3 * RUN_COUNT);
}
