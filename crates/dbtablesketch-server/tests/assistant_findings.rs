//! The changes of a review's findings (AI-04.3): each is tried alone on the diagram of the question, and
//! one that cannot be applied is kept without it, with the reason.

mod common;

use common::assistant_steps::{
    LIBRARY_DIAGRAM, answer_to_call, document_after, left_out, marked_json, suggest,
    suggested_operations, tools_for,
};
use common::v1_diagrams::read_repository_json;
use dbtablesketch_core::editing::{REFUSED_IN_PROPOSALS, REFUSED_OPERATIONS};
use dbtablesketch_server::features::assistant::findings::Finding;
use dbtablesketch_server::features::assistant::suggestion::{
    LARGEST_SUGGESTION_BYTES, MOST_ADDED_TABLES,
};
use dbtablesketch_server::features::assistant::tools::{QuestionTools, REPORT_FINDINGS};
use serde_json::{Value, json};

fn finding(title: &str, tables: &[&str], operations: &Value) -> Value {
    json!({
        "title": title,
        "reason": "It matters.",
        "tables": tables,
        "change": { "version": 1, "ops": operations },
    })
}

async fn report(tools: &mut QuestionTools, findings: &[Value]) -> String {
    let arguments = json!({ "findings": findings }).to_string();
    answer_to_call(tools, REPORT_FINDINGS, &arguments).await
}

fn rename_books(name: &str) -> Value {
    json!([{ "op": "table.update", "id": "table-books", "set": { "name": name } }])
}

fn add_table(id: &str, name: &str) -> Value {
    json!({ "op": "table.add", "table": { "id": id, "name": name } })
}

fn problem_of(finding: &Finding) -> &str {
    assert!(finding.ops.is_none(), "{} has no change", finding.title);
    finding.change_problem.as_deref().expect("a reason")
}

// AC: AI-04.3
#[tokio::test]
async fn ai_04_3_a_change_that_runs_is_there_with_the_ids_of_what_it_makes() {
    let library = read_repository_json(LIBRARY_DIAGRAM);
    let mut tools = tools_for(&library);
    let operations = json!([add_table("new_shelves", "shelves")]);
    let content = report(
        &mut tools,
        &[finding("No shelves", &["books"], &operations)],
    )
    .await;
    assert_eq!(content, "The person sees these findings.");

    let [found] = tools.findings() else {
        panic!("one finding");
    };
    assert_eq!(found.change_problem, None);
    let operations = found.ops.as_ref().expect("a change");
    assert!(!json!(operations).to_string().contains("new_shelves"));
    let after = document_after(&library, operations);
    let tables = after["schema"]["tables"].as_array().expect("tables");
    assert!(tables.iter().any(|table| table["name"] == "shelves"));
    // A finding is no part of the answer's suggestion.
    assert!(suggested_operations(&tools).await.is_none());
}

// AC: AI-04.3
#[tokio::test]
async fn ai_04_3_a_change_that_does_not_run_is_left_out_with_the_reason() {
    let mut tools = tools_for(&read_repository_json(LIBRARY_DIAGRAM));
    let missing = json!([
        { "op": "table.update", "id": "table-books", "set": { "name": "volumes" } },
        { "op": "table.delete", "id": "no-such-table" },
    ]);
    let content = report(
        &mut tools,
        &[
            finding("Fits", &["books"], &rename_books("volumes")),
            finding("Does not run", &["books"], &missing),
            finding("Does nothing", &["books"], &rename_books("books")),
            finding("Is empty", &["books"], &json!([])),
        ],
    )
    .await;
    let [fits, does_not_run, does_nothing, is_empty] = tools.findings() else {
        panic!("all four are kept");
    };
    assert!(fits.ops.is_some());
    assert!(problem_of(does_not_run).contains("no-such-table"));
    assert_eq!(problem_of(does_nothing), "It changes nothing.");
    assert!(problem_of(is_empty).contains("at least one operation"));

    // The model hears of each by its place, and the reasons stand between marks.
    let problems = marked_json(&content);
    let places: Vec<(&Value, &Value)> = problems
        .as_array()
        .expect("a list")
        .iter()
        .map(|problem| (&problem["finding"], &problem["op_index"]))
        .collect();
    assert_eq!(
        places,
        [
            (&json!(1), &json!(1)),
            (&json!(2), &Value::Null),
            (&json!(3), &Value::Null),
        ]
    );
    // None of it counts as a part of a suggestion that failed.
    assert!(left_out(&tools).is_empty());
}

// AC: AI-04.3
#[tokio::test]
async fn ai_04_3_a_finding_about_an_unknown_table_and_one_without_a_change_have_none() {
    let mut tools = tools_for(&read_repository_json(LIBRARY_DIAGRAM));
    let without_change = json!({ "title": "A", "reason": "B", "tables": ["books"] });
    let null_change = json!({ "title": "A", "reason": "B", "tables": [], "change": null });
    let content = report(
        &mut tools,
        &[
            finding("Unknown", &["books", "orders"], &rename_books("volumes")),
            without_change,
            null_change,
        ],
    )
    .await;
    assert!(content.contains("has no table \"orders\""), "{content}");
    assert_eq!(tools.findings()[0].unknown_tables, ["orders"]);
    for found in tools.findings() {
        assert!(found.ops.is_none() && found.change_problem.is_none());
        let sent = serde_json::to_value(found).expect("it is JSON");
        assert!(sent.get("ops").is_none() && sent.get("change_problem").is_none());
    }
}

// AC: AI-04.3
#[tokio::test]
async fn ai_04_3_each_change_runs_alone_on_the_diagram_as_it_is() {
    let library = read_repository_json(LIBRARY_DIAGRAM);
    let mut tools = tools_for(&library);
    // Neither a suggestion nor an earlier finding is there for the next one.
    let suggested = json!([add_table("new_shelves", "shelves")]);
    suggest(&mut tools, &suggested).await;
    let on_new_table =
        json!([{ "op": "table.update", "id": "new_shelves", "set": { "name": "racks" } }]);
    report(
        &mut tools,
        &[
            finding("First", &["books"], &rename_books("volumes")),
            finding("Same again", &["books"], &rename_books("volumes")),
            finding("Needs the suggestion", &["books"], &on_new_table),
        ],
    )
    .await;
    let [first, same_again, needs_suggestion] = tools.findings() else {
        panic!("three findings");
    };
    assert_eq!(first.ops, same_again.ops);
    assert!(first.ops.is_some());
    assert!(problem_of(needs_suggestion).contains("new_shelves"));
}

// AC: AI-04.3, AI-05.4
#[tokio::test]
async fn ai_04_3_a_finding_cannot_have_what_a_suggestion_cannot() {
    let mut tools = tools_for(&read_repository_json(LIBRARY_DIAGRAM));
    let refused_names = [&REFUSED_OPERATIONS[..], &REFUSED_IN_PROPOSALS].concat();
    for name in &refused_names {
        // Whole enough for the core to look at its name.
        let operation = match *name {
            "diagram.update" => json!({ "op": name, "set": { "name": "Mine now" } }),
            "settings.update" => json!({ "op": name, "set": { "autosave_seconds": 5 } }),
            "dialect.change" => json!({ "op": name, "dialect": "mysql" }),
            "records.set" => json!({ "op": name, "table_id": "table-books",
                "records": { "columns": ["books-id"], "rows": [[2]] } }),
            "records.update_cells" => json!({ "op": name, "table_id": "table-books",
                "cells": [{ "row": 0, "column_id": "books-id", "value": 2 }] }),
            _ => json!({ "op": name }),
        };
        report(
            &mut tools,
            &[finding(name, &["books"], &json!([operation]))],
        )
        .await;
        let found = tools.findings().last().expect("it is kept");
        let expected = format!("A suggestion cannot have the operation {name}.");
        assert_eq!(problem_of(found), expected);
    }
    assert_eq!(tools.findings().len(), refused_names.len());
}

// AC: AI-04.3
#[tokio::test]
async fn ai_04_3_the_changes_of_findings_have_the_bounds_of_a_suggestion() {
    let mut tools = tools_for(&read_repository_json(LIBRARY_DIAGRAM));
    let too_many: Value = (0..=MOST_ADDED_TABLES)
        .map(|number| add_table(&format!("new_{number}"), &format!("table_{number}")))
        .collect();
    report(&mut tools, &[finding("Many", &["books"], &too_many)]).await;
    assert!(problem_of(&tools.findings()[0]).contains("at most 500 tables"));

    let comment = "a".repeat(LARGEST_SUGGESTION_BYTES / 2);
    let half =
        json!([{ "op": "table.update", "id": "table-books", "set": { "comment": comment } }]);
    for title in ["First half", "Second half"] {
        report(&mut tools, &[finding(title, &["books"], &half)]).await;
    }
    assert!(tools.findings()[1].ops.is_some());
    assert_eq!(
        problem_of(&tools.findings()[2]),
        "The changes of all findings together are larger than 10 MB."
    );
}
