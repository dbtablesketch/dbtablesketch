# Part 4: On the server

## Goal

Whatever is sent, a locked diagram stays as it is until somebody who may edit unlocks it.

## Read first

1. This plan's README and part 3's Handoff.
2. DM-12 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. Part 2's Handoff.
4. Row A3 of D24 in `docs/plans/04-decisions.md`.
5. The files the Code section names.

## Known facts

- A diagram is changed on three ways: a live batch (`accept`, `try_batch` in `crates/dbtablesketch-server/src/features/live/live_diagram.rs`), a `PUT` (`save` in `crates/dbtablesketch-server/src/features/diagrams/service.rs`, with and without people who have it open) and an applied proposal (`try_proposal`). Restoring a version and renaming on the dashboard are a batch or a `PUT`.
- With people on the diagram a `PUT` becomes the one operation `document.replace` (`SentBatch::of_saved_document`), which leaves the document unlocked (D4 of this plan). So a `PUT` that locks is `document.replace` and then `diagram.lock`, and one that differs in nothing but the lock and `meta` is `diagram.lock` alone. `is_replace_alone` in the core treats a batch of only `document.replace` in another way, with regard to the code: look what the second operation changes there.
- Without anybody the `PUT` writes the text over the stored one, guarded by `base_revision`. The stored document at that revision can be read before, since a newer one ends the save anyway. `is_locked` says whether that is needed at all.
- The list's fields are `DiagramListFields` in `crates/dbtablesketch-server/src/features/diagrams/repository.rs`, in both databases' adapters. The next free migration number is the one after the newest on `develop`; every row starts as not locked, which is true for each document before version 9.
- The order of the refusals: who may not see the diagram gets 404, who may not edit 403 `forbidden`, and only then 409 `diagram_locked`. A person with view never learns from a refusal more than the document told them.
- A batch that is sent again under its id was stored already and is confirmed, also when the diagram was locked after it.
- The core's error `locked` becomes `diagram_locked` at the server's doors, in one place. `crates/dbtablesketch-server/src/features/proposals/applying.rs` and `applying_refused` turn a refusal of an apply into an answer: nothing is stored then, neither a version nor the proposal's new state.
- The API and MCP read as before; `openapi/v1.json` and the types of the settings say `locked` where the settings are described. A request that makes a diagram from a whole document may bring a locked one: it is stored as it is.
- The core compiles: `wasm` on `14e48fbb` passed, with `core.wasm` at 490,673 of 491,000 bytes, so nothing more fits into it without making something smaller. Its modules are in `apps/web/src/lib/core/wasm-modules/` now, and the tests that load the core run here.
- Mend this first: `core-session.svelte.test.ts`, "DM-12.1 DM-12.3 the session knows the lock ...", fails with the real core: after `apply("Diagram locked", ...)` the announcer's message is empty. The lock is no step of the history, which is likely why nothing is said. A person who uses a screen reader has to hear it.
- The Rust jobs on `14e48fbb` (CI run 53049739530) are still queued. Hold the first push until `rust (ubuntu-latest)`, `rust tests (SQLite)` and `server tests (PostgreSQL 15)` there have ended, and mend what they show in a commit of its own. That push takes part 3 along.
- **The weekly limit**: the owner wants the work paused at 96% of it, and it was 90% at 05:13. Commit locally after each step that stands by itself, so that a pause loses nothing.

## Code

Files: `crates/dbtablesketch-server/src/features/diagrams/service.rs`, `repository.rs`, `dto.rs`, both adapters in `crates/dbtablesketch-server/src/infrastructure/`, a migration for each database, `crates/dbtablesketch-server/src/features/live/live_diagram.rs`, `sent_batch.rs`, `crates/dbtablesketch-server/src/features/proposals/`, `crates/dbtablesketch-server/src/error.rs`, `crates/dbtablesketch-server/tests/diagram_lock.rs` (new).

1. **`AppError::DiagramLocked`**, 409 `diagram_locked`, "This diagram is locked.", and the refusal of a batch with the same code.
2. **The `PUT`** by the facts above, live and not, with one function that compares two documents apart from `settings.locked` and `meta`.
3. **`is_locked`** in the diagram list's answer and the dashboard's.
4. **Tests at every level** (none, view, comment, edit, admin, owner; in a team and as a guest) for lock and unlock, by a batch and by a `PUT`; both orders of a lock and a change at the same moment; a batch that was stored before the lock and is sent again; an apply on a locked diagram; discussions, stars, folders, visibility, access and deleting on a locked one.

## Steps

1. `git pull` on `feat/diagram-lock`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DM-12.5, DM-12.6, DM-12.7 and DM-12.8 have Rust tests that name them, on both databases.
- After each refusal the stored document, its revision and its versions are what they were.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A person without edit gets 403 for a locked and for an unlocked diagram alike.
- Tick this part in README Status and rewrite README Handoff.
