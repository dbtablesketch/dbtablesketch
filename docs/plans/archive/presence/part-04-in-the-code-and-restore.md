# Part 4: In the code, and Restore

## Goal

Code mode shows the others at their text, and nobody restores a version over somebody's work without knowing.

## Read first

1. This plan's README and part 3's Handoff.
2. RT-02.4, RT-02.9 and RT-07.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. VH-04.1 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- A place in the text is a place in one revision of it. `apps/web/src/lib/features/code-mode/code-sync.svelte.ts` applies the others' edits by `applyCoreEdit`; decorations move with every change by `mapPos`. A message may come before the batch it was made after: send the revision along and keep the entry until the text is there.
- One's own typed text that is not sent yet is not in the others' text: send the place moved back over it, as `own_waiting` does for a batch.
- `apps/web/src/lib/features/version-history/restore-version-dialog.svelte` has the checkbox, `version-history-state.svelte.ts` tags and then replaces (`replace-with-version.ts`). Tagging takes the server's document: look in `crates/dbtablesketch-server/src/features/versions/` that changes which are confirmed but not written yet (up to 10 seconds) are in it.
- `core.wasm` has about 1.2 kB left in its budget; the new field of `document.replace` is in both cores.
- `apps/web/src/lib/features/live/conflict-notice.ts` and `conflict-sentences.ts` make the notices; RT-05.5's refusal names the version tagged before the restore.
- In `loadLive` of `diagram-editor.svelte` the live connection and presence are loaded by one `Promise.all`: a presence chunk that does not come takes live saving along. Presence is the smaller thing: without it the editor has to be live all the same. When `loadLive` can run twice, the first `DiagramPresence` has to be closed (its effect and its `visibilitychange` listener stay otherwise).
- `server e2e` and the Linux and Windows `rust` jobs have not had a result on this branch at all, since each push cancelled them: read them on `bd73982e` before the first push of this part.
- The code editor is a chunk of its own: `code-cursors.ts` belongs there, and the static build must not grow by it (about 4,700 bytes are left).
- `core.wasm` has about 1.2 kB left: measure `restored_version` early.
- Begin with the check runs of `bd73982e`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/presence/code-cursors.ts` (new, a CodeMirror extension in the editor's own chunk), `apps/web/src/lib/features/code-mode/code-editor-extensions.ts`, `code-sync.svelte.ts`, `crates/dbtablesketch-core/` (the operation `document.replace`), `packages/core-protocol/`, `apps/web/src/lib/features/version-history/`, `apps/web/src/lib/features/live/conflict-notice.ts`, `apps/web/src/lib/features/shell/menu-bar.svelte`, `apps/web/src/lib/state/layout-state.svelte.ts`, `apps/web/tests/server/presence-code.spec.ts`, `apps/web/tests/server/presence-restore.spec.ts` (new), `docs/plans/09-core-interface.md`.

1. **`code-cursors.ts`**: a line in the person's color with the name above it, and their selection behind the text; the name hides after 3 seconds and is back on hover and when it moves. Read by no screen reader.
2. **Sending** the own selection in the text with its revision, by the same `PresenceSender`.
3. **View > Show other cursors**, on by default, kept in this browser: pointers and code cursors go, avatars and outlines stay. The command is there only on a server.
4. **Restore with others here**: "Omar is editing this diagram." (two: "Omar and Sara are editing this diagram.", more: "Omar and 3 others ..."; somebody who may only view is not named), and the checkbox is on and disabled with the reason. Somebody who comes while the question is open changes it.
5. **`restored_version`** in the operation, and the others' notice "Sara restored the version Before launch."; it takes the place of any notice about single objects.
6. **Tests**: lines added above a cursor, a cursor in text that is only typed, a restore with a change of the other a moment before, which the tagged version has.
7. **RT-05.5 with Restore** in a browser test: undoing a Restore after the other changed something is refused with who did and the name of the version tagged before it.

## Steps

1. `git pull` on `feat/presence`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-02.4 and RT-07.6 have Playwright tests on the server; alone, the tests of VH-04.1 pass unchanged.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A stored batch from before this part still runs.
- Tick this part in README Status and rewrite README Handoff.
