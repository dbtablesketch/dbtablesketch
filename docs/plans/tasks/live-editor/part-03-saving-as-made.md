# Part 3: Changes are saved as they are made

## Goal

On a server a change is safe a moment after it is made, and two people see the same diagram.

## Read first

1. This plan's README and part 2's Handoff.
2. RT-07 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D26 in `docs/plans/04-decisions.md`, One way to save.
4. SV-06.9 to SV-06.11 in `docs/plans/acceptance/07-platform.md` and DM-03 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
5. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` is the one place that saves: `save`, the autosave timer, `saveStatus`, `hasUnsavedChanges`, `whenSavesSettle`, the conflict question, the recovery draft. The dashboard, Make a copy, Share, the docs and Tag version wait for it.
- `dirty` of the core is true while a batch waits and stays false for somebody else's.
- `POST .../versions` without a `revision` tags what is there (D38 of `live-server`); `save-before-tagging` has today's order.
- Many tests of `apps/web/tests/server/` count or hold back the `PUT`: `diagrams-saving`, `diagrams-save-status`, `diagrams-conflicts`, `diagrams-leaving`, `diagram-settings`. Those that are about saving without a connection keep it with the socket refused, the others change to the new words.
- To mend first, in a commit of its own: `#loadAgain` of `live-session.svelte.ts` looks at `hasWaitingChanges` and then opens the loaded diagram. An edit that is on its way to the core at that moment has not come back as `live.waiting` yet, so it is dropped in silence. Let an answer of the core come in between (the answer to `live.stop`, for example, comes behind the events of every edit before it), look again, and then ask for the opening without waiting for anything else, so that an edit made later belongs to the new document. The first `start()` needs nothing. Test it with an edit whose `live.waiting` comes late.
- RT-04.8 is settled in part 7's file (the new page sends what waits from the draft): nothing to do for it here.
- `core/live-session.test.ts` and the tests of part 1 run for the first time in the run of part 2's commit: read those before your first push cancels it.
- Begin with the check runs of `671408ed`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts` (as little as possible), `apps/web/src/lib/features/live/live-saving.svelte.ts` (new), `apps/web/src/lib/state/core-session.svelte.ts`, `apps/web/src/lib/features/diagrams/diagram-settings-dialog.svelte`, `apps/web/src/lib/features/version-history/`, `apps/web/src/lib/features/shell/` (the save status), `apps/web/src/lib/i18n/live-messages.ts` (new), the design preview's save status, `apps/web/tests/server/live-steps.ts`, `apps/web/tests/server/live-saving.spec.ts` (new) and the specs above.

1. **Opening** a diagram on a server makes a `LiveSession`; a diagram that is new or never saved is stored with today's `POST` first and is live from then on.
2. **The save status**: Saving..., Saved with the time, as the design preview has them.
3. **Save and Ctrl/Cmd+S** send what waits and nothing more. No autosave timer runs while live.
4. **Diagram settings** (RT-07.2): the choice is disabled with its sentence, and its value stays.
5. **Tagging** waits for one's own batches and sends no `revision`.
6. **Everything that waits for a save** waits for the confirmation in its place: leaving, switching, sharing, copying, moving, the docs in another tab.

## Steps

1. `git pull` on `feat/live-editor`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-07.1, RT-07.2 and RT-07.5 have Playwright tests; a first test shows a table added by one person on the other's canvas.
- Every server spec passes, with each changed expectation named in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No server test was made to pass by taking an expectation out without a reason in Handoff.
- Tick this part in README Status and rewrite README Handoff.
