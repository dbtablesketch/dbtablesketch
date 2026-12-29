# Part 1: A patch on a copy

## Goal

The core says what a patch would do to the open diagram, and the diagram stays as it is.

## Read first

1. This plan's README.
2. Planned requests in `docs/plans/09-core-interface.md` (`patch.review`).
3. D30 in `docs/plans/04-decisions.md`, One patch format, and Against a newer document.
4. AI-08 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
5. PR-01.2 and PR-01.3 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
6. The files the Code section names.

## Known facts

- `crates/dbtablesketch-core/src/editing/link_patch.rs` does this for a new diagram: refused operations, unknown fields, a trial on a copy, `LinkIds`, `move_unplaced`. It refuses a diagram with objects.
- `LinkIds` (`crates/dbtablesketch-core/src/editing/link_ids.rs`) treats every id as the link's. Here an id the document has means that object, and only ids an operation makes get a new one; an operation that makes an id the document has is refused (PR-01.3). `checks_of_updated_column` and `in_link_words` have to hold for both.
- `move_unplaced` (`crates/dbtablesketch-core/src/editing/link_layout.rs`) takes everything not in `placed_ids` as unplaced: here only what the patch made may be placed, or the whole diagram would move. A table that was there keeps its place, size, color and lock.
- The three lists are those of `crates/dbtablesketch-core/src/tools/document_diff.rs`, which reads two files. Give it a way in for two documents in memory, without writing and reading them.
- A proposal may hold fewer operations than a link: `diagram.update`, `settings.update`, `dialect.change` and `records.*` are refused too. The contract has that list (`$defs/proposal`); keep one list in the core that a test compares with it. `objects.delete` and what else removes something are allowed.
- `core.wasm` was 470,710 of 472,000 bytes gzip on 2026-12-29, and the four modules together stay under 2,000,000. Write down what each step adds.

## Code

Files: `crates/dbtablesketch-core/src/editing/patch_review.rs` (new), `crates/dbtablesketch-core/src/editing/link_ids.rs`, `crates/dbtablesketch-core/src/editing/link_layout.rs`, `crates/dbtablesketch-core/src/editing/link_patch.rs`, `crates/dbtablesketch-core/src/tools/document_diff.rs`, `crates/dbtablesketch-core/src/protocol/` (request type and capability), `packages/core-protocol/src/generated/` (by `ts-rs`), `packages/core-protocol/src/requests.ts`, `packages/core-protocol/conformance/checks/`, `crates/dbtablesketch-core/tests/patch_review.rs` (new), `docs/plans/09-core-interface.md`.

1. **`patch.review { ops, gives_ids?, snap_step? }`** answers `{ bytes, added, changed, removed, ops }`; the other fields of the plan come with part 2. `ops` are the operations with their new ids and the `layout.move` that places what has no position, so that running them again gives the same diagram.
2. **Without `gives_ids`** ids stay as they are, and an id that is made twice or not at all fails.
3. **A failure** has `details.op_index`, and `message` has the objects' names in the place of ids: the writer's own ids stay as they wrote them.
4. **Placing** as AI-08.1 and AI-08.2 have it, notes too, and a new table in a group that is there: beside its group when nothing else links it.
5. **Tests**: 1, 10 and 200 new tables on a diagram with groups and notes, nothing overlapping and on the grid; an empty diagram laid out from the origin; the open document, its undo steps and its revision the same before and after; every refusal of PR-01.2; a patch that changes nothing.

## Steps

1. `git pull` on `feat/change-review`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/patch_review.rs` names AI-08.1 and AI-08.2.
- A conformance check runs `patch.review` against the native core and `core.wasm`.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `patch.apply` for links answers as before: `link_patch_fixtures.rs` and `schema_patch_fixtures.rs` pass unchanged.
- The request's row in `09-core-interface.md` says which fields exist by now.
- Tick this part in README Status and rewrite README Handoff.
