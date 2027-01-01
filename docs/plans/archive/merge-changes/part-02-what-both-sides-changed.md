# Part 2: What both sides changed

## Goal

The core says what a merge would take and what it has to ask, and changes nothing.

## Read first

1. This plan's README and part 1's Handoff.
2. PG-19 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. D33 in `docs/plans/04-decisions.md`, Merging.
4. RT-01.3 to RT-01.6 in `docs/plans/acceptance/05-sharing-teams.md`.
5. The rows of `merge.review` and `merge.apply` in `docs/plans/09-core-interface.md`.
6. The files the Code section names.

## Known facts

- `crates/dbtablesketch-core/src/editing/revert.rs` takes changes back field by field where the document still has the value they gave: `Revert::take_back`, `take_fields_back`, `take_parts_back`, `rest_of_place`, and `revert_fit.rs` finds what does not fit together any more. A change with `before` from `other` and `after` from `base`, taken back on `mine`, is the merge of that change. What a revert keeps, it only counts (`keep`, `first_kept`); a merge needs to know each one with its values.
- `crates/dbtablesketch-core/src/editing/list_change.rs` makes the changes of a whole list object by object, `crates/dbtablesketch-core/src/code_mode/document_change.rs` those of the places: both compare two documents already.
- `crates/dbtablesketch-core/src/tools/document_diff.rs` (`diff`) compares as JSON over `OBJECT_LISTS` and `LAYOUT_FIELDS`. It leaves out named schemas, sample data, settings, the diagram's name and description, and all places, which a merge has.
- All three are read with `read_document`, so an older `format_version` is the current one before anything is compared, and a newer one is refused with a code of its own. A different `id` of the diagram is another refusal, and so is `settings.locked` of `other` when mine is not locked (PG-19.8): the answer names the reason, and the app only shows it.
- Sample data is compared cell by cell where both have the same columns and rows, and as a whole otherwise. Check what a revert does with `Change::Cell` and `Change::Records`.
- The dialect is one field. When one side changed it and the other added a column, that column keeps its type's text and may be in Issues afterwards: that is no conflict, but look that the reader takes the document.
- Two objects of the same name both stay and are in Issues (RT-01.6).
- `core.wasm` has about 1,600 bytes left of its budget (CR-04.10). Measure first: a build with the comparison alone, before the rest is written (`docs/plans/03-feature-scope.md`, What is unknown). `live-core.wasm`, which the app of a server runs for the server's diagrams, does not need it; look which module `/draw` runs. A cargo feature keeps it out of the one that does not.
- The TypeScript core has neither `patch.review` nor this.
- `feat/diagram-lock` at `fa4cf930` is merged in: format version 9 with `settings.locked` is there. Its refusals (`locked`, `diagram.lock`) are still being written on that branch, so do not build on them yet.
- No cargo on the laptop but `cargo fmt`: CI compiles, tests and measures the modules. Push the comparison alone first and read the sizes from that run, as the facts ask.
- Hold the first push until the browser tests on `8ccd00aa` have ended, since they are the first that see part 1's dialog; mend what failed there first.
- Begin with the check runs of `8ccd00aa`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-core/src/merging/mod.rs`, `three_documents.rs`, `conflicts.rs`, `merge_requests.rs` (new), `crates/dbtablesketch-core/src/editing/revert.rs`, `crates/dbtablesketch-core/src/protocol/request_types.rs`, `packages/core-protocol/src/requests.ts` with the generated types, `crates/dbtablesketch-core/tests/merge_review.rs` (new), fixtures in `packages/core-protocol/fixtures/merge/` (new), `docs/plans/09-core-interface.md`.

1. **`changes_between(base, other) -> Vec<Change>`** over all of the document: objects, places, records, name, description, dialect, settings one by one, `dbml_text` as a field of its own (part 4).
2. **Each change on `mine`**: taken where `mine` has the value of `base`; nothing where it has the value of `other` already; else a conflict, or `mine` stays without a question for what D5 of this plan names.
3. **`Conflict`**: `{ key, kind, id, name, table_name, field, before, mine, other, also }`, with `key` stable for the same three documents, and `also` the further changes that go with it. A delete against a change has `field: null`.
4. **`merge.review { base, other }`** answers `{ merged, conflicts, other_text_changed }` or fails with `merge_refused` and a `reason` in the details: `other_diagram`, `newer_format`, `unreadable`, `other_is_locked`.
5. **Fixtures**: three files and the expected answer, one folder for each kind of object and each kind of conflict, read by one test.

## Steps

1. `git pull` on `feat/merge-changes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every kind of object and every field of the document has a fixture in which only one side changed it, and one in which both did.
- A test walks the fields of the file's JSON Schema, so that a field added later without a merge fails it.
- `merge.review` leaves the document, its revision and its undo history as they were.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The size of both modules, before and after, is in Handoff.
- `editing/revert.rs` still does for undo what it did: its tests are unchanged.
- Tick this part in README Status and rewrite README Handoff.
