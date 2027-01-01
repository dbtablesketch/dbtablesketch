# Part 1: In the design preview

## Goal

The owner can see where a key goes and what it says before anything is stored.

## Read first

1. This plan's README.
2. AI-13 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D37 in `docs/plans/04-decisions.md`.
4. The files the Code section names.

## Known facts

- The admin's section is `apps/web/src/lib/features/assistant-settings/assistant-section.svelte` with its state and `load-preview-assistant-settings.ts`, which shows how a section gets into the design preview. The account's page is `apps/web/src/lib/features/accounts/account-page.svelte` at `/settings/account`.
- The AI button's menu is `apps/web/src/lib/features/shell/ai-menu.svelte`. An entry is there when its command is registered; the panel's states for the preview are in `apps/web/src/lib/features/assistant/fake-chats.ts`.
- The words matter most here. The section has to say, in one or two sentences each: the key is kept encrypted on this server and not shown again, not to an admin either; the questions are paid with it; the schema goes to that provider. And when it rests, why: own keys were turned off, or the address is gone.
- The people in previews are Shibbir, Raihan, Rezaul, Minhaz and Shakib, in that order.

## Code

Files: `apps/web/src/lib/features/assistant-settings/own-key-section.svelte`, `own-key-state.svelte.ts` and its test (new), `assistant-section.svelte`, `apps/web/src/lib/features/shell/ai-menu.svelte`, `apps/web/src/lib/i18n/`, the design preview's settings page, `apps/web/tests/server/own-ai-key-preview.spec.ts` (new).

1. **The person's section**: provider (a list), model (text, with an example for each public provider), key (never filled in; "A key is set" with Replace and Delete), the switch "Use the server's AI in place of my key", which is there only when the admin has a provider, Save, and Send a test request with its steps, as the admin's section shows them.
2. **Its states** by `?show=`: none, set, rests because of the admin, rests because the address is gone, has to be entered again, the last failure.
3. **The admin's section**: the switch "People can use their own key", and the list of addresses with a name, a kind and an address, each with Remove, which asks when somebody uses it and says how many people, without names.
4. **The menu entry** "Use your own AI key" with its line, and in the panel's head whose key is used, with the host and the model.

## Steps

1. `git pull` on `feat/own-ai-key`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every state has its picture in the preview, in both themes and at 360 px (Playwright).
- axe finds nothing on both sections.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No text promises more than D37 says about who can read the key.
- Tick this part in README Status and rewrite README Handoff.
