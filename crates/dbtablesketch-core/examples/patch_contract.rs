//! Prints the patch contract, `packages/core-protocol/schema-patch-contract.json` (AL-03.1).
//! `bun scripts/ci/schema-patch-contract.ts` runs it and compares or writes the file:
//!
//! ```text
//! cargo run -p dbtablesketch-core --features patch-contract --example patch_contract
//! ```

fn main() {
    println!("{}", dbtablesketch_core::patch_contract::patch_contract());
}
