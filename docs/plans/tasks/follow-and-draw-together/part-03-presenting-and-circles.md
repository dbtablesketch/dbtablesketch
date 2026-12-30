# Part 3: Presenting, and who follows whom

## Goal

A leader can present to followers, knows of them, and nobody follows in a circle.

## Read first

1. This plan's README and part 2's Handoff.
2. RT-08 and RT-09 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), RT-08.
3. Part 2's Handoff.
4. The files the Code section names.

## Known facts

- `isPresenting` and `stopPresenting` are in `apps/web/src/lib/state/layout-state.svelte.ts`. Presenting begins with a fit to view and a cleared selection (CV-20.1): a follower's canvas goes to the leader's view instead.
- A follower who was presenting before keeps presenting when the leader stops: only what following began is ended by it. Drawings of their own go with `stopPresenting`, so say in Handoff how that was dealt with.
- While presenting the top bar is not there: the frame with Stop is, and must not lie over the presentation bar.
- Somebody with two tabs is one person: they count once, and their tabs may differ in what they follow. Take the tab heard of last, as for the view.
- A circle can be longer than two, and can come from two clicks at once (D3).
- D7: the presentation bar shows how many follow whoever presents, in the design preview and in the editor.
- Work locally: nothing is pushed (README, Local only for now).
- A circle that is there already must not only be refused at a click: until this part two people who follow each other zoom each other out.
- `RT-08.4` asks where a person is: `whereTheyAre` is a guess so far. If the message has to say it, add the field on both sides as part 2 did for `is_presenting`, in this part and not later.
- No test of parts 1 and 2 has run, and the changed Rust tests were not compiled: `cargo check --tests -p dbtablesketch-server` once, near the end of the part, with `cargo clean` after it.

## Code

Files: `apps/web/src/lib/features/presence/who-follows-whom.ts` with its test (new), `followed-person.svelte.ts`, `people-avatars.svelte`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/tests/server/follow-presenting.spec.ts`, `follow-circles.spec.ts` (new), `apps/web/tests/performance/follow-speed.spec.ts` (new).

1. **`whoFollowsWhom(people)`**: the followers of a person, whether following somebody would make a circle, and who has to stop in one that is there.
2. **Presenting along**, and back when the leader stops; Escape leaves both.
3. **Where they are**: "in the code", "in the docs" in the frame while `view` is null.
4. **The tests of RT-08.6**: a guest and a viewer follow and are followed; the static build, `/draw` and the shared view have no trace of it.
5. **The speed**: following a person who pans the 500-table diagram, made like `presence-speed.spec.ts`.

## Steps

1. `git pull` on `feat/follow-and-draw-together`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-08.4 to RT-08.7 have tests that name them.
- The unit test has a circle of three and one made by two clicks at once.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No limit of a speed test was changed.
- Tick this part in README Status and rewrite README Handoff.
