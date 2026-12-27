//! How long deleting every table of a large diagram takes, and taking it back and making it again
//! (RT-05.7): the recorder alone, and the whole requests with what follows a change:
//!
//! ```text
//! cargo run --release -p dbtablesketch-core --example undo_speed
//! ```

use std::time::Instant;

use dbtablesketch_core::defaults::{NewDiagram, new_diagram};
use dbtablesketch_core::editing::{RevertMode, revert_changes, run_operations, turn_back};
use dbtablesketch_core::file_format::write_document;
use dbtablesketch_core::model::{Diagram, Dialect, SchemaSection, TableLayout};
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Map, Value, json};

const TABLE_COUNT: usize = 2_000;
const COLUMN_COUNT: usize = 10;
const RUN_COUNT: usize = 20;

/// 2,000 tables of 10 columns, each with a relationship to the next, all with a place.
fn large_diagram() -> Diagram {
    let bigint = json!({ "name": "bigint", "params": [], "array_dims": 0 });
    let columns = |table: usize| -> Vec<Value> {
        (0..COLUMN_COUNT)
            .map(|column| {
                json!({
                    "id": format!("column-{table}-{column}"), "name": format!("column_{column}"),
                    "type": bigint, "nullable": false, "primary_key": column == 0,
                    "unique": false, "auto_increment": false, "identity": null,
                    "unsigned": false, "default": null, "checks": [], "comment": "",
                })
            })
            .collect()
    };
    let tables: Vec<Value> = (0..TABLE_COUNT)
        .map(|table| {
            json!({
                "id": format!("table-{table}"), "schema_id": null,
                "name": format!("table_{table}"), "alias": null, "comment": "", "color": null,
                "group_id": null, "columns": columns(table), "indexes": [], "checks": [],
                "records": null,
            })
        })
        .collect();
    let relationships: Vec<Value> = (0..TABLE_COUNT - 1)
        .map(|table| {
            let next = table + 1;
            json!({
                "id": format!("relationship-{table}"), "name": null, "kind": "many_to_one",
                "from": {
                    "table_id": format!("table-{table}"),
                    "column_ids": [format!("column-{table}-1")],
                },
                "to": {
                    "table_id": format!("table-{next}"),
                    "column_ids": [format!("column-{next}-0")],
                },
                "from_optional": false, "to_optional": false, "on_delete": null,
                "on_update": null, "color": null, "comment": "",
            })
        })
        .collect();
    let mut diagram = new_diagram(NewDiagram {
        id: "diagram".to_string(),
        name: "Large".to_string(),
        dialect: Dialect::Postgresql,
        settings: &Map::new(),
        now: "2026-12-27T00:00:00.000Z".to_string(),
        app_version: "0.0.0".to_string(),
    })
    .expect("a new diagram");
    diagram.schema = serde_json::from_value::<SchemaSection>(json!({
        "schemas": [], "enums": [], "tables": tables, "relationships": relationships,
        "groups": [], "notes": [],
    }))
    .expect("a schema");
    for (position, table) in diagram.schema.tables.iter().enumerate() {
        let place = TableLayout {
            x: (position % 50) as f64 * 300.0,
            y: (position / 50) as f64 * 400.0,
            width: 240.0,
            collapsed: false,
            locked: false,
        };
        diagram.layout.tables.insert(table.id.clone(), place);
    }
    diagram
}

/// Prints the median and the fastest time of a step, since other work on the computer only makes a
/// run slower.
fn print_times(step: &str, mut milliseconds: Vec<f64>) {
    milliseconds.sort_by(f64::total_cmp);
    println!(
        "{step:<16} {:>9.3} ms, fastest {:>9.3} ms",
        milliseconds[milliseconds.len() / 2],
        milliseconds[0]
    );
}

/// Runs a step and adds its milliseconds to `times`.
fn timed<Made>(times: &mut Vec<f64>, run: impl FnOnce() -> Made) -> Made {
    let start = Instant::now();
    let made = run();
    times.push(start.elapsed().as_secs_f64() * 1_000.0);
    made
}

/// The operations on the document and their undo steps, without the core around them.
fn measure_recorder(diagram: &Diagram, operations: &[Value]) {
    let (mut deletes, mut roll_backs, mut undos) = (Vec::new(), Vec::new(), Vec::new());
    let mut document = diagram.clone();
    for run in 0..RUN_COUNT * 2 {
        let mut no_new_ids = || unreachable!("deleting makes no objects");
        let batch = timed(&mut deletes, || {
            run_operations(&mut document, operations, &mut no_new_ids, &[])
        });
        let batch = batch.expect("the tables are deleted");
        assert!(document.schema.tables.is_empty());
        // In turns, so both meet the same computer. An undo rolls back while nobody else edits, and
        // compares with what somebody else did once they do.
        if run % 2 == 0 {
            timed(&mut roll_backs, || {
                turn_back(&mut document, batch.undo_steps)
            });
        } else {
            let undone = timed(&mut undos, || {
                revert_changes(&mut document, &batch.undo_steps, RevertMode::Fields)
            });
            assert!(undone.is_ok_and(|(reverted, _)| reverted.is_complete));
        }
        assert!(document == *diagram, "undo brings back every table");
    }
    print_times("recorder delete", deletes);
    print_times("roll back", roll_backs);
    print_times("recorder undo", undos);
}

/// A clock and bytes for the core.
struct Environment;

impl CoreEnvironment for Environment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

/// The requests the editor sends.
fn measure_requests(diagram: &Diagram, operations: &[Value]) {
    let mut core = Core::new("0.0.0");
    let mut send = |request_type: &str, payload: Value| {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        let messages = core.handle_message(&request, &mut Environment);
        let answer = messages.last().expect("an answer");
        assert_eq!(answer["ok"], true, "{answer}");
    };
    let bytes = Bytes(write_document(diagram).into_bytes()).into_json();
    send("open", json!({ "bytes": bytes, "format": "dbtablesketch" }));
    let (mut deletes, mut undos, mut redos) = (Vec::new(), Vec::new(), Vec::new());
    for _ in 0..RUN_COUNT {
        let payload = json!({ "label": "Delete", "merge_key": null, "ops": operations });
        timed(&mut deletes, || send("apply", payload));
        timed(&mut undos, || send("undo", json!({})));
        timed(&mut redos, || send("redo", json!({})));
        send("undo", json!({}));
    }
    print_times("request delete", deletes);
    print_times("request undo", undos);
    print_times("request redo", redos);
}

fn main() {
    let diagram = large_diagram();
    let ids: Vec<&str> = (diagram.schema.tables.iter())
        .map(|table| table.id.as_str())
        .collect();
    // One operation for each table leaves out the look at every id that `objects.delete` takes
    // before each one, which hides what the recorder costs.
    let table_deletes: Vec<Value> = (ids.iter())
        .map(|id| json!({ "op": "table.delete", "id": id }))
        .collect();
    let selection_delete = [json!({ "op": "objects.delete", "ids": ids })];
    println!("{TABLE_COUNT} tables, median and fastest of {RUN_COUNT} runs");
    measure_recorder(&diagram, &table_deletes);
    measure_requests(&diagram, &selection_delete);
}
