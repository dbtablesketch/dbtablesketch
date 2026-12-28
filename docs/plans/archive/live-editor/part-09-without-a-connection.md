# Part 9: Without a connection, and pictures

## Goal

A server behind an old proxy works as before, and ten people do not send ten thumbnails.

## Read first

1. This plan's README and part 8's Handoff.
2. RT-07.7 and RT-07.8 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- A `PUT` while others are connected is stored whole as a batch for 24 hours, 5.9 MB on 2,000 tables: an autosave every few seconds beside others would fill the database.
- `features/thumbnails/thumbnail-uploader.ts` and `features/sharing/share-image-sender.ts` send after a save with its revision; the server refuses an older share image.
- `crates/dbtablesketch-server/tests/fixtures/` and `teams_migration.rs` show how a database of an older release is tested.
- Wait for the whole run of `a0c131a4` before your first push and read it to its end, Windows too: none of part 8's tests had run when it was handed over.
- The static build has 210 bytes of JavaScript left. Load what this part adds in the server's build only; if the static build still grows, raise the budget once, with the numbers, for this part and part 10 together. `single-sign-on` (#1223) raises the same number for its own code: whoever merges second adds the two up.
- Which one is "the last to change something" has to hold when that person closes the tab within the 10 seconds, loses the network or may no longer edit: nobody would send the pictures then. Decide what happens (the next change, or the next opening, sends them) and test it. A guest or a person with edit may send them, one with comment never.
- The share image of a private diagram is not made today: keep it so, also when the diagram becomes private inside the 10 seconds.
- For the whole documents in the log: measure the bytes in the database's rows for a diagram of 2,000 tables with 20 autosaves of a tab without a connection beside one that is live, before and after the bound, on both databases.
- A database of the last release is `0.1.0-beta.2`: its migrations end before those of this milestone, so the test runs all of them over it, with a diagram that has versions, a share link and a saved view.
- Begin with the check runs of `a0c131a4`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/live/`, `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts`, `apps/web/src/lib/features/thumbnails/`, `apps/web/src/lib/features/sharing/`, `crates/dbtablesketch-server/src/features/live/`, `apps/web/tests/server/live-unavailable.spec.ts` with a proxy that refuses `Upgrade`, `apps/web/tests/server/live-pictures.spec.ts`, `crates/dbtablesketch-server/tests/live_old_diagrams.rs` (new).

1. **Unavailable**: three tries while the API answers, the notice once, then saving as before with its conflicts; live again at the next load.
2. **Whole documents in the log**: keep the newest few of a diagram or bytes up to a limit, and `reload_needed` for who would need an older one. Decide with numbers and record it.
3. **The pictures**: the last to change something sends them, 10 seconds after the last change; who that is follows from the batches, without a message more. Alone it is as today.
4. **A diagram of the last release** opens with the same document, versions and revision.

## Steps

1. `git pull` on `feat/live-editor`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-07.7 and RT-07.8 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The proxy's test fails when the notice comes twice.
- Tick this part in README Status and rewrite README Handoff.
