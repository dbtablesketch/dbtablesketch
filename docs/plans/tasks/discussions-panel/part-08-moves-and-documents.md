# Part 8: Moves and documents

## Goal

Whoever moves a diagram knows who will read its discussions, and no export holds one.

## Read first

1. This plan's README and part 7's Handoff.
2. DM-06.5 in `docs/plans/acceptance/02-diagrams-and-storage.md` or where `grep -rn DM-06.5 docs/plans/acceptance` finds it.
3. DS-01.4, DS-01.5 and DS-06.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `GET /api/diagrams/{diagram_id}/place` answers `losing_access_count` and `is_public` (`crates/dbtablesketch-server/src/features/diagrams/place.rs`, `dto.rs`); `move-diagram-state.svelte.ts` and the preview's `preview-folders.ts` read it.
- `diagrams.discussion_count` counts events and is no number of threads: count the rows.
- `crates/dbtablesketch-server/tests/diagram_moves.rs` has the move with threads since `discussions-server`.
- `apps/web/tests/server/export-every-format.spec.ts` downloads every format from a server.
- Hold the first push as in parts 6 and 7: commit, wait in the background until `server e2e` and both `rust` jobs have ended on `15e59e9f`, fix what they found in a commit of its own, then push. The axe test of `discussions-preview` goes past the code block there for the first time.
- `thread_count` counts threads by rows of `discussion_threads`; `discussion_count` stays out of the answer (D7). A person who may move the diagram may read its threads anyway, so the number tells nothing new.
- "The same bytes" of step 4: a zip has times of its entries and a PDF its date, so say in the test which part is left out, format by format, and compare the rest.
- When `presence` (#1243) is on `develop` by the end of this part, merge it in then and measure the static build: over 1,040,000 the budget goes up once to what both need plus about 5 kB, with the numbers in Handoff.
- Begin with the check runs of `15e59e9f`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/diagrams/place.rs`, `dto.rs`, both adapters, `crates/dbtablesketch-server/tests/diagram_moves.rs`, `apps/web/src/lib/server-api/diagram-place-client.ts` and its test, `apps/web/src/lib/features/diagrams/move-diagram-dialog.svelte`, `apps/web/src/lib/i18n/move-diagram-messages.ts`, `apps/web/src/lib/features/design-preview/preview-folders.ts`, `apps/web/tests/server/move-diagram.spec.ts`, `apps/web/tests/server/discussions-in-documents.spec.ts` (new).

1. **`thread_count`** in the outlook, on both databases.
2. **The dialog** says "Its 4 discussions go with it, and the people there can read them.", in the singular for one, nothing for none; the preview first.
3. **After the move** a person who lost access gets 404 on the threads, and one who has access now reads them in the panel.
4. **Exports**: each format, a copy, a tagged version, the thumbnail and the share image are the same bytes, or the same but for their time, with 5 threads and without.
5. **A rename** on the canvas and in the code keeps the thread, and the panel shows the new name.

## Steps

1. `git pull` on `feat/discussions-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-01.4, DS-01.5, DS-06.7 and DM-06.5 have their tests: Rust for the answer and Playwright for the dialog, the names and the exports.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `sharing` answers still have no number of discussions.
- Tick this part in README Status and rewrite README Handoff.
