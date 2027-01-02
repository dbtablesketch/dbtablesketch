//! The counts of CR-03.5 on the 28 SQL fixtures (tables, columns, relationships and indexes, from
//! spike #306's catalog, which the TypeScript importer gives too). sqlparser is pinned exactly
//! (CR-03.12), so a change here after an upgrade means the new version reads a dump differently:
//! look at what changed before moving the pin. This test reads only the SQL files, not the
//! payload fixtures, so it keeps checking the counts when those are written again.

#![cfg(feature = "import")]

use std::fs;

use dbtablesketch_core::CoreEnvironment;
use dbtablesketch_core::import::{
    ImportInput, ImportStep, Importer, ParsedImport, SqlImporter, text_of,
};
use dbtablesketch_core::jobs::WorkSlice;

use sql_fixture_counts::{EXPECTED_COUNTS, ImportCounts, sql_fixture_folder};

#[path = "common/sql_fixture_counts.rs"]
mod sql_fixture_counts;

/// A clock that never moves, so one slice reads the whole input.
struct StoppedClock;

impl CoreEnvironment for StoppedClock {
    fn now_milliseconds(&mut self) -> u64 {
        0
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

fn import_sql(text: String) -> ParsedImport {
    let mut parse = SqlImporter
        .start(ImportInput {
            text,
            bytes: Vec::new(),
            dialect: None,
            diagram_dialect: None,
            failed_statements: Vec::new(),
        })
        .expect("this build reads the format");
    let mut environment = StoppedClock;
    loop {
        let mut slice = WorkSlice::new(&mut environment);
        match parse.advance(&mut slice) {
            Ok(ImportStep::Finished(parsed)) => return *parsed,
            Ok(ImportStep::Working { .. }) => {}
            Err(failure) => panic!("the import fails: {failure:?}"),
        }
    }
}

fn counts_of(parsed: &ParsedImport) -> ImportCounts {
    let tables = &parsed.schema.tables;
    ImportCounts {
        tables: tables.len(),
        columns: tables.iter().map(|table| table.columns.len()).sum(),
        relationships: parsed.schema.relationships.len(),
        indexes: tables.iter().map(|table| table.indexes.len()).sum(),
    }
}

// AC: CR-03.5
// AC: CR-03.12
#[test]
fn every_sql_fixture_keeps_its_counts_on_the_pinned_sqlparser() {
    let fixture_folder = sql_fixture_folder();
    let mut changed = Vec::new();
    for (fixture_path, expected) in EXPECTED_COUNTS {
        let bytes = fs::read(fixture_folder.join(fixture_path))
            .unwrap_or_else(|error| panic!("{fixture_path} can be read: {error}"));
        let actual = counts_of(&import_sql(text_of(&bytes)));
        if actual != expected {
            changed.push(format!(
                "{fixture_path}: expected {expected:?}, read {actual:?}"
            ));
        }
    }
    assert!(
        changed.is_empty(),
        "The SQL import counts changed. If sqlparser was upgraded, the new version reads these dumps differently; check the change before moving the pin (CR-03.12).\n{}",
        changed.join("\n")
    );
}
