# Part 1: The tool, a pin and a bubble in the design preview

## Goal

The owner can try it before anything is stored.

## Read first

1. This plan's README.
2. DS-11 to DS-13 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D36 in `docs/plans/04-decisions.md`.
4. The canvas toolbar and `?show=` in `docs/plans/11-ui-architecture.md`.
5. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/discussions/fake-discussions.ts` and `createPreviewDiscussionsAccess` give the preview its discussions; `apps/web/src/lib/features/discussions/discussion-badges-layer.svelte` is the one layer over the canvas with things of its own size.
- Initials and colors of people: `apps/web/src/lib/features/presence/initials.ts`, `person-colors.ts`. The pointers of other people (`other-pointers.svelte`) must not look like a pin.
- The button Show threads is in the preview too, beside Show comments on the canvas: the owner should see both.
- The Select and Hand tools (V, H) are the pattern of a tool that is chosen; C is free (looked at on 2026-12-29).
- The panel's thread view is made for the panel's width: the bubble needs one of about 320 pixels, and a height that scrolls.

## Code

Files: `apps/web/src/lib/features/canvas-threads/` (new: `thread-pin.svelte`, `thread-pins-layer.svelte`, `thread-bubble.svelte`, `pin-places.ts` and its test), `apps/web/src/lib/i18n/canvas-thread-messages.ts` (new), the canvas toolbar in `apps/web/src/lib/features/canvas-ui/`, the preview, `apps/web/tests/e2e/canvas-threads-preview.spec.ts`, `apps/web/tests/e2e/design-parity-canvas-threads.spec.ts` (new).

1. **`pin-places.ts`**: from box, stored place and zoom to a place on the canvas, at the nearest edge when the object is smaller.
2. **The pin**: initials, color, the dot for unread, selected, gathered, connected while one drags it, and faded with a check mark once resolved, in both themes. The preview has some of each, and the Threads tab beside Discussions.
3. **The bubble**: right of the pin, else left, above or below, whole inside the canvas; a new canvas thread has the field alone.
4. **The tool**: in the toolbar with its shortcut in the tooltip, its cursor, a click that puts a pin.
5. **Pictures** at 100%, 50% and 25%.

## Steps

1. `git pull` on `feat/canvas-threads`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `canvas-threads-preview.spec.ts` names DS-11.1, DS-12.1 and DS-12.3 on the preview; `pin-places.test.ts` passes for each kind of object.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Each state of a pin has more than its color to tell it, the faded one of a resolved canvas thread too.
- Tick this part in README Status and rewrite README Handoff.
