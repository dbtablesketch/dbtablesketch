# Part 5: Keyboard, the whole way, and ready

## Goal

The feature holds from the first visit to the deleted account.

## Read first

1. This plan's README and part 4's Handoff.
2. AI-13 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `assistant-whole.spec.ts` and `assistant-keyboard.spec.ts` have the steps to build on.
- Suspending and deleting an account are on the Users page and in the account's own settings: both ways end the use of the key.
- A backup restored with another instance key cannot decrypt any key: each person sees that the key has to be entered again, as the admin does for the instance's (AI-01.2).
- The landing page's comparison gets a row (`website/lib/landing/feature-comparison.ts`, `onServer`, wrapped in `mergedAfter` with 0.1.0-beta.4, or the newest release by then), and the changelog a line for people and one for admins; `docs/wiki/` stays as it is.
- The run on part 4's commit is the first that runs any Playwright test of this task, also those of part 1. Hold your first push until every `server e2e` shard, `js` and the Rust jobs on it have ended, and mend what they show in a commit of its own. Write this part meanwhile.
- The app's total JavaScript: #1482 raises its budget from 1,160,000 to 1,170,000 bytes and merges before this task. If `js` is over 1,160,000 and below that, do not raise it yourself: write the number in Handoff, and merge develop once #1482 is in it.
- `diagram-lock` takes the migration 0031 and this task has 0030, so this one merges first.
- This task merges on green, since 0.1.0-beta.4 is published: the rule about waiting for 0.5.0 is fulfilled.
- A green code commit is enough for `gh pr ready`. Leave the last Status and Handoff uncommitted in the worktree after that, and say so in your end line: the adviser takes them into the fold, since a push of the plan alone starts all of CI again.
- The weekly usage of the owner's account is near its limit until 08:00 on 2027-01-01. If the adviser tells you to stop, commit what you have, write Handoff and end.
- Begin with the check runs of `d1f9cc41`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/tests/server/own-ai-key-whole.spec.ts`, `own-ai-key-keyboard.spec.ts` (new), a Rust test for the restored backup, `CHANGELOG.md`, `website/lib/landing/feature-comparison.ts`, `scripts/assistant/try-real-provider.ts` if its words name the instance's key alone.

1. **The whole way** in one test: no provider of the admin, the menu entry, a key, the test request, a question with an applied suggestion, the admin sets a provider up, the switch, the key deleted.
2. **The keyboard and a screen reader** in both sections: the order, where the focus goes after Delete and Remove, what is read out when a test request ends; axe in both themes.
3. **In Handoff**, criterion by criterion, which test proves it, and for the owner: whether own keys should be off on a new instance (D37).

## Steps

1. `git pull` on `feat/own-ai-key`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every criterion of AI-13 has a test that names it.
- axe finds nothing on both sections, in both themes.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No key of a test looks like a real one, so no scanner of secrets is woken.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
