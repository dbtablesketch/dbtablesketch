# Part 4: In the editor

## Goal

Who may edit finds the assistant and asks; for everybody else nothing says that it exists.

## Read first

1. This plan's README and part 3's Handoff.
2. AI-01.4 to AI-01.7 and AI-10.8 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. NV-04 in `docs/plans/acceptance/07-platform.md`.
4. Commands in `docs/plans/11-ui-architecture.md`.
5. The files the Code section names.

## Known facts

- The AI button's menu is `apps/web/src/lib/features/shell/ai-menu.svelte` with `apps/web/src/lib/i18n/ai-menu-messages.ts`; the assistant is its first item. Below 640 pixels the button is not there: the command and the View menu lead to the panel then.
- `EditorDiscussions` (`apps/web/src/lib/features/discussions/editor-discussions.svelte.ts`) is the pattern for a tab that comes with a level and goes with it, `load-discussions-panel.ts` for the loader, `message-announcer.ts` for the screen reader.
- The first load of the editor has a budget; the panel gets one of its own (`discussionsPanelGzipBytes` is the pattern).
- A diagram that is not saved yet says "Save the diagram to use the assistant."

## Code

Files: `apps/web/src/lib/features/assistant/load-assistant-panel.ts`, `apps/web/src/lib/features/assistant/editor-assistant.svelte.ts`, `apps/web/src/lib/features/assistant/assistant-consent.ts` (new), `apps/web/src/lib/features/shell/`, the registry of commands, the size budgets, `apps/web/tests/server/assistant-panel.spec.ts`, `apps/web/tests/server/assistant-rights.spec.ts`, `apps/web/tests/server/assistant-off.spec.ts` (new).

1. **The tab**, the menu's item, the command, all from one answer: on, and may edit.
2. **The consent** for account and host, and asked again after `provider_changed`, with the message kept.
3. **While it is written**: shown before the provider has finished (the fake holds its second half), announced at its beginning and end only.
4. **Off, view, comment, a level that changes while an answer runs**, a second tab after the admin turned it off.
5. **The static build** has no text of it: the check that looks for the discussions' panel looks for this one too.

## Steps

1. `git pull` on `feat/assistant-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-01.4 to AI-01.7 have server tests that name them, and AI-01.4 one on the static build.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- With view or comment no request asks for the panel's code.
- Tick this part in README Status and rewrite README Handoff.
