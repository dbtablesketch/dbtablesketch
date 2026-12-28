# Part 7: Signing in on the pages

## Goal

A person signs in, joins and connects with one button that says where it leads.

## Read first

1. This plan's README and part 6's Handoff.
2. TM-08.2, TM-08.4, TM-08.6, TM-08.8, TM-08.9 and TM-10.4 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/accounts/` has the pages and `find-page-after-sign-in.ts`; `GET /api/instance/public` is what the signed-out pages know of the instance.
- The token of `/invite` is kept over signing in by `accounts/link-token.ts`; it is never in a request's address.
- What the callback refuses comes to `/login` as a code in the address, which must not turn into text of its own (only known codes).

## Code

Files: `apps/web/src/lib/features/accounts/`, `apps/web/src/lib/features/teams/` (`invitation-page.svelte`, the members' list), `apps/web/src/routes/login/`, `settings/account/`, their previews, `apps/web/tests/server/single-sign-on-pages.spec.ts` (new).

1. **The preview** first: the button on `/login` and `/invite`, Connect and Disconnect on `/settings/account`, "Sign in again", and "Sign out of <name> too".
2. **`/login`**: "Continue with <name>" with `next`; with password sign-in off the form is behind "Sign in as admin"; each refusal has its sentence, `no_account` word for word.
3. **`/invite`** goes on with the invitation after the way through the provider.
4. **`/settings/account`** connects, disconnects, and leads through signing in again to what was asked for, with nothing typed lost but a password.
5. **The members' list** shows who comes from the provider and what cannot be changed there.

## Steps

1. `git pull` on `feat/single-sign-on`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Playwright tests with the fake provider for each page and each refusal.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Without a provider every page is as before: the older specs pass unchanged.
- Tick this part in README Status and rewrite README Handoff.
