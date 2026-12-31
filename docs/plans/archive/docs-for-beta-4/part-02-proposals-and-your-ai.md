# Part 2: Proposals, your own AI, and an agent in the browser

## Goal

People know where a suggested change comes from, look at it on the canvas, and apply it or not.

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/archive/docs-for-beta-3/README.md`, Rules for every part and Decisions (`sed -n`): how the pages are written.
3. What is new since the last beta: `git diff v0.1.0-beta.3 develop -- CHANGELOG.md | grep '^+- '`.
4. The Handoffs of `docs/plans/archive/change-review/README.md` and `webmcp`, and of `proposals-panel` (in `tasks/` or `archive/`).
5. The files the Code section names.

## Known facts

- The review of changes is one and the same for a proposal, an answer from a chat, an agent in the browser and the assistant: it is explained once, and the other pages link it.
- The app's words: `proposal-messages.ts`, `change-review-messages.ts`, `take-to-ai-messages.ts`, `ai-prompts-messages.ts`, `ai-menu-messages.ts`, `agent-tools-switch-messages.ts`.
- `editor/links-and-tools.md` has AI prompts and the `#patch=` format already, `editor/import.md` A list of changes: move or link, and say nothing twice.
- Tools of an agent in the browser need a browser that has WebMCP; say what is true today and nothing of when.
- Part 1's Handoff names the anchors to link and the two places on its pages that wait for `proposals.md`. How a program sends a proposal (`POST /v1/diagrams/{diagram_id}/proposals`) belongs on `api-tokens.md`: add it there, short, with the Rust test that sends the same.
- `proposals-panel` is in `docs/plans/archive/proposals-panel/` on the branch `docs/fold-proposals-panel` and in `tasks/` on `develop`; its Handoff is the same.

## Code

Files: `docs/wiki/ai-and-programs/proposals.md`, `your-own-ai.md` (new), `meta.json`, `docs/wiki/editor/links-and-tools.md`, `import.md`, `versions.md` (the version before a proposal), `keyboard-shortcuts.md` when a shortcut is new.

1. **`your-own-ai.md`**: the AI button, Take to your AI step by step, the answer pasted back, the review (the list, the steps, Hide unchanged, what gets lost, what does not fit), Apply and its one undo; AI prompts; an agent in the browser and the switch in Preferences.
2. **`proposals.md`**: the Proposals tab, who may do what (a link to the table of levels), Apply, Decline with a reason, Reopen, 30 days, the version before it, what others see, a diagram that changed meanwhile, without a live connection.
3. **The pages above** where they say the same or something older.

## Steps

1. `git pull` on `docs/docs-for-beta-4`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every action on `proposals.md` names who may do it, and Handoff names the test that shows it.
- The review is explained in one place.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No sentence promises that an AI's answer is right.
- Tick this part in README Status and rewrite README Handoff.
