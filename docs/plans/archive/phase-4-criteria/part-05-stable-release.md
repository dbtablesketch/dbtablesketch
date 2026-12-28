# Part 5: Stable release

## Goal

What is left before 1.0.0 is written down, with what the release itself has to prove.

## Read first

1. This plan's README and part 4's Handoff.
2. Phase 4b in `docs/plans/03-feature-scope.md`, those features in `docs/plans/02-feature-inventory.md` (`grep -n`), D20 and D23 in `docs/plans/04-decisions.md`.
3. Before 1.0 in `docs/plans/08-releases.md`.
4. PG-10 and PG-11 in `docs/plans/acceptance/02-diagrams-and-storage.md`, WS-03 and WS-05 in `docs/plans/acceptance/08-distribution-website.md`.
5. The files the Code section names.

## Known facts

- The app works offline after its first load (PG-10), and files are linked by the File System Access API where a browser has it; both cores can compare two documents (VH-05), and D26 orders operations.
- macOS has to pass before 1.0.0, the Pages build turns the design preview off then, and #513 is the owner's after it.
- A person's look at a real provider (D32) needs a key that only the owner has: put it on the list before 1.0.0 as the owner's, and say what happens when nobody does it (the assistant stays off by default, the release does not wait), so that 1.0.0 is not blocked by it.
- The owner's answers up to 1.0.0 stand (2026-12-24): no install channels besides Docker and the binaries, macOS has to pass, the adviser publishes 1.0.0 once every check and criterion passes, and Dependabot security updates (#513) are the owner's afterwards.
- PG-19's three-way merge can use what live editing has: the core works out what changed between two documents (VH-05) and runs operations again on a newer one (D26).
- DM-12 on a server stands beside levels: say who may lock and unlock, and what the lock does to open live connections, proposals, the API and the assistant.
- The folds of `presence` and `discussions-panel` change `acceptance/README.md` on `develop` today: leave the merge to part 6.
- Begin with the check runs of `16cf6338`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `docs/plans/acceptance/01-canvas-editor.md`, `docs/plans/acceptance/02-diagrams-and-storage.md`, `docs/plans/acceptance/03-import-export.md`, `docs/plans/acceptance/README.md`, `docs/plans/04-decisions.md`, `08-releases.md`.

1. **Installing the app** (PG-18), with updates and files that open in it.
2. **Merging changes made elsewhere** (PG-19): three documents, what is one's own, what conflicts, and the old choice that stays.
3. **Locking a diagram** (DM-12): in the file, in both modes, and against levels and live editing.
4. **Images and an HTML file that hold the diagram** (EX-13, EX-14): what is in them, how they open again, and that a private diagram is not given away unasked.
5. **The tour** (NV-10) and **the docs in the palette** (NV-08).
6. **The release's own list**: every check, a server that is upgraded from each beta, a restored backup, the docs of every feature.

## Steps

1. `git pull` on `docs/phase-4-criteria`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- NV-10, PG-18, PG-19, DM-12, EX-13, EX-14 and the rest of NV-08 have criteria.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The list before 1.0.0 in `08-releases.md` has nothing that only a person can check without saying so.
- Tick this part in README Status and rewrite README Handoff.
