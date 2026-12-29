# Part 4: Deleted objects

## Goal

Nothing written is lost because a table was.

## Read first

1. This plan's README and part 3's Handoff.
2. DS-05 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The panel shows "Deleted table" without a name since `discussions-panel`; whether the object is there is read from the light index.
- While a version is restored or the diagram is loaded again the index is empty for a moment: that is no deleted object.
- Who deleted an object is in the notice of `live-editor` (`apps/web/src/lib/features/live/removal-notice.ts`, `removed-objects.ts`); without a live connection nobody is named. `RemovedObjects` knows only what is selected, open or typed in the editor's own fields, not what a message is about: give it that object.
- The server answers 422 `anchor_not_found`.
- D13 stands: the speed of DS-03.7 is the `performance` job's. When its numbers come, write them into Handoff.
- Nobody has looked at the badges on the real canvas in a browser. When CI has built the server binary for a green commit, take that artifact when there is one and look once, at 100%, 50% and 25%; do not build it on the laptop.
- Begin with the check runs of `ac0514fc`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.
- `boxes` in `discussion-badges-on-canvas.svelte` depends on `canvasView.nodes`, and these change while the canvas is panned, each time tables come into view. Then every box, the grid and all badges are made anew for 2,000 tables, against what the comment of `placeBadges` says. Read the numbers of `discussion-badges-speed.spec.ts` first; when a pan is over its budget or near it, take only the boxes of nodes that differ from the light index (a drag, a resize) and keep the rest.

## Code

Files: `apps/web/src/lib/features/discussions/` (`thread-list-row.svelte`, `thread-view.svelte`, `message-field.svelte`, the states), `apps/web/src/lib/features/live/removed-objects.ts` when it has to be asked, `apps/web/src/lib/features/design-preview/preview-discussions.ts`, `apps/web/tests/server/discussions-deleted-objects.spec.ts` (new).

1. **"Deleted table users"** in the list and the thread with the last name, Show on canvas disabled with a reason; answering and resolving go on.
2. **Back again** by Undo, Redo, a restored version and an import that replaces the diagram: name, badge and unread mark, without a reload.
3. **While a first message is written**: Send keeps the text and offers the whole diagram, with who deleted what when that is known, else "The table users was deleted. Discuss the whole diagram?". The same ids go out.
4. **The preview** has a deleted table's thread and the offer.

## Steps

1. `git pull` on `feat/discussion-badges`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-05.1, DS-05.2 and DS-05.5 have Playwright tests on the server, the last with two people.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No thread flickers to "Deleted" while a diagram opens.
- Tick this part in README Status and rewrite README Handoff.
