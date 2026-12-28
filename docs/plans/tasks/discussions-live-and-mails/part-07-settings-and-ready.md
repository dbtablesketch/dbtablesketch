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
