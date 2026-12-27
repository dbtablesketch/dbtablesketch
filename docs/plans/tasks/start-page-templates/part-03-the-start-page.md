# Part 3: The start page

## Goal

Somebody who opens the app sees what it offers, and one click opens a real diagram.

## Read first

1. This plan's README and part 2's Handoff.
2. TP-01 in `docs/plans/acceptance/07-platform.md` (`grep -n`; part 1 writes it).
3. IM-12.5 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/diagrams/start-page-frame.svelte` is the page around the list, for the browser's list and the dashboard. It shows the note and the previews when `sampleDiagrams` is not empty.
- `apps/web/src/lib/features/diagrams/sample-diagrams.ts` also has the loaders of the preview, which `/d/online-shop` and `app-prefetch.ts` need: only its cards go.
- `tests/e2e/diagram-list.spec.ts` and `app-shell.spec.ts` expect the old section and the note.
- `features/tools/tools-page.svelte` has the cards of the tools and `tool-pages.ts` their list, so the section shows the same ones.
- `last-diagram.ts` keeps the id of the diagram open last; the editor writes it when a diagram opens.
- The note of Online shop says "Each has a fix of one click": a test opens the template, takes the three fixes in Issues and finds the list empty; if one has no fix, change the note.
- Notes in full view: a test compares each note's text height with its box in the editor, for all five templates, so no text is cut.
- Take screenshots of the start page in CI (phone and desktop, light and dark, with and without saved diagrams) as test attachments, and look at them before the part ends or leave the look to part 4 in Handoff.
- The section Templates comes before Tools; with no saved diagram both are seen without much scrolling on a laptop's screen (1440 by 900).
- Begin with the check runs of the branch's newest commit (the handover after `8761369d`; its push cancels the run of the one before).

## Code

Files: `apps/web/src/lib/features/diagrams/` (`start-page-frame.svelte`, `browser-diagram-list.svelte`, `sample-diagrams.ts`, `sample-diagram-card.svelte`, `last-diagram.ts`), `apps/web/src/lib/features/tools/` (the card, taken out of `tools-page.svelte`), `apps/web/src/lib/features/templates/` (`template-card.svelte`, `template-section.svelte`), `apps/web/src/lib/app-prefetch.ts`, `apps/web/src/lib/i18n/en.ts`, a new `apps/web/tests/e2e/start-page-templates.spec.ts`.

1. **Order**: the heading with its buttons, the saved diagrams, Templates, Tools. With no saved diagram the page still starts with the buttons. The button Tools in the heading stays.
2. **Template card**: a button, not a link, since it makes something; while it works it says so and a second click does nothing. A failure (storage full) shows as for New diagram.
3. **After choosing**: saved in the browser (D3), then the editor opens it with the whole diagram in view.
4. **D5**: the editor remembers a diagram from a template as the last one only with its first change.
5. **The design previews** and the note above the heading go from the page in every build; their pages open as before.
6. **Phone and keyboard**: one column on a phone, cards reached in order with Tab, names that a screen reader reads; axe in both themes.

## Steps

1. `git pull` on `feat/start-page-templates`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TP-01.1, TP-01.2, TP-01.3, TP-01.6 and IM-12.5 have Playwright tests on the static build.
- The first load of `/` is in Handoff, before and after.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No preview page changed (`git diff --stat` shows none), and the parity tests pass.
- Tick this part in README Status and rewrite README Handoff.
