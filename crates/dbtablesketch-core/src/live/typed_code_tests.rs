//! Typed code of several people: on the server each batch is moved behind those it did not know, and
//! a second copy, which reads nothing, makes the change that came with it.

use serde_json::{Value, json};

use super::live_code_tests::{SHOP, diagram_with_text, read_beside};
use super::simulated_network::Dice;
use super::{
    BatchFailure, CodeBatch, CodeConflict, ConflictObject, CreatedObject, EarlierBatch,
    EarlierCode, LiveBatch, LiveDocument, NameChange, OwnWaiting, RunBatch, TypedBatch,
    find_replaced,
};
use crate::code_mode::{TextEdit, shown_text};
use crate::dbml::differing_ids;
use crate::editing::changes_tests::diagram;
use crate::model::{Diagram, Table};
use crate::protocol::{ErrorCode, TextChange};

const LATER: &str = "2026-12-27T10:00:00.000Z";

/// The first line of a table in the text of [`diagram`], which keeps none.
const USERS_LINE: &str = "Table users [headercolor: #2563eb] {";

/// A batch that ran.
struct Ran {
    batch_id: String,
    batch: EarlierBatch,
    code_changes: Option<Vec<TextChange>>,
}

/// Code to send.
#[derive(Default)]
struct Typed {
    code_changes: Vec<TextChange>,
    own_waiting: Vec<OwnWaiting>,
    created_objects: Vec<CreatedObject>,
    reverts: Option<Value>,
}

impl Typed {
    fn new(code_changes: Vec<TextChange>) -> Self {
        Self {
            code_changes,
            ..Self::default()
        }
    }
}

/// The server's document with the batches it had, and a copy without a reader.
struct Shared {
    server: LiveDocument,
    copy: LiveDocument,
    ran: Vec<Ran>,
    id_count: usize,
}

impl Shared {
    fn new(diagram: Diagram) -> Self {
        let mut server = LiveDocument::new(diagram.clone(), 0);
        server
            .follow_code(&mut || "not kept".to_string())
            .expect("the text is read");
        Self {
            server,
            copy: LiveDocument::new(diagram, 0),
            ran: Vec::new(),
            id_count: 0,
        }
    }

    fn revision(&self) -> u64 {
        self.server.revision()
    }

    /// The text as an editor shows it.
    fn text(&self) -> String {
        let diagram = self.server.diagram();
        let kept = diagram.dbml_text.clone();
        kept.unwrap_or_else(|| shown_text(diagram))
    }

    fn table(&self, name: &str) -> &Table {
        let mut tables = self.server.diagram().schema.tables.iter();
        tables.find(|table| table.name == name).expect("the table")
    }

    /// Runs typed code of a person who had the batches up to `base_revision`, on both copies.
    fn try_type(
        &mut self,
        user_id: &str,
        base_revision: u64,
        typed: &Typed,
        most_bytes: usize,
    ) -> Result<RunBatch, BatchFailure> {
        let before = self.server.to_json();
        let later = self.ran.iter();
        let later = later.filter(|ran| ran.batch.revision > base_revision);
        let earlier: Vec<EarlierCode<'_>> = later
            .map(|ran| EarlierCode {
                batch_id: &ran.batch_id,
                batch: &ran.batch,
                code_changes: ran.code_changes.as_deref(),
            })
            .collect();
        let batch = TypedBatch {
            code_changes: &typed.code_changes,
            own_waiting: &typed.own_waiting,
            created_objects: &typed.created_objects,
            reverts: typed.reverts.as_ref(),
            earlier: &earlier,
            updated_at: LATER,
        };
        let id_count = &mut self.id_count;
        let mut make_id = || {
            *id_count += 1;
            format!("made-{id_count}")
        };
        let run = self.server.run_typed(batch, &mut make_id, most_bytes);
        let run = run.inspect_err(|_| {
            assert_eq!(self.server.to_json(), before, "a refusal changes nothing");
        })?;
        // The change crosses as JSON.
        let sent = json!([run.schema_change, run.code_changes]).to_string();
        let (schema_change, code_changes): (super::TypedChange, Vec<TextChange>) =
            serde_json::from_str(&sent).expect("the change is read");
        let batch = CodeBatch {
            schema_change: &schema_change,
            code_changes: &code_changes,
            created_ids: &run.created_ids,
            updated_at: &run.updated_at,
            first_text: run.first_text.as_deref(),
        };
        let repeated = self.copy.run_code(batch).expect("the copy takes it");
        assert_eq!(run, repeated);
        self.finish(user_id, &run);
        Ok(run)
    }

    fn type_code(&mut self, user_id: &str, base_revision: u64, typed: &Typed) -> RunBatch {
        self.try_type(user_id, base_revision, typed, usize::MAX)
            .unwrap_or_else(|failure| panic!("the code is refused: {failure:?}"))
    }

    fn conflict(&mut self, user_id: &str, base_revision: u64, typed: &Typed) -> CodeConflict {
        match self.try_type(user_id, base_revision, typed, usize::MAX) {
            Err(BatchFailure::CodeConflict(conflict)) => *conflict,
            other => panic!("no conflict: {other:?}"),
        }
    }

    /// Runs a batch of operations on both copies.
    fn draw(&mut self, user_id: &str, operations: &Value) -> RunBatch {
        let batch = LiveBatch {
            operations,
            created_ids: &[],
            updated_at: LATER,
            code_changes: None,
        };
        let mut make_id = || unreachable!("no operation here makes ids");
        let run = self
            .server
            .run(batch, &mut make_id)
            .expect("the batch runs");
        let batch = LiveBatch {
            code_changes: run.code_changes.as_deref(),
            ..batch
        };
        let repeated = self.copy.run(batch, &mut make_id);
        // Only the server's copy knows whether it wrote the text again.
        let expected = RunBatch {
            is_code_written_again: false,
            ..run.clone()
        };
        assert_eq!(repeated, Ok(expected));
        self.finish(user_id, &run);
        run
    }

    fn finish(&mut self, user_id: &str, run: &RunBatch) {
        assert!(
            self.server.to_json() == self.copy.to_json(),
            "the copies differ"
        );
        self.ran.push(Ran {
            batch_id: format!("batch-{}", run.revision),
            batch: EarlierBatch {
                revision: run.revision,
                user_id: Some(user_id.to_string()),
                written: run.written.clone(),
            },
            code_changes: run.code_changes.clone(),
        });
    }

    fn assert_text_is_the_diagram(&self, context: &str) {
        let diagram = self.server.diagram();
        let text = diagram.dbml_text.as_deref().expect("a text");
        let read = read_beside(text, diagram);
        assert!(
            !read.has_errors(),
            "{context}: {:?}\n{text}",
            read.diagnostics
        );
        let differing = differing_ids(&read.schema, &diagram.schema);
        assert!(differing.is_empty(), "{context}: {differing:?}\n{text}");
    }
}

fn unit_count(text: &str) -> u32 {
    u32::try_from(text.encode_utf16().count()).expect("a short text")
}

/// Puts `new` in the place of the first `old` in `text`.
fn replacing(text: &str, old: &str, new: &str) -> TextChange {
    let start = text.find(old).unwrap_or_else(|| panic!("{old} in {text}"));
    let from = unit_count(&text[..start]);
    TextChange {
        from,
        to: from + unit_count(old),
        insert: new.to_string(),
    }
}

/// Types `new` behind the first `old` in `text`.
fn behind(text: &str, old: &str, new: &str) -> TextChange {
    let place = replacing(text, old, "");
    TextChange {
        from: place.to,
        to: place.to,
        insert: new.to_string(),
    }
}

fn apply(text: &str, changes: &[TextChange]) -> String {
    let edit = TextEdit::from_changes(text, changes).expect("the changes fit");
    edit.apply(text)
}

/// The reason as the editor gets it.
fn reason(conflict: &CodeConflict) -> (Value, Option<ConflictObject>) {
    let object = conflict.reason.as_ref();
    let object = object.and_then(|reason| reason.object.clone());
    let user_id = conflict.details().get("user_id").cloned();
    (user_id.unwrap_or_default(), object)
}

fn object(id: &str, kind: &str, name: &str, change: NameChange) -> Option<ConflictObject> {
    Some(ConflictObject {
        id: id.to_string(),
        kind: kind.to_string(),
        name: name.to_string(),
        table: None,
        change,
    })
}

/// What a person does to one line of the text.
fn typed_in_line(dice: &mut Dice, line: &str, number: usize) -> String {
    const WORDS: [&str; 4] = ["é", "😀 漢", "plain", "a \"quote\""];
    let word = WORDS[dice.below(WORDS.len())];
    let content = line.trim_end_matches('\n');
    let is_column = [" int", " varchar", " text "]
        .iter()
        .any(|column_type| content.contains(column_type));
    match dice.below(if is_column { 6 } else { 4 }) {
        0 => format!("{content}  // {word} {number}\n"),
        1 => format!("{content}\n\n"),
        2 => format!("{content}\n// {word} {number}\n\n"),
        3 => content.split_once("//").map_or_else(
            || format!("{content}\t\n"),
            |(before, comment)| format!("{before}//{word}{number}{comment}\n"),
        ),
        4 => format!("{content}\n    added_{number} text [note: '{word}'] // {word}\n"),
        _ => format!("{content}\n\n    \"é {number}\"   int\n"),
    }
}

/// Changes some of the `lines` that are `theirs` as a person does who types there, and gives the
/// changes. Blank lines stay: what is typed at their start stands where the line above ends.
fn type_in_lines(
    dice: &mut Dice,
    lines: &mut [String],
    theirs: &[usize],
    count: &mut usize,
) -> Vec<TextChange> {
    let mut changes = Vec::new();
    let mut from = 0;
    for (place, line) in lines.iter_mut().enumerate() {
        let length = unit_count(line);
        if theirs.contains(&place) && !line.trim().is_empty() && dice.is_one_in(3) {
            *count += 1;
            let typed = typed_in_line(dice, line, *count);
            let edit = TextEdit::between(line, &typed);
            for change in edit.to_changes(line) {
                changes.push(TextChange {
                    from: change.from + from,
                    to: change.to + from,
                    insert: change.insert,
                });
            }
            *line = typed;
        }
        from += length;
    }
    changes
}

// AC: RT-06.3
#[test]
fn three_people_typing_in_different_lines_keep_every_character() {
    let (mut typed_count, mut batch_count) = (0, 0);
    for seed in 0..300 {
        let mut dice = Dice::new(seed);
        let mut shared = Shared::new(diagram_with_text(SHOP));
        for round in 0..3 {
            let context = format!("seed {seed}, round {round}");
            let text = shared.text();
            let base_revision = shared.revision();
            let lines: Vec<String> = text.split_inclusive('\n').map(str::to_owned).collect();
            // Whose line it is, also of lines in one table's block.
            let mut of_each = [Vec::new(), Vec::new(), Vec::new()];
            for place in 0..lines.len() {
                of_each[dice.below(3)].push(place);
            }
            let [of_ana, of_lina, of_omar] = of_each;
            let mut ana_lines = lines.clone();
            let ana = type_in_lines(&mut dice, &mut ana_lines, &of_ana, &mut typed_count);
            let mut lina_lines = lines.clone();
            let lina = type_in_lines(&mut dice, &mut lina_lines, &of_lina, &mut typed_count);
            // Omar types twice before he hears of anything.
            let mut omar_lines = lines.clone();
            let first = type_in_lines(&mut dice, &mut omar_lines, &of_omar, &mut typed_count);
            let second = type_in_lines(&mut dice, &mut omar_lines, &of_omar, &mut typed_count);

            let omar_first = dice.is_one_in(2);
            if omar_first {
                shared.type_code("omar", base_revision, &Typed::new(first.clone()));
            }
            let mut others = [("ana", ana), ("lina", lina)];
            if dice.is_one_in(2) {
                others.reverse();
            }
            for (user_id, changes) in others {
                shared.type_code(user_id, base_revision, &Typed::new(changes));
            }
            if dice.is_one_in(2) {
                let id = shared.table("items").id.clone();
                let moves = json!([{ "id": id, "x": round, "y": seed }]);
                shared.draw("sara", &json!([{ "op": "layout.move", "moves": moves }]));
            }
            if !omar_first {
                shared.type_code("omar", base_revision, &Typed::new(first.clone()));
            }
            let own_revision = shared
                .ran
                .iter()
                .rev()
                .find(|ran| ran.batch.user_id.as_deref() == Some("omar"));
            let mut typed = Typed::new(second);
            typed.own_waiting.push(OwnWaiting {
                batch_id: own_revision.expect("his first").batch_id.clone(),
                code_changes: Some(first),
            });
            shared.type_code("omar", base_revision, &typed);
            batch_count += 4;

            let expected: String = (0..lines.len())
                .map(|place| match place {
                    _ if of_ana.contains(&place) => &*ana_lines[place],
                    _ if of_lina.contains(&place) => &*lina_lines[place],
                    _ => &*omar_lines[place],
                })
                .collect();
            assert_eq!(shared.text(), expected, "{context}");
            shared.assert_text_is_the_diagram(&context);
        }
    }
    assert!(typed_count > 3_000 && batch_count == 3_600, "{typed_count}");
}

// AC: RT-06.3
#[test]
fn a_canvas_change_and_code_typed_at_the_same_moment_both_stay() {
    let mut shared = Shared::new(diagram_with_text(SHOP));
    let id = shared.table("customers").id.clone();
    shared.draw(
        "omar",
        &json!([{ "op": "table.update", "id": id, "set": { "name": "clients" } }]),
    );
    let line = "    customer_id   int    // the buyer\n";
    let typed = Typed::new(vec![behind(SHOP, line, "    total int // é\n")]);
    shared.type_code("ana", 0, &typed);
    let expected = SHOP
        .replace("Table customers", "Table clients")
        .replace("> customers.id", "> clients.id")
        .replace("    customers  // first", "    clients  // first")
        .replace(line, &format!("{line}    total int // é\n"));
    assert_eq!(shared.text(), expected);
    shared.assert_text_is_the_diagram("both");
}

// AC: RT-06.4
#[test]
fn a_relationship_to_a_table_deleted_at_the_same_moment_is_refused_with_who_did_it() {
    let text = SHOP;
    let block = "Table items {\n    item_id int [pk]\n}\n";
    let added = "    item_id int [ref: > items.item_id]\n";
    let typed = Typed::new(vec![behind(text, "    // the buyer\n", added)]);
    for is_typed in [false, true] {
        let mut shared = Shared::new(diagram_with_text(text));
        let id = shared.table("items").id.clone();
        if is_typed {
            shared.type_code("omar", 0, &Typed::new(vec![replacing(text, block, "")]));
        } else {
            shared.draw("omar", &json!([{ "op": "table.delete", "id": id }]));
        }
        let conflict = shared.conflict("ana", 0, &typed);
        let deleted = object(&id, "table", "items", NameChange::Deleted);
        assert_eq!(reason(&conflict), (json!("omar"), deleted));
        assert!(!conflict.can_be_sent_again);
        let [error] = &conflict.diagnostics[..] else {
            panic!("{conflict:?}");
        };
        assert!(error.message.contains("\"items\""), "{error:?}");
        // The place is that in the text with the code moved into it.
        let moved = shared
            .text()
            .replace("    // the buyer\n", &format!("    // the buyer\n{added}"));
        let units: Vec<u16> = moved.encode_utf16().collect();
        let marked = String::from_utf16_lossy(&units[error.from as usize..error.to as usize]);
        assert!(marked.contains("items"), "{marked}");
        assert_eq!(
            conflict.details()["object"],
            json!({ "id": id, "kind": "table", "name": "items", "change": "deleted" })
        );
        shared.assert_text_is_the_diagram("after the refusal");
        // What is right goes on.
        let text = shared.text();
        let comment = Typed::new(vec![behind(&text, "// The shop", "!")]);
        shared.type_code("ana", shared.revision(), &comment);
        shared.assert_text_is_the_diagram("after more code");
    }
}

// AC: RT-06.4
#[test]
fn two_columns_of_one_name_are_refused_with_who_added_the_first() {
    for is_typed in [false, true] {
        let mut shared = Shared::new(diagram_with_text(SHOP));
        let after = "    state  order_state // now\n";
        if is_typed {
            let added = Typed::new(vec![behind(SHOP, after, "    total int // his\n")]);
            shared.type_code("omar", 0, &added);
        } else {
            let id = shared.table("orders").id.clone();
            shared.draw(
                "omar",
                &json!([{ "op": "column.add", "table_id": id,
                    "column": { "id": "total", "name": "total" } }]),
            );
        }
        let columns = &shared.table("orders").columns;
        let column = columns.iter().find(|column| column.name == "total");
        let id = column.expect("his column").id.clone();
        let line = "    id int [pk]\n";
        let typed = Typed::new(vec![behind(SHOP, line, "    total text // hers\n")]);
        let conflict = shared.conflict("ana", 0, &typed);
        let added = object(&id, "column", "total", NameChange::Added);
        let added = added.map(|added| ConflictObject {
            table: Some("orders".to_string()),
            ..added
        });
        assert_eq!(reason(&conflict), (json!("omar"), added));
        assert!(!conflict.diagnostics.is_empty());
        shared.assert_text_is_the_diagram("after the refusal");
        // A column of that name in another table is nobody's business.
        let typed = Typed::new(vec![behind(
            SHOP,
            "    item_id int [pk]\n",
            "    total int\n",
        )]);
        shared.type_code("ana", 0, &typed);
        shared.assert_text_is_the_diagram("in another table");
    }
}

#[test]
fn code_with_errors_of_its_own_is_nobody_elses_fault() {
    let mut shared = Shared::new(diagram_with_text(SHOP));
    let id = shared.table("items").id.clone();
    shared.draw(
        "omar",
        &json!([{ "op": "table.update", "id": id, "set": { "name": "parts" } }]),
    );
    for typed in [
        "    other int [ref: > nothing.id]\n",
        "    broken int [pk\n",
        "    twice int\n    twice int\n",
    ] {
        let typed = Typed::new(vec![behind(SHOP, "    id int [pk]\n", typed)]);
        let conflict = shared.conflict("ana", 0, &typed);
        assert_eq!(reason(&conflict), (Value::Null, None), "{conflict:?}");
        assert!(!conflict.diagnostics.is_empty());
    }
}

#[test]
fn code_typed_in_a_table_that_another_deleted_is_refused_and_names_the_table() {
    let block = "Table items {\n    item_id int [pk]\n}\n";
    let line = "    item_id int [pk]\n";
    for typed in [
        // A line would stand between two blocks, a word beside other text.
        behind(SHOP, line, "    more int\n"),
        behind(SHOP, "    item_id int [pk", ", unique"),
    ] {
        let mut shared = Shared::new(diagram_with_text(SHOP));
        let id = shared.table("items").id.clone();
        shared.type_code("omar", 0, &Typed::new(vec![replacing(SHOP, block, "")]));
        let conflict = shared.conflict("ana", 0, &Typed::new(vec![typed]));
        let deleted = object(&id, "table", "items", NameChange::Deleted);
        assert_eq!(reason(&conflict), (json!("omar"), deleted));
    }
    // A comment can stand by itself.
    let mut shared = Shared::new(diagram_with_text(SHOP));
    shared.type_code("omar", 0, &Typed::new(vec![replacing(SHOP, block, "")]));
    let comment = Typed::new(vec![behind(SHOP, line, "    // é\n")]);
    shared.type_code("ana", 0, &comment);
    assert_eq!(shared.text(), SHOP.replace(block, "    // é\n"));
    shared.assert_text_is_the_diagram("a comment alone");
}

#[test]
fn a_type_that_both_replaced_is_refused_for_the_second() {
    let mut shared = Shared::new(diagram_with_text(SHOP));
    let typed = |name: &str| Typed::new(vec![replacing(SHOP, "varchar(80)", name)]);
    shared.type_code("omar", 0, &typed("citext"));
    let conflict = shared.conflict("ana", 0, &typed("text"));
    assert_eq!(reason(&conflict).0, json!("omar"));
    // The same one is the same change.
    let run = shared.type_code("ana", 0, &typed("citext"));
    assert_eq!(run.code_changes, Some(Vec::new()));
    assert_eq!(shared.text(), SHOP.replace("varchar(80)", "citext"));
}

#[test]
fn new_objects_keep_the_ids_of_whoever_typed_them_also_when_others_changed_the_order() {
    let mut shared = Shared::new(diagram_with_text(SHOP));
    // Both type the first table of one schema, so for her the schema is new and for the server not.
    let of_omar = "Table sales.offers {\n    id int\n}\n// Links";
    let of_omar = Typed::new(vec![replacing(SHOP, "// Links", of_omar)]);
    shared.type_code("omar", 0, &of_omar);
    let of_ana = "\nTable sales.tags {\n    id int\n}\n";
    let mut typed = Typed::new(vec![behind(SHOP, SHOP, of_ana)]);
    let created = |id: &str, kind: &str, name: &str| CreatedObject {
        id: id.to_string(),
        kind: kind.to_string(),
        name: name.to_string(),
    };
    typed.created_objects = vec![
        created("ana-schema", "schema", "sales"),
        created("ana-table", "table", "tags"),
        created("ana-column", "column", "tags.id"),
    ];
    shared.type_code("ana", 0, &typed);
    let tags = shared.table("tags");
    assert_eq!(tags.id, "ana-table");
    assert_eq!(tags.columns[0].id, "ana-column");
    shared.assert_text_is_the_diagram("with the ids");

    // An id that the document has would take the place of that object.
    let text = shared.text();
    let more = "Table more {\n  id int\n}\n// Links";
    let mut typed = Typed::new(vec![replacing(&text, "// Links", more)]);
    typed.created_objects = vec![created("ana-table", "table", "more")];
    match shared.try_type("ana", shared.revision(), &typed, usize::MAX) {
        Err(BatchFailure::Core(failure)) => assert_eq!(failure.code, ErrorCode::Conflict),
        other => panic!("{other:?}"),
    }
}

#[test]
fn two_people_who_type_the_first_code_both_keep_it() {
    let mut shared = Shared::new(diagram());
    let text = shared.text();
    let table = Typed::new(vec![behind(&text, &text, "\nTable first {\n  id int\n}\n")]);
    let comment = Typed::new(vec![behind(&text, USERS_LINE, " // é")]);
    shared.type_code("omar", 0, &table);
    let moves = json!([{ "id": "users", "x": 3, "y": 4 }]);
    shared.draw("omar", &json!([{ "op": "layout.move", "moves": moves }]));
    shared.type_code("ana", 0, &comment);
    let both = [comment.code_changes.clone(), table.code_changes.clone()].concat();
    assert_eq!(shared.text(), apply(&text, &both));
    assert!(shared.text().starts_with("// Table teachers"));
    shared.assert_text_is_the_diagram("both");
}

#[test]
fn the_first_code_runs_again_in_the_text_it_was_typed_in() {
    let mut shared = Shared::new(diagram());
    let text = shared.text();
    let typed = Typed::new(vec![behind(&text, USERS_LINE, " // é")]);
    let run = shared.type_code("ana", 0, &typed);
    assert_eq!(run.first_text.as_deref(), Some(&*text));
    let typed = Typed::new(vec![behind(&shared.text(), USERS_LINE, " // again")]);
    assert_eq!(shared.type_code("ana", 1, &typed).first_text, None);

    // A later version of the writer may write that text in another way.
    let first_text = "// Written by another version";
    let changes = [behind(first_text, "// Written", " long ago")];
    let batch = CodeBatch {
        schema_change: run.schema_change.as_ref().expect("a change"),
        code_changes: &changes,
        created_ids: &run.created_ids,
        updated_at: LATER,
        first_text: Some(first_text),
    };
    let mut copy = LiveDocument::new(diagram(), 0);
    copy.run_code(batch).expect("the copy takes it");
    let expected = "// Written long ago by another version";
    assert_eq!(copy.diagram().dbml_text.as_deref(), Some(expected));
}

#[test]
fn the_first_code_after_a_change_of_the_diagram_has_to_be_sent_again() {
    let mut shared = Shared::new(diagram());
    let text = shared.text();
    let typed = Typed::new(vec![behind(&text, USERS_LINE, " // é")]);
    let rename = json!([{ "op": "table.update", "id": "posts", "set": { "name": "texts" } }]);
    shared.draw("omar", &rename);
    let conflict = shared.conflict("ana", 0, &typed);
    assert!(conflict.can_be_sent_again);
    assert_eq!(reason(&conflict).0, json!("omar"));
    assert_eq!(shared.server.diagram().dbml_text, None);

    let text = shared.text();
    let typed = Typed::new(vec![behind(&text, USERS_LINE, " // é")]);
    shared.type_code("ana", 1, &typed);
    shared.assert_text_is_the_diagram("sent again");
}

#[test]
fn code_that_mends_a_text_with_errors_makes_both_agree_again() {
    let mut document = diagram_with_text(SHOP);
    let broken = SHOP.replace("Ref buyer: orders", "Ref buyer: nothing");
    document.dbml_text = Some(broken.clone());
    let mut shared = Shared::new(document);
    let typed = Typed::new(vec![behind(&broken, "// The shop", "!")]);
    assert_eq!(
        reason(&shared.conflict("ana", 0, &typed)),
        (Value::Null, None)
    );
    let typed = Typed::new(vec![replacing(&broken, "nothing", "orders")]);
    shared.type_code("ana", 0, &typed);
    assert_eq!(shared.text(), SHOP);
    let id = shared.table("items").id.clone();
    shared.draw(
        "omar",
        &json!([{ "op": "table.update", "id": id, "set": { "name": "parts" } }]),
    );
    shared.assert_text_is_the_diagram("followed from then on");
}

#[test]
fn a_text_that_says_something_else_takes_no_code_before_it_is_written_again() {
    let mut document = diagram_with_text(SHOP);
    document.schema.tables[0].name = "clients".to_owned();
    let mut shared = Shared::new(document);
    let typed = Typed::new(vec![behind(SHOP, "// The shop", "!")]);
    match shared.try_type("ana", 0, &typed, usize::MAX) {
        Err(BatchFailure::Core(failure)) => assert_eq!(failure.code, ErrorCode::Conflict),
        other => panic!("{other:?}"),
    }
}

#[test]
fn typed_code_tells_what_it_replaced_as_operations_do() {
    let mut shared = Shared::new(diagram_with_text(SHOP));
    let table = shared.table("customers");
    let (table_id, column_id) = (table.id.clone(), table.columns[2].id.clone());
    shared.draw(
        "omar",
        &json!([
            { "op": "column.update", "id": column_id, "set": { "nullable": false } },
            { "op": "table.update", "id": table_id, "set": { "color": "#ff0000" } },
        ]),
    );
    let text = shared.text();
    let line = text.lines().find(|line| line.contains("name  text"));
    let typed = line.expect("the line").replace(", not null", "");
    let typed = typed.replace("not null, ", "").replace("'x'", "'z'");
    let change = replacing(&text, line.expect("the line"), &typed);
    // She had his text, but not yet the news: only the list of batches says that they met.
    let run = shared.type_code("ana", 1, &Typed::new(vec![change]));
    let earlier = [shared.ran[0].batch.clone()];
    let replaced = find_replaced(&run.written, "ana", 0, &earlier);
    let replaced: Vec<(&str, Option<&str>)> = (replaced.iter())
        .map(|one| (&*one.id, one.field.as_deref()))
        .collect();
    assert_eq!(replaced, [(&*column_id, Some("nullable"))]);
}

#[test]
fn typed_code_that_makes_the_document_too_large_changes_nothing() {
    let mut shared = Shared::new(diagram_with_text(SHOP));
    let length = shared.server.to_json().len();
    let long = "x".repeat(1_000);
    let typed = Typed::new(vec![behind(SHOP, "// The shop", &long)]);
    let refused = shared.try_type("ana", 0, &typed, length + 900);
    assert_eq!(refused.err(), Some(BatchFailure::DocumentTooLarge));
    let run = shared.try_type("ana", 0, &typed, length + 1_100);
    assert!(run.is_ok(), "{run:?}");
    assert_eq!(shared.server.to_json().len(), length + 1_000);
}
