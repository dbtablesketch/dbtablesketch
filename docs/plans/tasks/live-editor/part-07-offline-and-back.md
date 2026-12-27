# Part 7: Offline and back

## Goal

A lost network, a closed lid or a restarted server costs nobody a change.

## Read first

1. This plan's README and part 6's Handoff.
2. RT-04.5, RT-04.6 and RT-04.8 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. SV-06.10 and SV-06.11 in `docs/plans/acceptance/07-platform.md`, PG-08 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- The core keeps the waiting batches with their ids over `live.stop` and sends them again after `live.start`.
- Recovery drafts are in IndexedDB, written by a worker (`storage/recovery-drafts.ts`), for a diagram and an account.
- `tests/binary.rs` starts the real server and stops it.
- A newer server answers `join` with `reload_needed` and its `app_version`, so an old tab cannot send what waits over the connection any more. Two development builds of one version cannot be told apart.

## Code

Files: `apps/web/src/lib/features/live/` (`waiting-changes-dialog.svelte`, `away-too-long.ts`, `refused-changes-dialog.svelte`, new), `apps/web/src/lib/features/diagrams/diagram-storage-controller.svelte.ts`, `apps/web/src/lib/storage/recovery-drafts.ts`, the previews of the dialogs, `apps/web/tests/server/live-offline.spec.ts`, `apps/web/tests/server/live-restart.spec.ts`, `crates/dbtablesketch-server/tests/live_restart.rs` (new).

1. **Offline**: "Offline. 3 changes are waiting.", closing the tab asks, editing and undo go on.
2. **Back**: what was missed, then what waited; all that is refused in one list with name and reason.
3. **More than 24 hours**: with waiting changes nothing is sent, and SV-06.10's question; without any the diagram loads again and keeps pan and zoom.
4. **The draft** (D6): the document with what waits; offered after a crash or a reload only when something in it never reached the server, which the kept `batch_id`s tell.
5. **SIGKILL and SIGTERM** (RT-04.8) with the real binary: every confirmed batch is there once.
6. **A newer server**: "DBTableSketch was updated." with Reload. RT-04.8 says that the old tab still sends what waits, but such a tab cannot join any more (D27 of `live-code`). Decided by the adviser: what waits is in the draft of step 4 before the page loads again, and the new page sends it by itself for the same account, each batch under its own id; what no longer fits is in the list of step 2. Reword RT-04.8's last sentence so in the first commit, and test it.

## Steps

1. `git pull` on `feat/live-editor`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- RT-04.5, RT-04.6 and RT-04.8 have their Rust and Playwright tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Try each dialog by keyboard and at a width of 360.
- Tick this part in README Status and rewrite README Handoff.
