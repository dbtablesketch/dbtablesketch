//! The shared link with changes (`packages/core-protocol/fixtures/link-patch/`): `patch.apply` with
//! `blog.link.json` must give exactly `blog.diagram.json` (PG-04.3). The built module is held to
//! the same files by `open-diagram-link.test.ts` in the app.
//!
//! `WRITE_LINK_PATCH_FIXTURES=1 cargo test -p dbtablesketch-core --test link_patch_fixtures` writes
//! the expected diagram again; read what changed before committing.

use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

use numbered_ids::with_numbered_ids;

#[path = "common/numbered_ids.rs"]
mod numbered_ids;

/// A fixed clock and random bytes that count up, so every id is another.
struct CountingEnvironment {
    next_number: u128,
}

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        self.next_number += 1;
        let number = self.next_number.to_be_bytes();
        for (byte, number_byte) in bytes.iter_mut().zip(number) {
            *byte = number_byte;
        }
    }
}

fn fixture_path(file_name: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/link-patch")
        .join(file_name)
}

fn read_fixture(file_name: &str) -> Value {
    let path = fixture_path(file_name);
    let text = fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    serde_json::from_str(&text).expect("a fixture is JSON")
}

fn send(
    core: &mut Core,
    environment: &mut CountingEnvironment,
    kind: &str,
    payload: Value,
) -> Value {
    let request = json!({ "v": 1, "id": 1, "type": kind, "payload": payload });
    let response = core
        .handle_message(&request, environment)
        .pop()
        .expect("a response");
    assert_eq!(response["ok"], json!(true), "{kind}: {response}");
    response["result"].clone()
}

// AC: PG-04.3
#[test]
fn the_shared_link_gives_its_diagram_with_new_ids_and_no_name_changed() {
    let mut core = Core::new("0.0.0");
    let mut environment = CountingEnvironment { next_number: 0 };
    let new = json!({ "name": "Blog", "dialect": "mysql" });
    send(&mut core, &mut environment, "new", new);
    let link = read_fixture("blog.link.json");
    let patch = json!({ "ops": link["ops"], "label": "Open the link", "snap_step": 12 });
    send(&mut core, &mut environment, "patch.apply", patch);
    let saved = send(
        &mut core,
        &mut environment,
        "serialize",
        json!({ "format": "dbtablesketch" }),
    );
    let Bytes(bytes) = Bytes::from_json(&saved["bytes"]).expect("the file's bytes");
    let diagram: Value = serde_json::from_slice(&bytes).expect("the file is JSON");

    let contents = json!({ "schema": diagram["schema"], "layout": diagram["layout"] });
    let answer = with_numbered_ids(&contents, &diagram["schema"]);
    if std::env::var_os("WRITE_LINK_PATCH_FIXTURES").is_some() {
        let text = serde_json::to_string_pretty(&answer).expect("the diagram is JSON") + "\n";
        fs::write(fixture_path("blog.diagram.json"), text).expect("the fixture can be written");
        return;
    }
    assert_eq!(answer, read_fixture("blog.diagram.json"));
}
