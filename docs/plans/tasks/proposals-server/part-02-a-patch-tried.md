# Part 2: A patch tried on a copy

## Goal

What is stored has run once on the diagram as it is, with ids that stay.

## Read first

1. This plan's README and part 1's Handoff.
2. PR-01.2 and PR-01.3 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), AL-03.2 and AL-03.3 in `docs/plans/acceptance/06-ai-api.md`.
3. The answer of `patch.review` in `docs/plans/09-core-interface.md`.
4. D30 in `docs/plans/04-decisions.md`, One patch format and What it can hold.
5. The files the Code section names.

## Known facts

- `patch.review` with `gives_ids: true` (`crates/dbtablesketch-core/src/editing/patch_review.rs`) answers `ops` with the new ids and the places, `added`, `changed`, `removed`, `schemas`, `layout_changes` and `digest`; a failure has `details.op_index`. It takes `snap_step`.
- `api-creating` made a short `Core` on a thread of its own with a stack of a fixed size, the places for imports, and the checks of a patch before the core sees it (`crates/dbtablesketch-server/src/features/diagram_making/`; its Handoff names the functions). A proposal uses all three.
- A patch that changes only the layout is no empty one: `no_changes` is for one with no listed change and no layout change.
- The core's messages name the document's objects. The sender may read the diagram, so that is allowed; what a message quotes of the input is cut as in `api-creating`.
- RT-01.6's refusals are the core's own `apply` checks: the tests are for a second primary key, an enum in use and a relationship to a missing column.
- `cargo clippy` without `--all-targets`, once near the end, never beside another check; no test runs on the laptop.
- Begin with the check runs of `7169fa8d`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/proposals/tried_patch.rs` (new), `crates/dbtablesketch-server/src/features/diagram_making/` where something is shared, `crates/dbtablesketch-server/src/error.rs`, `crates/dbtablesketch-server/tests/proposal_patches.rs` (new).

1. **`try_patch(document, patch)`**: the operations to store, `first_changes` (`added`, `changed`, `removed`, `schemas`), the counts of AP-07.4 (added, changed, removed with schemas, and layout), or the refusal.
2. **The refusals**: `invalid_schema` with `op_index` and the message, `no_changes`, `schema_too_large`.
3. **The ids**: a known one stays, a made one is replaced everywhere it is used, one made twice or not made is refused; a second run of the stored operations gives the same document (compared as text).
4. **The fixtures** of `schema-patch` that a proposal may hold run through it, and each operation it may not hold is refused.

## Steps

1. `git pull` on `feat/proposals-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/proposal_patches.rs` names PR-01.2 and PR-01.3.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No parser and no review runs on a thread of the runtime.
- Tick this part in README Status and rewrite README Handoff.
