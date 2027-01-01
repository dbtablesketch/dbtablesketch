# Part 1: In the design preview

## Goal

The owner can follow a made-up person and see others draw before the server knows any of it.

## Read first

1. This plan's README.
2. RT-08 and RT-09 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), all of both.
3. D39 in `docs/plans/04-decisions.md`.
4. CV-20 in `docs/plans/acceptance/01-canvas-editor.md`.
5. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/presence/people-avatars.svelte` calls `onShowPerson` at a click and in both menus. Its trigger uses `aria-disabled`, so it is still reached by Tab.
- The preview's people: `apps/web/src/lib/features/design-preview/preview-people-here.ts`, shown by `?show=people` and `?show=many-people` in `preview-editor.svelte`; `&still` stops their pointers.
- `apps/web/src/lib/features/canvas-ui/presentation/presentation-layer.svelte` draws strokes, the draft and one laser from props. The laser of another person needs a name beside it, as `apps/web/src/lib/features/presence/other-pointers.svelte` has it.
- `apps/web/src/lib/features/canvas-ui/presentation/presentation-bar.svelte` wraps on a narrow screen. Its buttons have tooltips through `bar-tooltip.svelte`.
- Colors of people are in `person-colors.ts`, with the contrast RT-02.9 asks for. A drawing keeps the color that was chosen for it; the name says whose it is.
- The branch has two changes that are not merged yet: avatars are drawn by `apps/web/src/lib/components/person-avatar.svelte`, with a photo, and the presentation bar has the Move tool (CV-20.12), which moves one's own drawings alone.

## Code

Files: `apps/web/src/lib/features/presence/following-frame.svelte`, `apps/web/src/lib/features/canvas-ui/presentation/others-drawings.svelte`, `apps/web/src/lib/features/canvas-ui/presentation/drawing-sharers.svelte` (new), `apps/web/src/lib/features/presence/people-avatars.svelte`, `apps/web/src/lib/features/canvas-ui/presentation/presentation-bar.svelte`, `apps/web/src/lib/features/canvas-ui/presentation/presentation-layer.svelte`, `apps/web/src/lib/features/presence/presence-messages.ts`, `apps/web/src/lib/features/design-preview/`, `apps/web/tests/e2e/follow-and-draw-preview.spec.ts` (new).

1. **`PeopleAvatars`** gets optional `followedUserId`, `onFollow`, `onStopFollowing` and `whyNotFollowed`; without them it behaves as today.
2. **`FollowingFrame`**: `{ name, colorNumber, whereTheyAre, onStop }`, over the canvas, letting the pointer through but for Stop.
3. **The followers' number** beside the avatars, names in its tooltip.
4. **The bar**: `sharing?: { isOn, onToggle, sharerNames, tooManyDrawings }`; without it there is no toggle.
5. **`OthersDrawings`** draws each person's strokes with the layer's own pieces, under one's own, and their laser with the name.
6. **`?show=following`** and **`?show=drawing-together`** in the preview, `&still` as for people.

## Steps

1. `git pull` on `feat/follow-and-draw-together`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Both addresses show it in both themes, and the spec takes pictures of each and runs axe.
- The editor and the preview without `?show=` look as before: the parity tests pass.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Handoff lists the choices for the owner's look.
- Tick this part in README Status and rewrite README Handoff.
