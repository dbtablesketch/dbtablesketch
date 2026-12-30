# Part 2: Follow the view

## Goal

Somebody follows a person's pans and zooms in the real editor until they stop it.

## Read first

1. This plan's README and part 1's Handoff.
2. RT-08 and RT-09 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), RT-08.
3. RT-02.5, RT-02.7 and RT-02.8 there.
4. Part 1's Handoff.
5. The files the Code section names.

## Known facts

- `presence` is read in two steps in `crates/dbtablesketch-server/src/features/live/messages.rs`: `PresenceMessage` refuses unknown and missing fields, so the server, `packages/core-protocol/src/live.ts`, `unsaidPosition` in `apps/web/src/lib/features/presence/presence-sender.ts`, the Rust test clients and `docs/plans/09-core-interface.md` change together. An app of another version is told to load again before it can send one.
- `viewOf(userId)` in `apps/web/src/lib/features/presence/people-here.svelte.ts` is not reactive and answers for the tab heard of last. Following needs to be woken when that view changes, and by nothing else.
- `showArea` in `apps/web/src/lib/state/viewport-state.svelte.ts` shows a whole rectangle, between 10% and 200%, and glides 180 ms; `#goTo` jumps when it is far in a large diagram. With a view every 100 ms each glide starts from where the last one is.
- `update` there saves the view after 300 ms, also when the canvas leaves (`attach(null)`): both have to stay out while following (RT-08.7), and the person's own last view stays the saved one.
- The canvas reports every move through `update`, so one's own pan has to be told from the follower's at its source: the wheel, a drag, pinch, the zoom keys and buttons, the minimap, fit to view, locate. Look through who calls the viewport.
- Escape has other uses first (a dialog, a menu, a field, the selection): follow the order in `diagram-editor.svelte`.
- `diagram-editor.svelte` is large: what can be in a class of its own goes there.
- Work locally: nothing is pushed (README, Local only for now). One `cargo` command at a time, `cargo clean` at the end: another session works beside this one on a laptop of 8 GB.
- `profile-photo` part 3 adds `avatar_id` to the same live messages at this moment, in its own worktree (`crates/dbtablesketch-server/src/features/live/`, `packages/core-protocol/src/live.ts`, `docs/plans/09-core-interface.md`): keep the changes in these files small and beside what is there, the adviser brings both together.
- No test of part 1 has run.

## Code

Files: `apps/web/src/lib/features/presence/followed-person.svelte.ts` with its test (new), `diagram-presence.svelte.ts`, `people-here.svelte.ts`, `presence-sender.ts`, `apps/web/src/lib/state/viewport-state.svelte.ts` with its test, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `packages/core-protocol/src/live.ts`, `crates/dbtablesketch-server/src/features/live/messages.rs`, `crates/dbtablesketch-server/tests/live_presence.rs`, `apps/web/tests/server/follow-person.spec.ts` (new), `docs/plans/09-core-interface.md`.

1. **`is_presenting` and `following`** on the wire (D2), both told from the start; `following` empty text refused, at most as long as an id.
2. **`FollowedPerson`**: `follow(person)`, `stop()`, `followed`, `whereTheyAre`; it moves the view with each new one, and ends when the person is gone, with a message.
3. **`ViewportState`** tells one's own moves from those of following, and keeps the latter out of storage.
4. **The command palette** has "Follow <name>" for each person who is there.
5. **A lost connection** ends following as somebody's leaving does.

## Steps

1. `git pull` on `feat/follow-and-draw-together`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-08.1, RT-08.2 and RT-08.3 have Playwright tests with three people, a wide and a tall window and reduced motion.
- The unit test of `ViewportState` reads the storage after following (RT-08.7).
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The number of presence messages in `live_presence.rs` is what it was.
- Tick this part in README Status and rewrite README Handoff.
