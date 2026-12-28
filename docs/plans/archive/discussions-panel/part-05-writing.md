# Part 5: Writing

## Goal

A member and a guest can write, and each person is offered what their level allows.

## Read first

1. This plan's README and part 4's Handoff.
2. DS-01.6 and DS-06 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `features/sharing/diagram-access.svelte.ts` has the level and what it allows; `live-editor` tells it when the level changes while connected. A level that is lowered while somebody writes must keep the text.
- Deleting somebody else's message needs edit, changing it is nobody's right. The starter deletes a whole thread with comment only while every message in it is theirs; the server judges, and its 403 is shown.
- The server answers 422 `anchor_not_found` for an object that is gone, or that is not confirmed yet: a table just drawn may still be on its way. Wait for the confirmation of one's own changes before the first message goes out.
- `access-steps.ts` and `sharing-steps.ts` of the server tests have a guest, a member and their pages.
- CI of `6f7c63bd` (part 3) ended with `performance`, `js` and every e2e shard passed; three jobs were cancelled by the push of part 4, `server e2e` among them, so `discussions-preview.spec.ts` has no result yet.
- `presence` (#1243) raised the budget of all JavaScript to 1,040,000 for its own 5.3 KB, measured without this branch. When this part goes over 1,030,000, raise it here to 1,040,000 as well; whoever merges second adds the two measured growths up.
- A sign-in as somebody else in the open editor (RT-04.4) keeps the first person's id in the panel: until this part ends, own messages must not be offered for changing to another account. Read the id from `liveSaving` where it is known, or open the panel's state anew when it changes.
- Nobody has looked at the panel in a browser: look at `/d/online-shop?show=discussions` in the dev server once, in both themes and at the panel's smallest width, before writing on.
- Begin with the check runs of `1be647b1`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/discussions/` (state and components of parts 2 and 3), `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/tests/server/discussion-steps.ts`, `apps/web/tests/server/discussions-writing.spec.ts`, `apps/web/tests/server/discussions-levels.spec.ts` (new).

1. **Starting and answering** for real, with the order of the server.
2. **A failed send** (no network, 500, 429, a lost session): the text stays with the reason and Try again; the same ids go out, and one message is stored.
3. **Changing**: the field with exactly what was typed; "edited" afterwards; an empty text is refused in the field.
4. **Deleting** asks first and says that it cannot be undone; a deleted first message with answers shows "Message deleted"; the last one takes the thread along and leads back to the list.
5. **Levels**: view, comment and edit, a level lowered while writing, and access that ended.
6. **Leaving the page** with unsent text asks (Decisions).

## Steps

1. `git pull` on `feat/discussions-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-01.6, DS-06.2 (a guest), DS-06.5 and DS-06.6 (view, comment, edit) have Playwright tests on the server.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No request of discussions makes the save status change.
- Tick this part in README Status and rewrite README Handoff.
