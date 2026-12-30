# Part 9: Table names, and texts that attack

## Goal

An answer can point at a table, and can do nothing else.

## Read first

1. This plan's README and part 8's Handoff.
2. AI-06.5, AI-06.6 and AI-01.8 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`), DS-10 in `docs/plans/acceptance/05-sharing-teams.md`.
3. The files the Code section names.

## Known facts

- The attack texts are in `apps/web/src/lib/features/discussions/message-text/attack-texts.ts`; `read-message.ts` makes nodes and never HTML, and links have to be turned off there by an option and not afterwards.
- A name in backticks is a table when exactly one has it, with or without its schema; two of the same name in two schemas stay text unless the schema is there.
- Locating is the command the Issues panel uses. A table that was deleted meanwhile turns into text.

## Code

Files: `apps/web/src/lib/features/discussions/message-text/`, `apps/web/src/lib/features/assistant/table-name-button.svelte`, `apps/web/src/lib/features/assistant/named-table.ts` and its test (new), `apps/web/tests/server/assistant-attacks.spec.ts`, `apps/web/tests/server/assistant-table-names.spec.ts` (new).

1. **Names** as buttons, by keyboard too, in the message and in the reasons of what was left out.
2. **The attack texts** in an answer, a suggestion's names, notes and comments, and the person's own message: in the panel, the line of counts, the review and the undo step. No link, image, element, dialog or request.
3. **Copy** on code blocks gives exactly the text.

## Steps

1. `git pull` on `feat/assistant-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-06.6 and AI-01.8 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The messages of discussions look and work as before.
- Tick this part in README Status and rewrite README Handoff.
