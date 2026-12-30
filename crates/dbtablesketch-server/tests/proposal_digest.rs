//! The digest of a review in the server's build of the core. The app sends the one its own core made,
//! and applying compares the two, so both have to make the same from the same (PR-05.4). The core's
//! own tests and the conformance suite, which runs the WebAssembly core, read the same file.

use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

/// A document, operations for it and the digest of what they change.
const BLOG_PATCH: &str =
    include_str!("../../../packages/core-protocol/fixtures/patch-digest/blog.json");

/// A clock that stands and no randomness: nothing here gets an id.
struct StillEnvironment;

impl CoreEnvironment for StillEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(0);
    }
}

fn call(core: &mut Core, request_type: &str, payload: Value) -> Value {
    let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
    let answer = core
        .handle_message(&request, &mut StillEnvironment)
        .pop()
        .expect("a response");
    assert_eq!(answer["ok"], json!(true), "{request_type}: {answer}");
    answer["result"].clone()
}

#[test]
fn the_server_makes_the_digest_the_app_makes() {
    let fixture: Value = serde_json::from_str(BLOG_PATCH).expect("the fixture is JSON");
    let document = fixture["document"].to_string();
    let mut core = Core::new("0.0.0");
    let bytes = Bytes::marker_of(document.as_bytes());
    call(&mut core, "open", json!({ "bytes": bytes }));
    let review = call(&mut core, "patch.review", json!({ "ops": fixture["ops"] }));
    assert_eq!(review["digest"], fixture["digest"]);
}
