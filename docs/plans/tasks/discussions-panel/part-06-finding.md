# Part 6: Finding a discussion

## Goal

Any thread is found again: in a list of 500, on the canvas and by its address.

## Read first

1. This plan's README and part 5's Handoff.
2. DS-02.3 to DS-02.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `features/shell/virtual-window.ts` is the window of the long lists; `features/users/user-list-window.ts` uses it with pages from the server.
- `features/shell/show-on-canvas.svelte.ts` and `show-on-canvas-address.ts` take `?table=` off the address once it was shown; `?discussion=` can go the same way.
- `auth/guards.rs` leads to `/login?next=` with the whole path and query, so the link works after signing in; test it.
- A collapsed group hides its tables: see how the search (Ctrl/Cmd+F) shows a hit in one.
- In the views Code and Docs there is no canvas: Show on canvas changes to the canvas first.

## Code

Files: `apps/web/src/lib/features/discussions/thread-list-window.ts` (new), `thread-list.svelte`, `apps/web/src/lib/features/discussions/discussion-address.ts` (new), `apps/web/src/lib/features/shell/show-on-canvas.svelte.ts` or a neighbour of it, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/tests/server/discussions-finding.spec.ts`, `apps/web/tests/server/discussions-many.spec.ts` (new).

1. **The window** over the list: fewer than 60 rows in the DOM with 500 threads, the next page before its end is reached, rows of their measured height, Back at the same place with the focus on the row.
2. **Show on canvas** for a table, a group and a note, far away and in a collapsed group.
3. **Copy link** and `?discussion=`: opens panel and thread, also after signing in; a deleted or unknown one, and an id that is none, open the diagram with the sentence.
4. **A renamed object** shows its new name in the list and the thread at once: names come from the light index, not from an answer.
5. **Measured**: 500 threads scrolled without a main-thread task over 50 ms, on the server e2e with the browser's own long-task entries.

## Steps

1. `git pull` on `feat/discussions-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-02.3 to DS-02.6 have Playwright tests on the server.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A thread id from the address is put into no request without a look at its form.
- Tick this part in README Status and rewrite README Handoff.
