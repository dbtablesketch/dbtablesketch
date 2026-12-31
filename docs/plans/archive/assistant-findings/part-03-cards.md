# Part 3: Findings as cards

## Goal

A review is a list of things one can look at, one by one, on the diagram.

## Read first

1. This plan's README and part 2's Handoff.
2. AI-04.2, AI-04.3 and AI-04.6 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`), DS-08 in `docs/plans/acceptance/05-sharing-teams.md`.
3. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/discussions/discussion-badges-layer.svelte` and `badge-places.ts` draw badges and know where they stand; Tab reaches them by `badge-tab-step.ts`.
- The change list with old and new values is `apps/web/src/lib/features/change-review/change-review-list.svelte`.
- The server checked each finding's change alone and says when it does not run; an unknown table's name shows as text.
- Dismissed is kept in the chat's storage, so it survives a reload and goes with `/new`.
- **A finding has no change yet**, unlike what the line about the server above says: `Finding` in `findings.rs` has `title`, `reason`, `table_ids` and `unknown_tables` only. So begin with the server's half, in a commit of its own: `report_findings` takes an optional change for each finding, in the same patch contract as the suggestion's tool; each is checked alone against the diagram of the question by the same code that checks a suggestion (no second checker), with the same bounds and refused operations (AI-05.4); one that does not run is kept without its operations and with the reason (AI-04.3). It goes out in the `findings` message with its operations and made ids, as a suggestion's part does. Extend `docs/plans/13-assistant-answers.md`, the tool's schema and its golden tests, `instructions.md`, and the types in the browser with it.
- A finding stored in a chat before this has no change: read it as one without a change.
- What is dismissed belongs to the finding in this chat, so it needs something of its own to be named by (an answer can bring findings in several messages, and Ask again brings new ones).
- `proposals-panel` is below this branch: its look at proposals uses `change-review-list.svelte` too, so leave its props as they are or extend them.
- Work locally: nothing is pushed (README, Local only for now). One `cargo` command at a time, `cargo clean` at the end: another session works beside this one on a laptop of 8 GB, on the presentation and presence files. Leave those alone.
- No test of parts 1 and 2 has run, and none of parts 6 to 8 of `proposals-panel`.

## Code

Files: `apps/web/src/lib/features/assistant/finding-card.svelte`, `apps/web/src/lib/features/assistant/finding-badges.ts` (new), `apps/web/src/lib/features/assistant/assistant-message.svelte`, `apps/web/src/lib/features/discussions/discussion-badges-layer.svelte`, `apps/web/tests/server/assistant-findings.spec.ts`, `apps/web/tests/e2e/design-parity-assistant-findings.spec.ts` (new).

1. **The card**: title, reason, tables that locate, changes; without Apply when there is none or it does not run, with the reason.
2. **The badges**: open the first card of the table; none in image export, presentation and the static build.
3. **Dismiss** and Show dismissed.
4. **Thirty findings** stay readable: the list folds what is not looked at.

## Steps

1. `git pull` on `feat/assistant-findings`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-04.2, AI-04.3 and AI-04.6 have tests that name them; the pictures are there in both themes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The badges of discussions look and work as before.
- Tick this part in README Status and rewrite README Handoff.
