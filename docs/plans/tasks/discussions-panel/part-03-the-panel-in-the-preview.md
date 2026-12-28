# Part 3: The panel in the preview

## Goal

The owner can look at every state of the panel at `/d/online-shop`.

## Read first

1. This plan's README and part 2's Handoff.
2. Right panel and Design preview parity in `docs/plans/11-ui-architecture.md`.
3. DS-02, DS-04, DS-06 and DS-10 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `features/shell/right-panel.svelte` is shared by the preview and the editor; its tabs are a fixed list of two, and its arrow keys flip between them.
- `RightPanelTab` of `state/layout-state.svelte.ts` is remembered in the browser. A remembered `discussions` in a build or place without them has to fall back to Issues.
- The panel is 288 px wide, on small screens at most 300 px over the canvas. Three tabs with their numbers have to fit.
- `preview-editor.svelte` reads `?show=`; `preview-people-access.ts` has the sample people.
- CI on `a6a47772` came to its end. Mend these first, each in a commit of its own:
  - `js`: five texts of `slow-texts.timing.test.ts` take 50.4 to 136.5 ms on CI's runner, of 50 allowed: a list of 480 lines, lines after a deep quote, link titles that do not end, nested lists, pairs of marks. The limit of 50 ms stays: lower `maximumWork`, or give these patterns their real cost, with room for a runner three to four times slower than the laptop. A usual long message (a page of text with a list, some links and a code block) has to be formatted still: test one.
  - `ds_06_4_an_answer_at_the_same_moment_is_never_deleted_by_the_starter` (`tests/discussion_rights.rs:435`) failed on PostgreSQL in the pull request of `live-editor`, for its head start of 100 ms. Mend it as `ds_04_3` was, by who waits and not by time, and look whether another test of discussions counts on a time.
  - `performance` failed in eleven tests at once, also in exports and imports this branch does not touch: a slow runner. Look at it again in the next run; change no limit.
- `live-editor` (#1213) was not in `develop` yet at the handover, it only waited for a test to run again. Do the mending above first. The adviser writes to this tab once it is merged: then `git fetch` and merge develop in before touching `right-panel.svelte`, `layout-state.svelte.ts` or `preview-editor.svelte`. When nothing has come by the time you need those files, look at `gh pr view 1213 --json state` yourself, and until it is MERGED build the components that are files of their own.
- The server cannot list one object's threads (`listThreadsOf` reads page after page until one comes). That is enough here; `discussion-badges` decides whether the server gets a filter.
- Begin with the check runs of `a6a47772`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/discussions/` (`discussions-panel.svelte`, `thread-list.svelte`, `thread-list-row.svelte`, `thread-view.svelte`, `message-view.svelte`, `message-field.svelte`, `delete-discussion-dialog.svelte`, `thread-times.ts`), `apps/web/src/lib/features/discussions/load-discussions-panel.ts`, `apps/web/src/lib/features/shell/right-panel.svelte`, `apps/web/src/lib/state/layout-state.svelte.ts`, `apps/web/src/lib/features/design-preview/preview-discussions.ts` (new) and `preview-editor.svelte`, `apps/web/tests/server/discussions-preview.spec.ts` (new).

1. **The right panel** takes its tabs as a list, so that Discussions is there only where it is given; arrow keys, Home and End go through all of them.
2. **The list**: Open and Resolved, New discussion, Mark all as read, each row as DS-02.3 names it with an unread dot that has a text; the empty states of both tabs.
3. **A thread**: Back, the object's name, Show on canvas, Copy link, Resolve or Reopen with who and when, the messages with author, time and "edited", older ones by a button, the menu of a message (Change, Delete) and of the thread (Delete).
4. **The field**: what it hangs on, Send, Ctrl/Cmd+Enter, the count from 9,000 code points on, the problem with Try again, "Your reply opens this discussion again." in a resolved thread.
5. **Levels**: with view no New discussion, field, Resolve or menu, and DS-06.6's sentence.
6. **The preview** with `fake-discussions.ts`: `?show=discussions`, and with `view-only` and `can-comment` their levels; one thread has every format, one is long, one resolved, one of a deleted account and one with a deleted first message.
7. **Light and dark**, axe, and the smallest width.

## Steps

1. `git pull` on `feat/discussions-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- A server e2e test walks through the preview's panel; axe finds nothing in the list, a thread and the field in both themes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The preview without `?show=` looks as before but for the third tab in a build that has it.
- Tick this part in README Status and rewrite README Handoff.
