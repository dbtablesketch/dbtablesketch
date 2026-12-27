//! The diagram that the examples measure with.

use dbtablesketch_core::defaults::{NewDiagram, new_diagram};
use dbtablesketch_core::model::{Diagram, Dialect, SchemaSection, TableLayout};
use serde_json::{Map, Value, json};

/// How many tables it has.
pub const TABLE_COUNT: usize = 2_000;
const COLUMN_COUNT: usize = 10;

/// The diagram with [`TABLE_COUNT`] tables.
pub fn large_diagram() -> Diagram {
    diagram_with_tables(TABLE_COUNT)
}

/// Tables of 10 columns, each with a relationship to the next, all with a place.
pub fn diagram_with_tables(table_count: usize) -> Diagram {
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
    let tables: Vec<Value> = (0..table_count)
        .map(|table| {
            json!({
                "id": format!("table-{table}"), "schema_id": null,
                "name": format!("table_{table}"), "alias": null, "comment": "", "color": null,
                "group_id": null, "columns": columns(table), "indexes": [], "checks": [],
                "records": null,
            })
        })
        .collect();
    let relationships: Vec<Value> = (0..table_count - 1)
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
