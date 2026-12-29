# Part 7: Take to your AI

## Goal

Two keys and a sentence, and the clipboard has what a chat needs.

## Read first

1. This plan's README and part 6's Handoff.
2. AI-10 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D32 in `docs/plans/04-decisions.md`, Take to your AI (`grep -n`).
4. The files the Code section names.

## Known facts

- On a Mac Option+K types a character: read `event.code`, as Alt+M does in the preview's and the editor's key handlers. In a text field it does nothing.
- The entries: the Edit menu (`apps/web/src/lib/features/shell/menu-bar.svelte`), `command-palette-entries.ts` and the shortcuts sheet (`apps/web/src/lib/i18n/editor-messages.ts`), all from what both canvases share.
- The scope is the selection's tables, groups and notes, as the export dialog has it (`apps/web/src/lib/features/canvas-ui/export-dialog/`).
- `export.wasm` is fetched at idle: opened before that, the dialog waits for it with a word about it. Copying needs the click: Safari refuses a clipboard write after a long wait unless the promise is handed to `ClipboardItem`.
- The preview has no core: it needs a text of its own that is made from the sample, or a fixed one.
- Beta 3 and `release-upgrades` are in develop now. Merge develop only on a conflict; part 9 does it at the end.
- Begin with the check runs of `e4f66b33`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/take-to-ai/` (new: `take-to-ai-dialog.svelte`, `take-to-ai-state.svelte.ts`, `load-take-to-ai.ts`), `apps/web/src/lib/i18n/take-to-ai-messages.ts` (new), the menu, palette and shortcuts, the preview, `apps/web/tests/e2e/take-to-ai.spec.ts`, `apps/web/tests/e2e/take-to-ai-preview.spec.ts`, `apps/web/tests/e2e/design-parity-take-to-ai.spec.ts` (new).

1. **The dialog**: the scope with a choice of selection or whole diagram, the question, the number of tables, "about N tokens" (characters divided by 4), the text as it will be copied, Copy.
2. **Copy** puts exactly the shown text on the clipboard.
3. **The three ways in** in both builds and `/draw`, and nothing of its code in a file the editor loads before.
4. **No request** leaves the page while it is open, but the saving of the diagram (Playwright counts them).
5. **Keyboard and axe** in both themes, and 320 pixels wide.

## Steps

1. `git pull` on `feat/change-review`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AI-10.1, AI-10.3 and AI-10.7 have Playwright tests that name them, for the half without the answer.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The dialog and the copied text name no AI product.
- Tick this part in README Status and rewrite README Handoff.
