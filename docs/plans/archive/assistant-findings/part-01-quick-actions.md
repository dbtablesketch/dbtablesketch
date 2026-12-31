# Part 1: Quick actions

## Goal

A person who does not know what to ask starts with one click.

## Read first

1. This plan's README.
2. AI-02 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D32 in `docs/plans/04-decisions.md`, What is sent.
4. Commands in `docs/plans/11-ui-architecture.md`.
5. The files the Code section names.

## Known facts

- The texts that are sent are the person's message and are seen in the chat: write them short and plain, in `apps/web/src/lib/i18n/`.
- The request names the selected tables already (AI-06.1): the action takes the selection of the moment of the click.
- A command that opens the panel first has to wait for its code and for the consent (AI-01.6): the action is kept until Continue and sent once.
- On a diagram without tables only Generate schema is enabled, in the panel and in the palette, with the reason.

## Code

Files: `apps/web/src/lib/features/assistant/quick-actions.svelte`, `apps/web/src/lib/features/assistant/quick-actions.ts` and its test (new), the registry of commands, `apps/web/tests/server/assistant-quick-actions.spec.ts` (new), the preview.

1. **The four** in a chat without messages: two send, two put the beginning of a sentence into the field.
2. **As commands**, with the panel closed, and before the consent.
3. **"Explain 3 tables"** with a selection, read in the fake provider's request.

## Steps

1. `git pull` on `feat/assistant-findings`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-02.1 to AI-02.3 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Nothing is sent before Continue.
- Tick this part in README Status and rewrite README Handoff.
