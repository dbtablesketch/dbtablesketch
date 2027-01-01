# Part 1: In the design preview

## Goal

The owner can see how a locked diagram looks before the core has a lock.

## Read first

1. This plan's README.
2. DM-12 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. D33 in `docs/plans/04-decisions.md`, The lock.
4. The files the Code section names.

## Known facts

- The preview can be read-only already: `diagram.isReadOnly` in `apps/web/src/lib/features/design-preview/preview-diagram.svelte.ts`, set from the access in `preview-editor.svelte`. Lock and Read-only become two more reasons for it, so keep the reasons apart and derive the one value.
- The menus are built from commands by id: `apps/web/src/lib/commands/command-registry.ts`, `apps/web/src/lib/features/shell/menu-bar.svelte`, the words in `apps/web/src/lib/i18n/`. The same menu bar serves the preview and the editor.
- The save status is in `apps/web/src/lib/features/shell/editor-top-bar.svelte`. It has a hint already (`saveStatusHint`), and a badge for a person with view or comment, which stands at the same place: the two must not crowd each other out at 360 px.
- `access-read-only-preview.spec.ts` shows how a read-only preview is tested.

## Code

Files: `apps/web/src/lib/features/shell/document-lock-button.svelte` (new, for both canvases), `editor-top-bar.svelte`, `menu-bar.svelte`, `apps/web/src/lib/commands/command-registry.ts`, `apps/web/src/lib/features/design-preview/preview-diagram.svelte.ts`, `preview-editor.svelte`, `apps/web/src/lib/i18n/editor-messages.ts`, `apps/web/tests/e2e/diagram-lock-preview.spec.ts` (new).

1. **File > Lock diagram**, which reads Unlock diagram once it is locked, beside Diagram settings. **View > Read-only**, a checkbox item.
2. **The lock beside the save status**: an icon with "Locked", a button named "Unlock diagram" for a person who may edit, and the same without a button for the others. **Read-only** has an icon of its own (an eye, not a second lock), a button that ends it.
3. **What the person reads** when they try to change a locked diagram: the same way the preview says today that somebody can only view, with "This diagram is locked.".
4. **`?show=locked`** and **`?show=read-only`** open the two states, and with `&level=view` the lock without a button.

## Steps

1. `git pull` on `feat/diagram-lock`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The preview shows both states, and unlocking and ending Read-only make it editable again (Playwright).
- At 360 px, in both themes, nothing in the top bar is cut off or overlaps.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The editor itself does not show the two items yet: a command that does nothing is never in a menu.
- Tick this part in README Status and rewrite README Handoff.
