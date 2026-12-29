# Part 2: Live editing and discussions

## Goal

People who open one diagram together know what they see and what becomes of their changes.

## Read first

1. This plan's README and part 1's Handoff.
2. `docs/plans/archive/user-docs/README.md`, Rules for every part and Decisions (`sed -n`): how the pages are written.
3. `CHANGELOG.md`, `[Unreleased]` against the last beta: `git diff v0.1.0-beta.2 -- CHANGELOG.md`.
4. The Handoff of `docs/plans/archive/live-editor/README.md`, `presence` and `discussions-live-and-mails`.
5. The files the Code section names.

## Known facts

- On a server changes are saved as they are made, so `editor/saving.md` (Saving on a server) and Autosave are wrong there; without a live connection the old way holds.
- The shortcuts of the discussions are in the app's list already; `keyboard-shortcuts-page.test.ts` compares the page with it.
- Undo takes back one's own steps only; a version restored while others edit tags the diagram first.
- For part 2, from the adviser: `discussions-live-and-mails` is merged and its plan is in `docs/plans/archive/discussions-live-and-mails/` once #1294 is merged, until then in `docs/plans/tasks/`. This branch has all of its code.
- The mail about new messages and mentions: `email.md` of part 3 explains which mails there are; `discussions.md` says when one comes and links there. Write the link in part 3, since `links.ts` refuses a page that does not exist.
- `Read its discussions` for a person with Can view, and Mark as read: both are theirs. Whoever only views cannot be mentioned any less: look at who is offered (`GET .../discussions/people`).
- Begin with the check runs of `b2f04924`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `docs/wiki/working-together/live-editing.md`, `discussions.md` (new), `docs/wiki/editor/saving.md`, `versions.md`, `code-mode.md`, `selecting-and-editing.md`, `docs/wiki/editor/keyboard-shortcuts.md`.

1. **`live-editing.md`**: who else is here, pointers and selections and how to turn them off, two changes to one thing, somebody deletes what you have open, undo, code written by several people, no network, no live connection.
2. **`discussions.md`**: starting one, on what, badges, unread, resolving, attaching elsewhere, deleted objects, mentions, mails, links to a discussion, who may do what (a link to the table).
3. **`saving.md`, `versions.md`, `code-mode.md`** where a server differs now.

## Steps

1. `git pull` on `docs/docs-for-beta-3`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- No page describes the save button of a server's diagram as it was before live editing.
- The shortcuts test passes in CI.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- What needs a server says so.
- Tick this part in README Status and rewrite README Handoff.
