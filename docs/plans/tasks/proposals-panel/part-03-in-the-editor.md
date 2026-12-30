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
