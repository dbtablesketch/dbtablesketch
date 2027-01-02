# Part 5: Conflicts have a notice

## Goal

When two people meet, both know what became of their change.

## Read first

1. This plan's README and part 4's Handoff.
2. RT-01.3 to RT-01.6 and RT-05.2 to RT-05.5 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D26 in `docs/plans/04-decisions.md`, Conflicts.
4. Live editing (Phase 3) in `docs/plans/09-core-interface.md`, `replaced` and `not_applied`.
5. The files the Code section names.

## Known facts

- `replaced` names the last person who had set each field and never layout; both people read it from the same `batch` message: the one who was replaced finds the own id in it.
- `describeRefusedStep` (`features/diagrams/refused-step.ts`) takes `nameOfUser`, which nobody gives yet; `versionBeforeRestore` (D19 of `own-undo`) names the version tagged before a restore.
- The server's refusal of an undo of typed code has no `user_id`: the editor adds the name itself from the batches it has met.
- `fieldLabel` of the version comparison has a name for each field.
- The whole CI run of part 3 found what no local check did. Do the same again: read the run of part 4's commit until `acceptance` and `server e2e` have finished before your first push, `code-mode-whole.spec.ts` and the size of `dbml.wasm` (406,600 bytes) first, and mend what failed in a commit of its own.
- Begin with the check runs of `79241d03`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/live/conflict-notices.ts`, `field-labels.ts` or the one of `features/version-history/` moved to a shared place, `apps/web/src/lib/i18n/live-messages.ts`, `apps/web/src/lib/features/diagrams/create-diagram-commands.ts`, the design preview of the notices, `apps/web/tests/server/live-conflicts.spec.ts` (new).

1. **The names**: a map of the ids met in messages, and "Deleted account".
2. **Replaced** (RT-01.4): one notice for a batch, both values short enough to read, "and 3 more" beyond the first; for layout none.
3. **Refused** (RT-01.5, RT-01.6): the step's name, the reason and who, from `not_applied` and `refused` once, not twice.
4. **Taken along** by a delete at the same moment: both are told.
5. **Undo's notices** get their names; RT-05.5 for an import, a dialect change and a Restore.
6. **Many at once** (coming back after an hour) are one list; part 7 shows it.
7. **Held back messages**: `live-steps.ts` holds and lets go what a page receives, so "the same moment" is exact.

## Steps

1. `git pull` on `feat/live-editor`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-01.3 to RT-01.6 have Playwright tests with messages held back, and Vitest tests for each sentence.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No sentence shows an id, and a name with HTML in it is text.
- Tick this part in README Status and rewrite README Handoff.
