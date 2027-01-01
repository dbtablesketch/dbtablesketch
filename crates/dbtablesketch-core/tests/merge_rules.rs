//! Changes that break a rule of the core together (PG-19.3, RT-01.6): every choice of every case, and
//! every pair of cases of this kind, gives a diagram that fits together. So no
//! choice leads to another question.

use std::collections::BTreeSet;
use std::thread;

use dbtablesketch_core::Core;
use dbtablesketch_core::file_format::{read_document, write_compact_json};
use dbtablesketch_core::model::Diagram;
use dbtablesketch_core::validation::validate_document;
use serde_json::{Map, Value, json};

mod merge_cases;

use merge_cases::{after_steps, cases, core_with, marker_of, read_fixture, saved_text, send};

/// How many cores merge at the same time.
const THREAD_COUNT: usize = 4;

fn read(text: &str) -> Diagram {
    read_document(text.as_bytes())
        .expect("the format's reader takes the result")
        .diagram
}

/// The errors that Issues lists, each with its objects.
fn errors_of(document: &Diagram) -> BTreeSet<String> {
    let errors = validate_document(document).errors.into_iter();
    errors
        .map(|issue| {
            // A table that has two primary keys before a merge may have two others after it.
            let count = match issue.code.as_str() {
                "multiple_primary_keys" => 1,
                _ => issue.object_ids.len(),
            };
            format!("{} {:?}", issue.code, &issue.object_ids[..count])
        })
        .collect()
}

/// The rules that changes of two sides can break together. Two tables with one name both stay, and
/// Issues lists them (RT-01.6).
fn is_broken_rule(error: &str) -> bool {
    let codes = [
        "missing_reference",
        "multiple_primary_keys",
        "relationship_column_count",
    ];
    codes.iter().any(|code| error.starts_with(code))
}

fn keys_of(core: &mut Core, files: &Value) -> Vec<String> {
    let review = send(core, "merge.review", files.clone()).remove(0);
    let conflicts = review["result"]["conflicts"].as_array();
    let conflicts = conflicts.unwrap_or_else(|| panic!("no review: {review}"));
    let keys = conflicts.iter().map(|conflict| &conflict["key"]);
    keys.map(|key| key.as_str().expect("a key").to_string())
        .collect()
}

/// Merges with these choices, gives the text of the result and takes the merge back.
fn merged_text(core: &mut Core, files: &Value, choices: Map<String, Value>) -> String {
    let mut payload = files.clone();
    payload["choices"] = choices.into();
    payload["label"] = "Merge changes".into();
    let applied = send(core, "merge.apply", payload);
    let response = applied.last().expect("a response");
    assert_eq!(response["ok"], json!(true), "{}", response["error"]);
    let text = saved_text(core);
    let undone = send(core, "undo", json!({}));
    assert_eq!(undone.last().expect("a response")["ok"], json!(true));
    text
}

fn every_choice(keys: &[String]) -> Vec<Map<String, Value>> {
    let combinations = 0..1_usize << keys.len();
    let choices = combinations.map(|combination| {
        let keys = keys.iter().enumerate();
        keys.map(|(position, key)| {
            let side = ["mine", "other"][combination >> position & 1];
            (key.clone(), side.into())
        })
        .collect()
    });
    choices.collect()
}

/// A document as it is compared with an expected one: a merge sets `meta`.
fn without_meta(mut document: Value) -> String {
    document["meta"] = Value::Null;
    write_compact_json(&document)
}

// AC: PG-19.3
#[test]
fn mine_and_theirs_give_what_each_case_of_a_broken_rule_says() {
    let base = read_fixture("base.dbts.json");
    let mut case_count = 0;
    for (name, case) in cases() {
        let Some(results) = case.get("results") else {
            continue;
        };
        case_count += 1;
        let mine = after_steps(&base, &case["mine"]);
        let other = after_steps(&base, &case["other"]);
        let files = json!({ "base": marker_of(&base), "other": marker_of(&other) });
        let mut core = core_with(&mine);
        let keys = keys_of(&mut core, &files);
        for side in ["mine", "other"] {
            let choices = keys.iter().map(|key| (key.clone(), side.into())).collect();
            let text = merged_text(&mut core, &files, choices);
            let result = read(&text);
            assert_eq!(errors_of(&result), BTreeSet::new(), "{name}, {side}");
            let expected = after_steps(&base, &results[side]);
            assert_eq!(
                without_meta(serde_json::from_str(&text).expect("JSON")),
                without_meta(json!(read(&expected.to_string()))),
                "{name}, {side}"
            );
        }
    }
    assert!(case_count >= 12, "the cases are missing");
}

// AC: PG-19.3
#[test]
fn no_combination_of_three_choices_leads_to_a_second_question() {
    let base = read_fixture("base.dbts.json");
    let case = read_fixture("rule-three-conflicts.json");
    let mine = after_steps(&base, &case["mine"]);
    let other = after_steps(&base, &case["other"]);
    let files = json!({ "base": marker_of(&base), "other": marker_of(&other) });
    let mut core = core_with(&mine);
    let keys = keys_of(&mut core, &files);
    assert_eq!(keys.len(), 3);
    let mut results = BTreeSet::new();
    for choices in every_choice(&keys) {
        let text = merged_text(&mut core, &files, choices.clone());
        assert_eq!(errors_of(&read(&text)), BTreeSet::new(), "{choices:?}");
        // The other file is what both have in common now, so nothing of it is left to ask about.
        let merged: Value = serde_json::from_str(&text).expect("JSON");
        let again = json!({ "base": marker_of(&other), "other": marker_of(&other) });
        assert_eq!(keys_of(&mut core_with(&merged), &again), [""; 0]);
        results.insert(text);
    }
    assert_eq!(results.len(), 8, "every choice makes a difference");
}

/// What one side can be: its name, its file and the errors it has already.
type Side = (String, Value, BTreeSet<String>);

/// Merges `other` into `mine` with every combination of three choices and looks for new errors.
fn check_pair(base: &Value, core: &mut Core, mine: &Side, other: &Side) {
    let files = json!({ "base": base, "other": marker_of(&other.1) });
    let keys = keys_of(core, &files);
    let (varied, others) = keys.split_at(keys.len().min(3));
    for mut choices in every_choice(varied) {
        choices.extend(others.iter().map(|key| (key.clone(), "other".into())));
        let text = merged_text(core, &files, choices.clone());
        for error in errors_of(&read(&text)) {
            let is_known = mine.2.contains(&error) || other.2.contains(&error);
            assert!(
                is_known || !is_broken_rule(&error),
                "{} with {}, {choices:?}: {error}",
                mine.0,
                other.0
            );
        }
    }
}

// AC: PG-19.3
#[test]
fn every_case_with_a_delete_or_a_broken_rule_fits_with_every_other() {
    let base = read_fixture("base.dbts.json");
    let mut sides: Vec<Side> = Vec::new();
    for (name, case) in cases() {
        if !name.contains("deleted") && !name.starts_with("rule-") {
            continue;
        }
        for steps in ["mine", "other"] {
            let document = after_steps(&base, &case[steps]);
            let errors = errors_of(&read(&document.to_string()));
            sides.push((format!("{name} {steps}"), document, errors));
        }
    }
    assert!(sides.len() > 40, "the cases are missing");
    let base = &marker_of(&base);
    let sides = &sides;
    thread::scope(|scope| {
        for first in 0..THREAD_COUNT {
            scope.spawn(move || {
                for mine in sides.iter().skip(first).step_by(THREAD_COUNT) {
                    let mut core = core_with(&mine.1);
                    for other in sides {
                        check_pair(base, &mut core, mine, other);
                    }
                }
            });
        }
    });
}
