# Part 6: Read-only for one tab, and ready

## Goal

A person can look around in a diagram without changing it by mistake, while everybody else goes on.

## Read first

1. This plan's README and part 5's Handoff.
2. DM-12 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- It is one more reason in `isInUseHere`, and must not stop what comes from outside: other people's batches, a lock, a restored version, another tab's save. Saving what was not saved when it was turned on goes on too.
- A locked diagram that is also read-only here shows both icons, and each ends its own.
- A reload ends it, so nothing of it may be in the recovery draft or the stored view.
- Presenting has a read-only state of its own (`presentation-read-only.spec.ts`): leaving it does not end this one.
- The landing page's comparison gets a row for the lock (`website/lib/landing/feature-comparison.ts`, `inBoth`, wrapped in `mergedAfter` with 0.1.0-beta.4, or the newest release by then), and the changelog a line for each of the two; `docs/wiki/` stays as it is.
- CI on part 5's commit is the first run with the Rust tests of parts 4 and 5 and with the Playwright tests of parts 1, 3 and 5. Hold your first push until every Rust job, `server tests (PostgreSQL 15)` and every e2e and `server e2e` shard on it have ended, and mend what they show in a commit of its own. Write this part meanwhile.
- `js` stays red on the app's total JavaScript until #1482 is merged, which raises the budget from 1,160,000 to 1,170,000 bytes. Do not raise that budget for what is below it. Once #1482 is in develop, merge develop in; if this branch is then above 1,170,000, make it smaller first and write the numbers in Handoff.
- `gh pr ready` only after #1482 is in develop and in this branch and every check on the head has passed. `own-ai-key` (#1512, migration 0030) merges before this task too; merge develop in again only when the pull request conflicts.
- Mend no speed test and no older bug here: #1530 is the one of two relationships on the same columns.
- A green code commit is enough for `gh pr ready`. Leave the last Status and Handoff uncommitted in the worktree after that, and say so in your end line: the adviser takes them into the fold, since a push of the plan alone starts all of CI again.
- The weekly usage of the owner's account is near its limit until 08:00 on 2027-01-01. If the adviser tells you to stop, commit what you have, write Handoff and end.
- Begin with the check runs of `b5f8ea28`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/src/lib/commands/editor-commands.ts`, `apps/web/tests/e2e/read-only-tab.spec.ts`, `apps/web/tests/server/read-only-tab.spec.ts`, `apps/web/tests/e2e/diagram-lock-keyboard.spec.ts` (new), `CHANGELOG.md`, `website/lib/landing/feature-comparison.ts`.

1. **View > Read-only** and its icon on the real diagram.
2. **Both builds**: the document's bytes and the requests show that nothing was written; on the server a second person's change arrives in the tab that is read-only; a reload ends it.
3. **The keyboard and a screen reader**: both items, both icons, where the focus goes when unlocking takes the button away, and what is read out; axe in both themes.
4. **In Handoff**, criterion by criterion, which test proves it.

## Steps

1. `git pull` on `feat/diagram-lock`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- DM-12.9 has Playwright tests that name it on both builds.
- axe finds nothing in the two states, in both themes.
- `firstLoadGzipBytes` holds without a change of its budget.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The design preview and the editor look the same in the two states.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
