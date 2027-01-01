//! `merge.review` (PG-19, D33) on the shared cases (`packages/core-protocol/fixtures/merge/`): what a
//! merge takes from the other file, what it asks, when it is refused, and that it changes nothing.

use dbtablesketch_core::Core;
use dbtablesketch_core::file_format::write_compact_json;
use serde_json::{Value, json};

mod merge_cases;

use merge_cases::{after_steps, cases, core_with, marker_of, read_fixture, send};

/// The response to a review of the three documents.
fn review(base: &Value, mine: &Value, other: &Value) -> Value {
    let payload = json!({ "base": marker_of(base), "other": marker_of(other) });
    let mut messages = send(&mut core_with(mine), "merge.review", payload);
    assert_eq!(messages.len(), 1, "a review announces nothing");
    messages.remove(0)
}

// AC: PG-19.2
// AC: PG-19.3
#[test]
fn every_case_gives_the_expected_answer() {
    let base = read_fixture("base.dbts.json");
    let cases = cases();
    assert!(cases.len() >= 40, "the cases are missing");
    for (name, case) in cases {
        let mine = after_steps(&base, &case["mine"]);
        let other = after_steps(&base, &case["other"]);
        let response = review(&base, &mine, &other);
        if let Some(reason) = case.get("refused") {
            assert_eq!(response["error"]["code"], "merge_refused", "{name}");
            assert_eq!(response["error"]["details"]["reason"], *reason, "{name}");
            continue;
        }
        // As text, with numbers as JavaScript writes them: 1 in a file is 1.0 in the core.
        assert_eq!(
            write_compact_json(&response["result"]),
            write_compact_json(&case["answer"]),
            "{name}"
        );
    }
}

// AC: PG-19.3
#[test]
fn the_other_side_sees_the_same_conflicts() {
    let base = read_fixture("base.dbts.json");
    for (name, case) in cases() {
        if case.get("refused").is_some() {
            continue;
        }
        let mine = after_steps(&base, &case["mine"]);
        let other = after_steps(&base, &case["other"]);
        let swapped = review(&base, &other, &mine);
        // Names are those of the side that asks, so they are not compared.
        let seen = |conflict: &Value, mine: &str, other: &str| {
            let seen_side = |side: &Value| match side.as_str() {
                Some("mine") => mine.to_string(),
                Some(_) => other.to_string(),
                None => String::new(),
            };
            let deleted_by = seen_side(&conflict["deleted_by"]);
            // What each side did is listed in the order of the one that asks.
            let changes = conflict["also"].as_array().expect("changes").iter();
            let mut also: Vec<String> = changes
                .map(|change| {
                    let mut change = change.clone();
                    change["by"] = seen_side(&change["by"]).into();
                    write_compact_json(&change)
                })
                .collect();
            also.sort();
            write_compact_json(&json!([
                conflict["key"],
                conflict["before"],
                conflict[mine],
                conflict[other],
                deleted_by,
                conflict["rule"],
                also,
            ]))
        };
        let conflicts = |answer: &Value, mine: &str, other: &str| -> Vec<String> {
            let conflicts = answer["conflicts"].as_array().expect("conflicts");
            conflicts
                .iter()
                .map(|conflict| seen(conflict, mine, other))
                .collect()
        };
        assert_eq!(
            conflicts(&swapped["result"], "other", "mine"),
            conflicts(&case["answer"], "mine", "other"),
            "{name}"
        );
    }
}

// AC: PG-19.3
#[test]
fn a_review_leaves_the_document_its_history_and_its_revision_as_they_are() {
    let base = read_fixture("base.dbts.json");
    let case = read_fixture("table-both-sides.json");
    let other = after_steps(&base, &case["other"]);
    let mut core = core_with(&base);
    send(
        &mut core,
        "apply",
        json!({
            "label": "Rename",
            "merge_key": null,
            "ops": [{ "op": "table.update", "id": "t-users", "set": { "name": "people" } }],
        }),
    );
    let serialize = json!({ "format": "dbtablesketch", "mark_saved": false });
    let saved_before = send(&mut core, "serialize", serialize.clone());
    let payload = json!({ "base": marker_of(&base), "other": marker_of(&other) });
    let reviewed = send(&mut core, "merge.review", payload.clone());
    assert_eq!(reviewed.len(), 1, "a review announces nothing");
    let conflicts = &reviewed[0]["result"]["conflicts"];
    assert_eq!(conflicts[0]["key"], "table t-users name");
    assert_eq!(reviewed[0]["revision"], saved_before[0]["revision"]);
    assert_eq!(
        send(&mut core, "merge.review", payload)[0]["result"],
        reviewed[0]["result"],
        "the same three documents give the same keys"
    );
    assert_eq!(send(&mut core, "serialize", serialize), saved_before);
    let undone = send(&mut core, "undo", json!({}));
    assert_eq!(undone.last().expect("a response")["ok"], json!(true));
}

#[test]
fn a_review_needs_an_open_document_and_both_files() {
    let base = read_fixture("base.dbts.json");
    let error_code = |core: &mut Core, payload: Value| {
        let messages = send(core, "merge.review", payload);
        messages.last().expect("a response")["error"]["code"].clone()
    };
    let payload = json!({ "base": marker_of(&base), "other": marker_of(&base) });
    assert_eq!(error_code(&mut Core::new("0.0.0"), payload), "no_document");
    let without_base = json!({ "other": marker_of(&base) });
    assert_eq!(
        error_code(&mut core_with(&base), without_base),
        "invalid_request"
    );
}
