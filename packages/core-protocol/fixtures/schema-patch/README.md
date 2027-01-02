# Patches

Patches as a `#patch=` link holds them (AL-03.3): `valid/` has at least one for
each operation a patch may hold, on a new MySQL diagram, and `invalid/` has
ones with a mistake. The published contract
(`packages/core-protocol/schema-patch-contract.json`) and the core have to
agree on each of them.

- A valid patch has the name of its last operation; `.only-required` leaves out
  every field that may be left out.
- An invalid patch is wrong in its last operation alone.

- Contract: `packages/core-protocol/src/schema-patch-contract.test.ts`
- Core: `crates/dbtablesketch-core/tests/schema_patch_fixtures.rs`

From 1.0.0 on, the valid patches of the last stable release have to pass too
(AL-03.5, `scripts/ci/stable-patch-fixtures.ts`), so a patch that worked in a
stable release is not changed to make a test pass.
