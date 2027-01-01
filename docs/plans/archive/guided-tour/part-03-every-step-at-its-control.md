# Part 3: Every step at its control

## Goal

Each step points at the control it speaks of, on both builds and at any size.

## Read first

1. This plan's README and part 2's Handoff.
2. NV-10 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. Part 1's components and part 2's Handoff.
4. The files the Code section names.

## Known facts

- A stop inside of a panel exists only while the panel shows it: `show` opens it through `LayoutState`, waits until the control is on the page, and gives back what puts it away again (D7). A closed left panel on a small window is such a case.
- The relationship and the table of the steps are chosen by name in the Online shop. The canvas builds only what is in view: move the view to them first (`viewport-state.svelte.ts` jumps without a glide under reduced motion), and take the place of the line from the canvas, since a line is no element with a box of its own to rely on.
- The control's place changes while the window is resized, the panel is dragged and the canvas is moved: measure it again then, and only then. No timer that runs in each frame.
- Code mode loads CodeMirror when Split is first shown: the step waits for it and says so when it takes long.
- On a server Share comes with the place (D4). Look what the button does there without a diagram on the server: it must not open a dialog that asks the server.
- The person may work with the editor during a step, and may delete the very table a step speaks of: the step then points at the canvas.
- New diagram at the end opens the start page with its dialog (`new-diagram-link.ts` has an address for that).
- **Commit, and do not push**, in place of every other line about pushing: the run on `5a75722e` is still open. Do not wait for it. Look at it once more right before you end, and mend what it shows.
- This part does not wait for `offline-app` to be in develop. That branch changes `diagram-editor.svelte` and `preview-editor.svelte` in a few lines: keep your changes there small.
- Give the stage its way into the editor by one property or context of its own, and nothing that asks whether this is the tour (part 2's review).
- The step about sharing has to be true of what Share does on `/tour` (D16), and of a person's own diagram: word it so.

## Code

Files: `apps/web/src/lib/features/guided-tour/tour-stops.ts`, `tour-over-editor.svelte` (new, with tests), `tour-steps.ts`, the components that get a `data-tour-stop`, `apps/web/src/routes/tour/+page.svelte`, `apps/web/tests/e2e/guided-tour-steps.spec.ts` (new), the server's spec of part 2.

1. **`data-tour-stop`** on ten controls, in the components that the preview and the editor share, so both have them.
2. **`TourOverEditor`** follows `GuidedTour`: `show`, wait, measure, point; the way back of the step before runs first.
3. **The walk**: a test goes through all steps on both builds, checks that the control is on the page, in view and not covered by the bubble, and fails with the step's id.
4. **The end** after Finish and after Skip, by button and by Escape; a second visit begins at the first step.

## Steps

1. `git pull` on `feat/guided-tour`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- NV-10.4 and NV-10.5 have Playwright tests that name them, on both builds.
- At 360 px each control is in view above the bubble.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- After the last step the panels and the view are as they were at the first.
- Tick this part in README Status and rewrite README Handoff.
