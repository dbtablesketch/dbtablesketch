# Part 5: Twenty people, and ready

## Goal

A crowd costs nobody their editor, and nobody outside sees who is inside.

## Read first

1. This plan's README and part 4's Handoff.
2. RT-02.6 to RT-02.9 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- Speed limits are the owner's and are not widened. A runner that is too slow is measured again once.
- `apps/web/tests/server/live-steps.ts` can open connections without a page: 20 people are one page and 19 sockets.
- The shared view, its docs and versions and both embeds are pages of their own (`features/sharing/`) and open no live connection.
- `scripts/bundle-size.ts` measures the static build; its budget has little left.

## Code

Files: `apps/web/src/lib/features/presence/`, `apps/web/tests/server/presence-crowd.spec.ts`, `apps/web/tests/server/presence-privacy.spec.ts`, `apps/web/tests/server/presence-lost-network.spec.ts` (new), `CHANGELOG.md`, `docs/plans/11-ui-architecture.md`.

1. **Twenty people** who move all the time on the 500-table diagram, for 10 seconds: no main-thread task over 50 ms by the browser's own long-task entries while the page pans, and at most 20 messages a second. Batches sent meanwhile all come.
2. **Privacy**: every frame that a member and a guest receive, searched for each email and the team's name, and the browser's storage for each name.
3. **Nobody in public**: the shared view and both embeds, signed out and as the owner, open no connection and show no avatar; the people in the editor do not see them.
4. **A lost network**: gone for the others within 60 seconds, back once after it returns.
5. **By keyboard and with axe**: F6 to the top bar, the avatars, "+n", the canvas moved by Enter; reduced motion.
6. **A line in the changelog**, and presence in `11-ui-architecture.md` as it was built.

## Steps

1. `git pull` on `feat/presence`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- RT-02.6 to RT-02.9 have Playwright tests on the server.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every criterion of Base has a test that names it, or stands in Handoff as open.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
