# Part 1: The panel in the design preview

## Goal

The owner can look at the panel before it is in the editor.

## Read first

1. This plan's README.
2. AI-01.5 to AI-01.8, AI-06.6 and AI-07.1 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D32 in `docs/plans/04-decisions.md`, Turning it on.
4. The right panel in `docs/plans/11-ui-architecture.md`.
5. The files the Code section names.

## Known facts

- The discussions panel is the pattern (`apps/web/src/lib/features/discussions/`): `discussions-panel.svelte`, `message-field.svelte`, `message-text/`, `fake-discussions.ts`, and `apps/web/src/lib/features/design-preview/` for `?show=`.
- The right panel has narrow windows and phones to fit: at 1,024 pixels the tabs stand beside the avatars.
- States to draw: nothing asked yet, consent, writing, counting tables, finished with and without a suggestion, left out, cut off with Continue, stopped, each failure of AI-11.3 with who can help, the day's limit, read only, not saved yet.
- `apps/web/src/lib/i18n/` holds every text. Example people are the owner's (Shibbir, Raihan, Rezaul, Minhaz, Shakib, in that order), if any are needed.
- The app names no provider or model by itself: it shows the host and the model the admin set.

## Code

Files: `apps/web/src/lib/features/assistant/` (new: `assistant-panel.svelte`, `assistant-message.svelte`, `assistant-field.svelte`, `assistant-consent.svelte`, `suggestion-line.svelte`, `assistant-chat.ts` for the types, `fake-chats.ts`), `apps/web/src/lib/i18n/assistant-messages.ts` (new), the preview, `apps/web/tests/e2e/assistant-preview.spec.ts`, `apps/web/tests/e2e/design-parity-assistant.spec.ts` (new).

1. **The messages** of both sides, with the parts of an answer and the line of its suggestion: counts, View changes, Undo all, Applied or Undone.
2. **The field**: Enter sends, Shift+Enter makes a line, 10,000 characters at most, Stop while an answer runs.
3. **The consent**: host, model, what is sent, Continue.
4. **Every state** above, each by its own `?show=` value or a switch in the page.
5. **The text of an answer** through `message-text.svelte` without links, Copy on code blocks, table names in backticks as buttons.

## Steps

1. `git pull` on `feat/assistant-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `assistant-preview.spec.ts` names AI-01.6, AI-01.7 and AI-01.8 on the preview; the pictures are there in both themes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No `{@html}` in the folder, as `no-html-from-text.test.ts` checks for discussions.
- Tick this part in README Status and rewrite README Handoff.
