# Part 3: In the editor

## Goal

A person locks a diagram, closes it, and finds it locked in any browser.

## Read first

1. This plan's README and part 2's Handoff.
2. DM-12 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. SH-01.5 in `docs/plans/acceptance/05-sharing-teams.md`, for what a read-only canvas is checked by.
4. Part 1's components and part 2's Handoff.
5. The files the Code section names.

## Known facts

- `isInUseHere` in `apps/web/src/lib/features/shell/diagram-editor.svelte` is the one place that says whether anything may change: a newer file, another tab, presenting and moving to an account are there. The lock is one more reason. `isEditable` hands it on to every action, the canvas, the code and the menus.
- `apps/web/src/lib/features/diagrams/create-diagram-commands.ts` makes Save, undo and redo unavailable when it is read-only, and Make a copy by `isCopyAllowed`. Locking has to save although the diagram is read-only from that moment: apply `diagram.lock`, then save the way the menu's Save does, a linked file's question for permission (PG-09.9) included, which needs the click.
- When that save fails, the diagram stays locked on screen and not saved, as any other change that was not saved: the status says so and offers it again. Save therefore stays possible on a locked diagram with something unsaved.
- `apps/web/src/lib/features/diagrams/make-diagram-copy.ts` hands the whole `settings` to `settings.update`, which does not know `locked`: leave it out there. Make a copy into another diagram that is locked says why it cannot. `git grep -n "settings:" -- apps/web/src` finds other places that copy settings.
- Save as writes the same diagram to another place, so its file is locked as well; `copyDocument`, for a link, a template or a picture, gives a new diagram, which is unlocked.
- Take to your AI hides the part for an answer by `answerPorts` being null (`diagram-editor.svelte`).
- The agent's tools of the open page (`features/agent-tools/`) open the review: on a locked diagram it opens, and Apply is part 5's.

## Code

Files: `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/commands/editor-commands.ts`, `apps/web/src/lib/features/diagrams/create-diagram-commands.ts`, `make-diagram-copy.ts`, `apps/web/src/lib/features/diagram-links/document-copy.ts`, `apps/web/src/lib/state/core-session.svelte.ts`, `apps/web/tests/e2e/diagram-lock.spec.ts`, `diagram-lock-what-works.spec.ts` (new).

1. **`session.isDiagramLocked`**, from the document, kept by the core's events, so a change that arrives from outside shows at once.
2. **The two commands** from part 1 on the real diagram, and the command palette has them.
3. **Read-only**: the checks of SH-01.5 (`read-only-editor-pages.ts` has steps), the code read-only, the Inspector and the Tables panel without fields that write, paste and drop refused with the reason.
4. **What works**: view, search, docs, compare, export in one format of each writer, Tag a version, Make a copy (not locked), and Take to your AI without its answer.
5. **The file**: locked, downloaded, opened in a second browser context, locked there; unlocked with one click there.
6. **A linked file, a browser diagram and `/draw`** each keep the lock after a reload.

## Steps

1. `git pull` on `feat/diagram-lock`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DM-12.1 and DM-12.3 have Playwright tests that name them on the static build.
- Locking with changes that were not saved keeps them: a reload shows the diagram with the changes, locked.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The preview and the editor show the same menu items and the same lock.
- Autosave and the recovery draft of a locked diagram ask nothing after a reload.
- Tick this part in README Status and rewrite README Handoff.
