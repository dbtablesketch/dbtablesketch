# Part 8: The invitation page

## Goal

Somebody with a link is in the team after two clicks.

## Read first

1. This plan's README and part 7's Handoff.
2. TM-01.3 to TM-01.5 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. Routes in `docs/plans/11-ui-architecture.md`.
4. The files the Code section names.

## Known facts

- `features/accounts/` has the frame, fields and problems of `/login` and `/sign-up`; `find-page-after-sign-in.ts` keeps `next`.
- What stands after `#` is not sent to the server and is lost by its redirects.
- From part 7: `invitations.rs`, the token in `secrets.rs` and `settings-pages.spec.ts` had not run anywhere; read them in CI first on both databases, and CodeQL.
- The token leaves the address bar as soon as the page has read it (`history.replaceState`), and `sessionStorage` is emptied once it is used, refused with 404 or the person says no.
- After Create account the page goes on to Join without the person having to open the link again, since signing up does not use the invitation up (D12).
- The page is for the server build only: the static build must not get a page that asks for these routes, and its first load stays the same.
- New texts go into `i18n/en.ts`; the page gets its preview states and its pixel comparison as the other account pages have them.
- Begin with the check runs of the branch's newest commit (the handover after `54586d7e`; its push cancels the run of the one before).

## Code

Files: `apps/web/src/routes/invite/`, `features/teams/` (new), `lib/server-api/teams-client.ts`, `features/design-preview/`, `crates/dbtablesketch-server/src/routes.rs`, `apps/web/tests/server/team-invitation.spec.ts`.

1. **`/invite`** opens signed out (`page_redirect`) and never asks a search engine to list it.
2. **The states**: signed out, signed in with the invited email, with another one (Sign out), a link that opens nothing, sign-up closed.
3. **The token** stays in the page's memory or `sessionStorage` over signing in, never in `next`.
4. **The preview** shows each state (`?show=` as the other pages have it).
5. **Tests** on the server build: every request's URL and `Referer` is without the token; axe; 360 px; both themes.

## Steps

1. `git pull` on `feat/teams-and-levels`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-01.3 has its Playwright test, and TM-01.4's and TM-01.5's pages are shown.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The static build has no `/invite` in its first load.
- Tick this part in README Status and rewrite README Handoff.
