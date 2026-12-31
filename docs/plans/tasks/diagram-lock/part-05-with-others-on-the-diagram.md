# Part 5: With others on the diagram

## Goal

Two people on one diagram understand what happened when one of them locks it.

## Read first

1. This plan's README and part 4's Handoff.
2. DM-12 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. RT-04.5 in `docs/plans/acceptance/04-realtime.md` or where `grep -rn "RT-04.5" docs/plans/acceptance` finds it.
4. Part 4's Handoff.
5. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/live/live-saving.svelte.ts` collects what was refused and shows it in one list (`refused-changes-dialog.svelte`), today after coming back. A change refused because of the lock belongs there too when the person was connected all the time. Whether several arrive one after another or together, it is one list.
- Save as a copy from that list has to hold the refused changes and be unlocked. Look at what the list's copy is made from when the document on screen has gone back to the server's.
- The toast for a change of somebody else, with the name, is in `features/live/`; "Omar" in the criterion is an example. People in tests and pictures are Shibbir, Raihan, Rezaul, Minhaz and Shakib, in that order.
- Whoever locks it does not get the toast in the same tab, but does in another tab of theirs.
- The review of changes (`ChangeReviewState`) is shared by a chat's answer, a proposal and the assistant: one reason for a disabled Apply there serves all three. The diagram can be locked while a review is open, and unlocked again.
- The dashboard renames with `edit-diagram-details.ts`, the static list with `rename-diagram-dialog.svelte`. In static mode the list reads the summary of a stored document (`apps/web/src/lib/storage/diagram-summary.ts`): it can say `isLocked` without a new store.
- Typing in the code at the moment of the lock: the text that was not sent yet is a refused change like the others.

## Code

Files: `apps/web/src/lib/features/live/live-saving.svelte.ts`, `refused-changes-dialog.svelte`, the review's state and its buttons, `apps/web/src/lib/features/dashboard/diagram-card-menu.svelte`, `apps/web/src/lib/features/diagrams/saved-diagram-card.svelte`, `apps/web/src/lib/storage/diagram-summary.ts`, `apps/web/tests/server/diagram-lock.spec.ts`, `diagram-lock-at-the-same-moment.spec.ts`, `diagram-lock-levels.spec.ts` (new).

1. **The message** within a second, for locking and unlocking, and the editor read-only or editable again without a reload.
2. **The levels**: with view and comment neither menu item, and the lock is no button.
3. **The refused changes** in RT-04.5's list, for a change on the canvas, one in the code and one made offline.
4. **Apply disabled** with "This diagram is locked." in the review of a proposal, of the assistant's changes and of an agent's in the page; Decline and sending a proposal work.
5. **Rename disabled** on the dashboard and in both lists, with the reason in reach of the keyboard and a screen reader.
6. **What stands beside the diagram**: a discussion is written and a pinned thread is placed on a locked diagram.

## Steps

1. `git pull` on `feat/diagram-lock`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DM-12.3 has a test that names it on the server's build, and DM-12.5 to DM-12.8 have Playwright tests that name them.
- No change that was made at the moment of the lock vanishes without being named in the list.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The two-person tests wait for what is on the page, never for a time.
- Tick this part in README Status and rewrite README Handoff.
