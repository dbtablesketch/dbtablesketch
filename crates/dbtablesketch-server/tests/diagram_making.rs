//! Making a document from SQL, DBML or a patch as the app's import does (AP-06.4), without a database.

mod common;

use std::fs;
use std::path::Path;
use std::sync::Arc;

use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::geometry::{IndexEntries, IndexEntry, ViewOptions};
use dbtablesketch_core::model::{Diagram, Dialect};
use dbtablesketch_server::features::diagram_making::{
    DiagramCounts, DiagramInput, MadeDiagram, MakingError, RefusalReason, RefusedInput,
    make_diagram,
};
use dbtablesketch_server::features::diagrams::routes::DEFAULT_MAX_DIAGRAM_BYTES;
use serde_json::{Value, json};

use common::FixedClock;
use sql_fixture_counts::{EXPECTED_COUNTS, sql_fixture_folder};

#[path = "../../dbtablesketch-core/tests/common/sql_fixture_counts.rs"]
mod sql_fixture_counts;

async fn try_to_make(
    input: DiagramInput,
    name: Option<&str>,
    dialect: Option<Dialect>,
) -> Result<MadeDiagram, MakingError> {
    let clock = Arc::new(FixedClock::default());
    let name = name.map(str::to_string);
    make_diagram(input, name, dialect, clock, DEFAULT_MAX_DIAGRAM_BYTES).await
}

async fn made_from(input: DiagramInput, dialect: Option<Dialect>) -> MadeDiagram {
    try_to_make(input, None, dialect)
        .await
        .unwrap_or_else(|error| panic!("the diagram is made: {error:?}"))
}

async fn refusal_of(input: DiagramInput, dialect: Option<Dialect>) -> RefusedInput {
    match try_to_make(input, None, dialect).await {
        Err(MakingError::Refused(refused)) => refused,
        other => panic!("the input is refused, not {other:?}"),
    }
}

fn sql(text: &str) -> DiagramInput {
    DiagramInput::Sql(text.to_string())
}

fn dbml(text: &str) -> DiagramInput {
    DiagramInput::Dbml(text.to_string())
}

fn diagram_of(made: &MadeDiagram) -> Diagram {
    read_document(made.document.as_bytes())
        .expect("the document reads")
        .diagram
}

/// The names of the tables that overlap another one.
fn overlapping_tables(diagram: &Diagram) -> Vec<String> {
    let entries = IndexEntries::new(diagram, ViewOptions::default());
    let boxes: Vec<IndexEntry> = diagram
        .schema
        .tables
        .iter()
        .map(|table| entries.entry_for(&table.id).expect("a table has a box"))
        .collect();
    let mut overlapping = Vec::new();
    for (index, first) in boxes.iter().enumerate() {
        for second in &boxes[index + 1..] {
            if first.x < second.x + second.w
                && second.x < first.x + first.w
                && first.y < second.y + second.h
                && second.y < first.y + first.h
            {
                overlapping.push(format!("{} and {}", first.name, second.name));
            }
        }
    }
    overlapping
}

fn link_operations() -> Vec<Value> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/link-patch/blog.link.json");
    let text = fs::read_to_string(path).expect("the fixture can be read");
    let mut link: Value = serde_json::from_str(&text).expect("the fixture is JSON");
    serde_json::from_value(link["ops"].take()).expect("the link has operations")
}

// AC: AP-06.4
#[tokio::test]
async fn ap_06_4_every_sql_fixture_has_the_counts_of_the_import_and_no_tables_overlap() {
    for (fixture_path, expected) in EXPECTED_COUNTS {
        let text = fs::read_to_string(sql_fixture_folder().join(fixture_path))
            .unwrap_or_else(|error| panic!("{fixture_path} can be read: {error}"));
        let made = made_from(DiagramInput::Sql(text), None).await;
        let expected = DiagramCounts {
            tables: expected.tables,
            columns: expected.columns,
            relationships: expected.relationships,
            indexes: expected.indexes,
        };
        assert_eq!(made.counts, expected, "{fixture_path}");
        let overlapping = overlapping_tables(&diagram_of(&made));
        assert!(overlapping.is_empty(), "{fixture_path}: {overlapping:?}");
    }
}

// AC: AP-06.4
#[tokio::test]
async fn ap_06_4_dbml_and_a_patch_are_laid_out_too() {
    let text = "Table users {\n  id int [pk]\n}\nTable posts {\n  id int [pk]\n  user_id int [ref: > users.id]\n}\n";
    let made = made_from(dbml(text), None).await;
    assert_eq!((made.counts.tables, made.counts.relationships), (2, 1));
    assert_eq!(overlapping_tables(&diagram_of(&made)), Vec::<String>::new());

    let made = made_from(
        DiagramInput::Patch(link_operations()),
        Some(Dialect::Mariadb),
    )
    .await;
    assert_eq!(made.dialect, Dialect::Mariadb);
    assert!(made.counts.tables >= 2);
    assert_eq!(overlapping_tables(&diagram_of(&made)), Vec::<String>::new());
}

#[tokio::test]
async fn the_dialect_is_the_one_asked_for_or_the_one_the_text_shows() {
    let postgresql = "CREATE TABLE users (id serial, data jsonb DEFAULT '{}'::jsonb);";
    let plain = "CREATE TABLE users (id int);";
    let named = "Project shop {\n  database_type: 'PostgreSQL'\n}\nTable users {\n  id int\n}\n";
    let unnamed = "Table users {\n  id int\n}\n";
    let cases = [
        (sql(postgresql), None, Dialect::Postgresql),
        (sql(plain), None, Dialect::Mysql),
        (sql(plain), Some(Dialect::Sqlite), Dialect::Sqlite),
        (dbml(named), None, Dialect::Postgresql),
        (dbml(named), Some(Dialect::Mariadb), Dialect::Mariadb),
        (dbml(unnamed), None, Dialect::Mysql),
    ];
    for (input, asked_for, expected) in cases {
        let case = format!("{input:?} as {asked_for:?}");
        let made = made_from(input, asked_for).await;
        assert_eq!(made.dialect, expected, "{case}");
        assert_eq!(diagram_of(&made).dialect, expected, "{case}");
    }
}

#[tokio::test]
async fn the_name_given_wins_and_without_one_the_diagram_has_a_plain_one() {
    let named_patch = || {
        let mut operations = link_operations();
        operations.push(json!({ "op": "diagram.update", "set": { "name": "From the patch" } }));
        DiagramInput::Patch(operations)
    };
    let cases = [
        (
            sql("CREATE TABLE users (id int);"),
            None,
            "Imported diagram",
        ),
        (sql("CREATE TABLE users (id int);"), Some("Shop"), "Shop"),
        (named_patch(), None, "From the patch"),
        (named_patch(), Some("Shop"), "Shop"),
    ];
    for (input, name, expected) in cases {
        let made = try_to_make(input, name, Some(Dialect::Mysql))
            .await
            .expect("the diagram is made");
        assert_eq!(diagram_of(&made).name, expected);
    }
}

#[tokio::test]
async fn what_the_import_leaves_out_comes_with_its_line() {
    let text = "CREATE TABLE users (id int);\nCREATE TABLE broken (id int DEFAULT (1 +);\n\nCREATE VIEW names AS SELECT id FROM users;";
    let made = made_from(sql(text), Some(Dialect::Mysql)).await;
    assert_eq!(made.counts.tables, 1);
    let warned: Vec<_> = made.warnings.iter().map(|warning| warning.line).collect();
    let skipped: Vec<_> = made.skipped.iter().map(|skipped| skipped.line).collect();
    assert_eq!(warned, [Some(2)]);
    assert_eq!(skipped, [Some(2), Some(4)]);
}

#[tokio::test]
async fn an_input_that_makes_no_diagram_says_why_and_where() {
    let refused = refusal_of(dbml("Table users {\n  id int\n"), None).await;
    assert_eq!(refused.reason, RefusalReason::Unreadable);
    assert!(refused.line.is_some() && refused.column.is_some());

    // A Rails schema is no input here, so it is read as the SQL it was sent as.
    let rails = "ActiveRecord::Schema[8.0].define(version: 1) do\n  create_table \"users\" do |t|\n    t.string \"name\"\n  end\nend\n";
    for text in ["", "SELECT 1;", rails] {
        let refused = refusal_of(sql(text), None).await;
        assert_eq!(refused.reason, RefusalReason::NoTables, "{text}");
    }

    let mut operations = link_operations();
    let failing_index = operations.len() as u64;
    operations.push(json!({ "op": "table.delete", "id": "no such table" }));
    let refused = refusal_of(
        DiagramInput::Patch(operations.clone()),
        Some(Dialect::Mysql),
    )
    .await;
    assert_eq!(refused.reason, RefusalReason::UnknownObject);
    assert_eq!(refused.operation_index, Some(failing_index));
    let refused = refusal_of(DiagramInput::Patch(operations), None).await;
    assert_eq!(refused.reason, RefusalReason::NoDialect);

    let refused = refusal_of(DiagramInput::Sql(" ".repeat(10 * 1024 * 1024 + 1)), None).await;
    assert_eq!(refused.reason, RefusalReason::TooLarge);
}

/// The operations of a table with a megabyte of rows and of ten thousand copies of it, which would be ten
/// gigabytes: a patch of two megabytes.
fn many_copies_of_many_rows() -> Vec<Value> {
    let rows: Vec<Value> = (0..1_000).map(|_| json!(["a".repeat(1_000)])).collect();
    let table = json!({ "op": "table.add", "table": { "id": "logs", "name": "logs",
        "columns": [{ "id": "line", "name": "line" }],
        "records": { "columns": ["line"], "rows": rows } } });
    let copies = (0..10_000).map(|number| {
        json!({ "op": "table.duplicate", "id": "logs", "new_id": format!("copy-{number}"),
            "id_map": { "line": format!("line-{number}") } })
    });
    [table].into_iter().chain(copies).collect()
}

// AC: AP-10.5
#[tokio::test]
async fn ap_10_5_a_patch_that_copies_a_large_table_again_and_again_ends_early() {
    // The memory of this machine would not take all of it, so it is refused on the way.
    let made = make_diagram(
        DiagramInput::Patch(many_copies_of_many_rows()),
        None,
        Some(Dialect::Mysql),
        Arc::new(FixedClock::default()),
        1_000_000,
    )
    .await;
    let Err(MakingError::Refused(refused)) = made else {
        panic!("the patch is refused, not {made:?}");
    };
    assert_eq!(refused.reason, RefusalReason::TooLarge);
    // A megabyte for the diagram and ten for the patch: the table and nine copies fit.
    let operation_index = refused.operation_index.expect("the operation is known");
    assert!((9..=12).contains(&operation_index), "{operation_index}");

    // Two copies are nothing unusual.
    let few: Vec<Value> = many_copies_of_many_rows().into_iter().take(3).collect();
    let made = made_from(DiagramInput::Patch(few), Some(Dialect::Mysql)).await;
    assert_eq!(made.counts.tables, 3);
}
