//! Inputs made to break a parser: each is answered, and the same process goes on (AP-10.7). A stack that
//! overflows would end this test binary, not fail one test.

mod common;

use std::sync::Arc;

use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::model::Dialect;
use dbtablesketch_server::features::diagram_making::{
    DiagramInput, MadeDiagram, MakingError, RefusalReason, make_diagram,
};
use dbtablesketch_server::features::diagrams::routes::DEFAULT_MAX_DIAGRAM_BYTES;
use serde_json::{Value, json};

use common::FixedClock;
use common::sharing_server::LIBRARY_DOCUMENT;

const LEVELS: usize = 100_000;

async fn try_to_make(
    input: DiagramInput,
    dialect: Option<Dialect>,
) -> Result<MadeDiagram, MakingError> {
    let clock = Arc::new(FixedClock::default());
    make_diagram(input, None, dialect, clock, DEFAULT_MAX_DIAGRAM_BYTES).await
}

/// `opening` and `closing` around `inside`, 100,000 times.
fn nested(opening: &str, inside: &str, closing: &str) -> String {
    format!(
        "{}{inside}{}",
        opening.repeat(LEVELS),
        closing.repeat(LEVELS)
    )
}

fn table_with_default(expression: &str) -> String {
    format!("CREATE TABLE deep (id int, total int DEFAULT {expression});")
}

/// The input is answered, with a diagram or a refusal, never with a failure of the server.
async fn assert_answered(title: &str, input: DiagramInput, dialect: Option<Dialect>) {
    if let Err(MakingError::Failed(error)) = try_to_make(input, dialect).await {
        panic!("{title} for {dialect:?}: {error:?}");
    }
}

// AC: AP-10.7
#[tokio::test]
async fn ap_10_7_a_statement_that_goes_too_deep_is_skipped_and_the_rest_is_read() {
    let deep_statements = [
        ("brackets", table_with_default(&nested("(", "1", ")"))),
        (
            "a chain of sums",
            table_with_default(&("1 + ".repeat(LEVELS) + "1")),
        ),
        (
            "a chain of conditions",
            format!(
                "CREATE TABLE deep (id int, CHECK ({}id > 0));",
                "id > 0 AND ".repeat(LEVELS)
            ),
        ),
        (
            "chained queries",
            format!(
                "CREATE TABLE deep AS {}SELECT 1, 1;",
                "SELECT 1, 1 UNION ".repeat(LEVELS)
            ),
        ),
        (
            "signs before a number",
            table_with_default(&("- ".repeat(LEVELS) + "1")),
        ),
    ];
    for dialect in Dialect::ALL {
        for (title, statement) in &deep_statements {
            let text = format!("CREATE TABLE users (id int);\n{statement}\n");
            let made = try_to_make(DiagramInput::Sql(text), Some(dialect))
                .await
                .unwrap_or_else(|error| panic!("{title} for {dialect:?}: {error:?}"));
            assert_eq!(made.counts.tables, 1, "{title} for {dialect:?}");
            assert_eq!(made.skipped.len(), 1, "{title} for {dialect:?}");
            assert_eq!(made.skipped[0].line, Some(2), "{title} for {dialect:?}");
        }
    }
}

// AC: AP-10.7
#[tokio::test]
async fn ap_10_7_a_statement_just_within_the_limit_is_read() {
    let sums = table_with_default(&("1 + ".repeat(4_900) + "1"));
    let dimensions = format!("CREATE TABLE deep (id int{});", "[]".repeat(9_900));
    let cases = [
        (Dialect::Mysql, &sums),
        (Dialect::Postgresql, &sums),
        (Dialect::Postgresql, &dimensions),
    ];
    for (dialect, text) in cases {
        let made = try_to_make(DiagramInput::Sql(text.clone()), Some(dialect))
            .await
            .unwrap_or_else(|error| panic!("{dialect:?}: {error:?}"));
        assert_eq!(made.counts.tables, 1, "{dialect:?}");
        assert!(made.skipped.is_empty(), "{dialect:?}: {:?}", made.warnings);
    }
}

// AC: AP-10.7
#[tokio::test]
async fn ap_10_7_sql_alone_that_goes_too_deep_is_refused() {
    let text = table_with_default(&nested("(", "1", ")"));
    match try_to_make(DiagramInput::Sql(text), None).await {
        Err(MakingError::Refused(refused)) => {
            assert_eq!(refused.reason, RefusalReason::NoTables);
        }
        other => panic!("the text is refused, not {other:?}"),
    }
}

// AC: AP-10.7
#[tokio::test]
async fn ap_10_7_every_other_deep_text_is_answered() {
    let sql_texts = [
        ("nested comments", nested("/*", " ", "*/")),
        (
            "a table in nested comments",
            format!("CREATE TABLE a (id int {});", nested("/*", " ", "*/")),
        ),
        (
            "array dimensions",
            format!("CREATE TABLE a (id int{});", "[]".repeat(LEVELS)),
        ),
        (
            "nested array types",
            format!("CREATE TABLE a (id {});", nested("ARRAY<", "int", ">")),
        ),
        ("arrays of JSON", nested("[", "", "]")),
        ("brackets that never close", "(".repeat(LEVELS)),
        ("brackets that never opened", ")".repeat(LEVELS)),
    ];
    for dialect in Dialect::ALL {
        for (title, text) in &sql_texts {
            assert_answered(title, DiagramInput::Sql(text.clone()), Some(dialect)).await;
        }
    }

    let dbml_texts = [
        ("braces", nested("{", "", "}")),
        ("tables in tables", nested("Table a {\n", "", "}\n")),
        (
            "blocks in a table",
            format!("Table a {{\n{}}}\n", nested("indexes {\n", "", "}\n")),
        ),
        (
            "brackets of a type",
            format!("Table a {{\n  id int{}\n}}\n", nested("(", "1", ")")),
        ),
        (
            "brackets of settings",
            format!("Table a {{\n  id int {}\n}}\n", nested("[", "pk", "]")),
        ),
        (
            "array dimensions",
            format!("Table a {{\n  id int{}\n}}\n", "[]".repeat(LEVELS)),
        ),
    ];
    for (title, text) in dbml_texts {
        assert_answered(title, DiagramInput::Dbml(text), None).await;
    }

    // The same process still makes a diagram.
    let next = DiagramInput::Sql("CREATE TABLE users (id int);".to_string());
    let made = try_to_make(next, None).await.expect("the diagram is made");
    assert_eq!(made.counts.tables, 1);
}

// AC: AP-10.7
#[test]
fn ap_10_7_json_that_goes_too_deep_is_no_patch_and_no_document() {
    let arrays = nested("[", "", "]");
    let patch = format!("{{ \"ops\": {arrays} }}");
    assert!(serde_json::from_str::<Value>(&patch).is_err());
    let document = format!("{{ \"format\": \"dbtablesketch\", \"schema\": {arrays} }}");
    assert!(read_document(document.as_bytes()).is_err());
}

// AC: AP-10.7
#[tokio::test]
async fn ap_10_7_a_document_and_a_patch_as_deep_as_json_is_read_are_answered() {
    // The body's JSON is read to 127 levels, so nothing deeper gets here.
    let deep = (0..120).fold(json!("deep"), |inner, _| json!([inner]));
    let mut document: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON");
    document["schema"]["tables"][0]["columns"] = deep.clone();
    assert_answered("a document", DiagramInput::Document(document), None).await;
    let operation = json!({ "op": "table.add", "table": deep });
    let patch = DiagramInput::Patch(vec![operation]);
    assert_answered("a patch", patch, Some(Dialect::Mysql)).await;
}
