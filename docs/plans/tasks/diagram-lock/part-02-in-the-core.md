# Part 2: In the core

## Goal

A locked document cannot be changed by any request, and the file says that it is locked.

## Read first

1. This plan's README and part 1's Handoff.
2. DM-12 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. `docs/plans/06-data-model.md`, Settings, and `docs/plans/09-core-interface.md`, `apply`.
4. The files the Code section names.

## Known facts

- Commit `b1d2e538` made format version 8 for one new setting: `git show --stat b1d2e538` is the list of what a new version touches. Look for "version 8" and `format_version` in fixtures again, since many came after it. The fixtures in `packages/file-format/fixtures/releases/` are what a release really wrote and are never changed.
- `fixtures/newer/` has files of version 9, which exists from now on: they become version 10.
- `crates/dbtablesketch-core/src/session/mod.rs`: `require_editable_document` is asked by every request that changes something, and by `serialize`, `patch.review` and `live.receive` too, which have to go on for a locked document. Give the lock a check of its own (`require_changeable_document`) and decide for each caller; `git grep -n require_editable_document` finds them all.
- The server does not go through a session: `crates/dbtablesketch-core/src/live/live_document.rs` runs batches (`run_checked`), typed code (`run_typed_checked`) and code (`run_code`). The refusal has to be there as well, and before anything is measured or prepared.
- `crates/dbtablesketch-core/src/editing/other_batch.rs` shows a change that is announced and is no step of the history.
- An open editor on a server puts its own waiting changes back on top of what it receives (`crates/dbtablesketch-core/src/live/live_session.rs`). When what it receives is the lock, those do not run any more: they must stay known as not taken, never be dropped without a word. Part 5 shows them.
- `REFUSED_OPERATIONS` in `crates/dbtablesketch-core/src/editing/patch_fields.rs` or beside it is what `patch_contract.rs` writes into the contract. `packages/core-protocol/schema-patch-contract.json` has 47,015 of 48,000 characters (MC-07.6).
- The TypeScript core (`apps/web/src/lib/core/ts-core/`) runs in the tests that compare both cores: it gets the version, the operation and the refusal too.
- `core.wasm` has about 1,600 bytes left of its budget.
- `own-ai-key` and `merge-changes` run beside this part. `merge-changes` needs `settings.locked` from you for its own part 2, so commit and push the format version and the field first, before the refusals. It adds a module `merging/` to the core and may touch `editing/revert.rs`: leave that file as it is where you can.
- No cargo on the laptop but `cargo fmt`: CI compiles and tests. Read its errors before the next push.
- Begin with the check runs of `bf2bb99b`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/model/diagram.rs`, `crates/dbtablesketch-core/src/file_format/upgrade_steps/from_8_to_9.rs` (new) and `mod.rs`, `packages/file-format/src/upgrade-steps/from-8-to-9.ts` (new), the JSON Schema of the file, `crates/dbtablesketch-core/src/operations/diagram_operations.rs`, `crates/dbtablesketch-core/src/session/mod.rs`, `crates/dbtablesketch-core/src/editing/apply.rs`, `crates/dbtablesketch-core/src/live/live_document.rs`, the error codes of the protocol, the TypeScript core, `docs/plans/06-data-model.md`, `docs/plans/09-core-interface.md`.

1. **`settings.locked: bool`**, false in every new and every older document. `SettingsChanges` does not get it.
2. **`diagram.lock { locked }`**: no step of the undo history, `changed` and `dirty` as for any change; setting what is set already changes nothing and is no error.
3. **The error `locked`**, "This diagram is locked.", from `apply`, `undo`, `redo`, `import.apply`, `dbml.edit`, `dbml.format`, `patch.apply`, the link's patch, the layout job when it wants to write, and the three ways of the live document. `serialize`, every export, `patch.review`, search, `dbml.text` and `live.receive` go on.
4. **`document.replace`** leaves the document unlocked (D4 of this plan).
5. **The contract** names `diagram.lock` as refused, for a new diagram and for an existing one.
6. **Tests.** One goes through `OPERATION_TYPES` with a valid example of each, so that an operation without an example fails the test: on a locked document each answers `locked` and the text written before and after is equal byte for byte. `packages/core-protocol/conformance/` has an example of most. The same for a batch with `diagram.lock` and one more operation. Undo from before the lock works after unlocking; a restored version that was tagged while locked is unlocked.

## Steps

1. `git pull` on `feat/diagram-lock`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DM-12.2 and DM-12.4 have Rust tests that name them, and the upgrade part of DM-12.1 has one.
- Every fixture of a published release opens, and is unlocked.
- The contract stays under 48,000 characters.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No size budget was raised without the numbers in Handoff.
- `06-data-model.md` has the row of `locked` in place of the paragraph Planned.
- Tick this part in README Status and rewrite README Handoff.
