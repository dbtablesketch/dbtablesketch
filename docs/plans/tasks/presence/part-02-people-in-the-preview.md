# Part 2: People in the preview

## Goal

The owner can look at three people at work at `/d/online-shop?show=people`.

## Read first

1. This plan's README and part 1's Handoff.
2. Design preview parity and Design tokens in `docs/plans/11-ui-architecture.md`.
3. RT-02 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/shell/editor-top-bar.svelte` is shared by both pages and takes snippets (`afterName`, `afterViewSwitch`); the avatars go before the view switch, by a snippet of their own.
- `apps/web/src/lib/features/canvas-ui/selection-overlays.svelte` is drawn in diagram units inside the zoomed layer of both canvases, with lines one screen pixel wide (`1 / zoom`): the pattern for outlines and pointers.
- `packages/ui/src/theme.css` has the tokens of both themes (`--table-*`, `--change-*`). The name stands on the color, so a pair is needed: the color and the text on it, at least 4.5 to 1 in both themes.
- The own selection is drawn in `--blueprint`: no person gets a color near it.
- `preview-editor.svelte` reads `?show=`; `preview-people-access.ts` has the sample people.
- None of part 1's Rust tests had a result at the handover; `live_presence.rs` runs on SQLite and PostgreSQL there for the first time.
- `joined.people` has oneself as the last one (D8): the preview's sample list is shaped like that too, so that colors are given the same way.
- The static build had 753 bytes of JavaScript left of 1,030,000 at the merge of `live-editor`: this part's look is in the preview, which is in that build. Load it as the other `?show=` states are (`__HAS_DESIGN_PREVIEW__`), and raise the budget only once for the whole plan, with the measured number. `discussions-panel` (#1237) may raise it too: whoever merges second adds the two up.
- `discussions-panel` changes `preview-editor.svelte`, `diagram-editor.svelte` and `right-panel.svelte` at the same time: keep the changes in the first two small and in one place each.
- The eight colors have to differ from `--blueprint` and from the change colors of compare mode, and be told apart by people who see red and green alike: the name beside the color carries the meaning, so say in Handoff which pairs are close.
- Begin with the check runs of `45db93ad`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `packages/ui/src/theme.css`, `apps/web/src/lib/features/presence/` (`person-colors.ts`, `initials.ts`, `present-people-list.ts`, `people-avatars.svelte`, `other-pointers.svelte`, `other-selections.svelte`, `presence-messages.ts`), `apps/web/src/lib/features/presence/load-presence.ts`, `apps/web/src/lib/features/shell/editor-top-bar.svelte`, `apps/web/src/lib/features/design-preview/preview-people-here.ts` (new), `preview-editor.svelte` and `canvas/preview-canvas.svelte`, `apps/web/tests/e2e/presence-preview.spec.ts` (new).

1. **Eight colors** `--person-1` to `--person-8` with `--person-1-text` and so on, and a unit test that reads the CSS and works out the contrast in both themes. The ninth person has the first color again.
2. **`initials(name)`**: two letters by grapheme, one for one word, a sign for a person without a name ("Somebody").
3. **`people-avatars.svelte`**: one for each person, however many tabs; up to 5, then "+n" with a menu that lists the rest; tooltip with the name, "Can view" or "Can comment", and Guest. Each is a button read as "Sara, editing" or "Omar, viewing", with a visible focus.
4. **`other-pointers.svelte`**: an arrow and the name at a place of the diagram, of the same size at every zoom, `aria-hidden`; it glides for 80 ms and jumps with reduced motion.
5. **`other-selections.svelte`**: an outline with the name for a table, a column's row, a group, a note and a line. Two people on one object: two outlines, one inside the other, and both names. It takes no click.
6. **The preview** moves two of three people slowly, and stands still for a test (`&still`).
7. **Light and dark**, axe, and a top bar of 1,024 px and of a phone, where the avatars become one "n here" button.

## Steps

1. `git pull` on `feat/presence`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-02.9's contrast has a unit test; a Playwright test of the preview covers avatars, names, keyboard and axe in both themes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The preview without `?show=people` looks as before.
- Tick this part in README Status and rewrite README Handoff.
