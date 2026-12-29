# Part 7: Settings, and ready

## Goal

People decide which mails they get, and the task is whole.

## Read first

1. This plan's README and part 6's Handoff.
2. DS-09.7, AC-06.5 and AC-06.6 in the acceptance files.
3. The files the Code section names.

## Known facts

- `notificationKinds` in `apps/web/src/lib/server-api/notifications-client.ts` with its words in `apps/web/src/lib/i18n/notification-messages.ts` makes the switch and the unsubscribe page's sentence.
- `apps/web/tests/server/` has tests that read mails from a mail server of their own: `grep -rln mail apps/web/tests/server/`.
- The fake timer is for Rust alone. For Playwright the wait has to be short: only by a setting that a test server alone can have, or the test waits its two minutes once.
- For part 7, from the adviser: hold your first push until both Rust jobs, server tests (PostgreSQL 15), js, server e2e and performance have ended on `95b60999`; PostgreSQL sees the statements of the mails for the first time there.
- CM-03.6: develop has the same miss now and then (#1079, 53 ms and 57 ms before). When it fails again on `95b60999`, compare its line with the runs of develop and of #1285 before you look for a cause here, and never widen the limit.
- One test may wait the two minutes once: no setting for test servers alone. Give that test its own timeout and let it do something else of the whole way meanwhile.
- `patch-contract-and-prompts` (#1285) is in its last part too and raises `totalGzipBytes` to 1,160,000. When it merges first, take develop's number and measure again; the long comment of `performance-budgets.json` may conflict: keep both sentences.
- When develop has moved, merge it in before you wait for the last run, so that the run counts.
- Begin with the check runs of `95b60999`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/server-api/notifications-client.ts`, `apps/web/src/lib/i18n/notification-messages.ts`, `apps/web/tests/server/discussions-mails.spec.ts` (new), `CHANGELOG.md`, `docs/plans/09-core-interface.md`, `docs/plans/11-ui-architecture.md`.

1. **Two switches** on `/settings/notifications`, and their unsubscribe links.
2. **Without email** neither page nor mail is there, and a mention still shows as unread.
3. **The whole way**: a guest asks on a personal diagram, the owner gets a mail, follows it to the thread, answers with a mention, and the guest sees it live.
4. **A line in the changelog** for each of live discussions, mentions and mails.
5. **The docs** as it was built.

## Steps

1. `git pull` on `feat/discussions-live-and-mails`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- DS-09.7 has a Playwright test on the server.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every criterion of Base has a test that names it, or stands in Handoff as open.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
