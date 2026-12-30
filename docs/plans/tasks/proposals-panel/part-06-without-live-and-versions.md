# Part 6: Without a live connection, and the version

## Goal

Apply works where sockets are blocked, and the way back is always one click away.

## Read first

1. This plan's README and part 5's Handoff.
2. PR-04.8 and RT-07.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), VH-07 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
3. The files the Code section names.

## Known facts

- Without a live connection the editor saves whole documents with `If-Match`; `apps/web/src/lib/features/version-history/save-before-tagging.ts` saves first and then does something on the server, and Restore loads the diagram again after it.
- With autosave off there can be changes a person did not want saved: the confirmation says that they are saved first.
- A server test through a proxy that refuses `Upgrade` exists for RT-07.7: use its helper.
- `applied_version_id` is null once the version was deleted.

## Code

Files: `apps/web/src/lib/features/proposals/apply-proposal.ts`, `apps/web/src/lib/features/proposals/apply-without-live-dialog.svelte` (new), `apps/web/src/lib/features/proposals/proposal-head.svelte`, `apps/web/tests/server/apply-proposal-without-live.spec.ts`, `apps/web/tests/server/proposal-version.spec.ts` (new).

1. **The confirmation**, the save, Apply, the diagram read again; a conflict at the save applies nothing.
2. **The digest** is of what was saved: the review looks once more after the save.
3. **The version**: listed in History, and Preview, Compare with current, Restore and Delete version work on it.
4. **The link** from an applied proposal to its preview, and "The version was deleted."

## Steps

1. `git pull` on `feat/proposals-panel`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PR-04.8 and VH-07.3 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A failure between the save and Apply leaves the editor usable, with a sentence that says what was done.
- Tick this part in README Status and rewrite README Handoff.
