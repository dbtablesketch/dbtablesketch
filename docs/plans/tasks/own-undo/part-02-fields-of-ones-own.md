# Part 2: Fields of one's own

## Goal

A field goes back only while it still has the value the step gave it.

## Read first

1. This plan's README and part 1's Handoff.
2. RT-05 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Live editing in `docs/plans/09-core-interface.md` (the bullet Undo) and Undo is one's own in D26 of `docs/plans/04-decisions.md`.
4. The files the Code section names.

## Known facts

- Most updates replace the whole object (`table.update`, `column.update`, `note.update`), so before and after are whole objects and the fields that differ are found when undoing.
- Do not wait for CI at the end of this part (README, Rules); step 4 of this file is older than that rule.
- The step "Undo speed of the native core (RT-05.7)" of the job `rust (ubuntu-latest)` gives the numbers after part 1. Read them in the run of the handover commit, which has the same code, and write them into Handoff beside those from before: undo 11.9 ms and whole requests 1,909 / 73.8 / 1,912 ms. Undo may take at most 10% longer.
- `core.wasm` has 860 bytes left (453,140 of 454,000, D4). Make new code small first; when it still needs more, raise `coreGzipBytes` with the numbers in Decisions.
- `ObjectChange::take_back` puts the whole `before` back today: this part makes that right when somebody else changed the object meanwhile.
- Begin with the check runs of the branch's newest commit (the handover after `222dab34`; its push cancels the run of the one before).

## Code

Files: `crates/dbtablesketch-core/src/editing/`, a new `crates/dbtablesketch-core/src/editing/revert.rs`, `crates/dbtablesketch-core/src/operations/` (the registry), `packages/core-protocol` (the generated types), a test helper that plays the other person.

1. **The other person's batch** (test helper and the function `live-server` will use): runs operations on the document without a history entry and remembers for each touched id whose batch it was, for `details.user_id`.
2. **Undo of a changed object**: when it still equals `after`, put `before` back whole (the way of every step in static mode). Otherwise compare field by field through `serde_json::to_value`, and put back only fields that differ between before and after and still have `after`.
3. **Lists inside a table** (columns, indexes, checks) are not one field: they go by the ids of their parts.
4. **`changes.revert`** in the operations' registry, with `mode` `fields` and `whole`; undo makes its change through it, so the server later runs the same code.
5. **Nothing left**: the step changes nothing and fails with `conflict`; it leaves the stack, so the next Undo takes the one before.

## Steps

1. `git pull` on `feat/own-undo`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-05.2 has Rust tests: all fields back, some back, none left, then the step before.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A static mode undo never takes the way through JSON.
- Tick this part in README Status and rewrite README Handoff.
