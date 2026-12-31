# Part 3: In the editor

## Goal

A proposal that arrives shows at once, and its address opens it.

## Read first

1. This plan's README and part 2's Handoff.
2. PR-02 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The live message `proposal` in `docs/plans/09-core-interface.md`.
4. Commands in `docs/plans/11-ui-architecture.md`.
5. The files the Code section names.

## Known facts

- `EditorDiscussions` (`apps/web/src/lib/features/discussions/editor-discussions.svelte.ts`), `discussion-summary.svelte.ts` for the badge, `followAskedAddress` in `shell/asked-address.svelte.ts` for the address, `live-discussions.svelte.ts` for messages and `discussion-polling.ts` for a time without a live connection.
- The badge needs the number when the editor opens, from the list's answer (`open_count`), without the panel's code.
- `?proposal=` survives signing in first through `next`. What is no UUID goes into no request.
- The first load of the editor has a budget; the panel gets one of its own (`discussionsPanelGzipBytes` is the pattern).
- Begin with the check runs of `8530e8be`: the tests of part 2 run there for the first time. This handover commit is only local, so that the run goes on. Build this part first, look then, fix what failed in a commit of its own, and push once, after its `js`, `e2e` and `server e2e` jobs have ended.
- The panel needs a line for the end of the access, as `DiscussionsPanel` has with `end`, and a word for a list that shows and could not be read again (both in Handoff of part 2): they belong here, since here they can happen.
- A save of the diagram, a full reload and a change of access can come together with a `proposal` message: the order must not matter, since each only asks to read again (D3).
- The right panel's tabs show icons in every editor of a server from here on (D7). The tests of the other tabs find them by role and name, which stays; look at `design-parity` pictures of the right panel, and at the one test that measures the tab bar at 1,024 pixels.
- `stable-and-beta-site` (#1437) puts every stored name (localStorage, IndexedDB, channels, locks) through `storageName(...)` of `storage/storage-names.ts`. It merges later than this task. When this part stores something, keep its name in one constant, so that the line is easy to change.
- Begin with the check runs of `8530e8be`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/proposals/load-proposals-panel.ts`, `apps/web/src/lib/features/proposals/editor-proposals.svelte.ts`, `apps/web/src/lib/features/proposals/live-proposals.svelte.ts`, `apps/web/src/lib/features/proposals/proposal-address.ts` (new), `apps/web/src/lib/features/shell/`, the registry of commands, the size budgets, `apps/web/tests/server/proposals-panel.spec.ts`, `apps/web/tests/server/proposal-link.spec.ts` (new).

1. **The tab** with its badge, View > Proposals, its command.
2. **Live**: sent, applied, declined, reopened, deleted; after a lost connection everything is read again; expiry without a message.
3. **The link**, signed in, after signing in, of a deleted one, of another diagram's.
4. **The static build** has no text of it: the check that looks for the discussions' panel looks for this one too.

## Steps

1. `git pull` on `feat/proposals-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PR-02.1 to PR-02.3 have server tests that name them, with two people.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A diagram with the level none tells nothing, also not the number.
- Tick this part in README Status and rewrite README Handoff.
