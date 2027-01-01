# Part 1: In the design preview

## Goal

The owner can walk through the tour before the real editor has it.

## Read first

1. This plan's README.
2. NV-10 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. D33 in `docs/plans/04-decisions.md`, The tour.
4. `docs/plans/11-ui-architecture.md`, Design preview parity.
5. The files the Code section names.

## Known facts

- The preview is `apps/web/src/lib/features/design-preview/preview-editor.svelte`, opened with `?show=...`; its menus and panels are the shared ones of `apps/web/src/lib/features/canvas-ui/`. The start page's look has a preview of its own beside the templates' section: `git grep -n "template-section"`.
- The page is dimmed around the control with four plain rectangles or one large shadow, not with a filter over the canvas, which costs a frame on each pan.
- The bubble goes beside the control where there is room and never over it. At 360 px it stands at the bottom, and the control is scrolled into view above it.
- Bits UI's Popover brings placement; its focus handling returns the focus to a trigger, which a step does not have. Look what `packages/ui` has before writing placement by hand.
- `Escape` closes menus and presenting too: the step listens only while nothing else is open.
- The arrow keys move the caret in a text field and tables on the canvas: they step only while the focus is in the bubble.

## Code

Files: `apps/web/src/lib/features/guided-tour/tour-steps.ts`, `tour-step-bubble.svelte`, `tour-end.svelte`, `tour-card.svelte`, `guided-tour.svelte.ts` (new, with tests), `apps/web/src/lib/i18n/tour-messages.ts` (new), the preview's files, `apps/web/tests/e2e/guided-tour-preview.spec.ts` (new).

1. **`TourStep`**: `{ id, stop, title, text, show?, onlyOnServer? }`, and the list of D8 with one or two sentences each, in the words of `docs/wiki/`.
2. **`GuidedTour`**: the current step, `next`, `back`, `skip`, `finish`, always from the first step.
3. **`TourStepBubble`** by props: the title, the text, "3 of 9", Back, Next and Skip tour; the last step has Finish in place of Next, the first no Back.
4. **`TourEnd`**: New diagram and the start page.
5. **`TourCard`**: "New here? Take the tour", Start the tour, No thanks.
6. **`?show=tour`**, `?show=tour-end` in the preview, and the card on the start page's preview.

## Steps

1. `git pull` on `feat/guided-tour`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Every step stands beside its control in the preview, at 360, 768 and 1440 px in both themes (Playwright).
- `GuidedTour` has unit tests for both ends of the list and for Skip.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Each text is true of the editor as it is on the day it was written: try each one.
- Tick this part in README Status and rewrite README Handoff.
