# Part 8: The page of one's own tokens

## Goal

Making, copying and ending a token takes no explanation.

## Read first

1. This plan's README and part 7's Handoff.
2. AP-01.8 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. Settings pages in `docs/plans/11-ui-architecture.md` (`grep -n settings`).
4. The files the Code section names.

## Known facts

- `apps/web/src/lib/features/notifications/` is a settings page built the same way: a state class with ports, a component of props, a start page, a loader; its navigation is in `apps/web/src/routes/settings/+layout.svelte`, and the static build has none of it.
- Asking for the password or for TM-08.9's sign-in: Delete account does both (`grep -rln sign_in_again apps/web/src/lib/`).
- After the sign-in at the provider the page is loaded anew: what was typed for the token is gone unless it is kept in the session storage, without anything secret.
- The token lives in the component's memory alone: never in an address, a storage, a toast or an error.
- `CHANGELOG.md` and the texts of the page say only what works: a token lists diagrams and reads what one is; schemas, making diagrams and agents come later.
- Begin with the check runs of `0ed17ad4`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/api-tokens/` (new), `apps/web/src/lib/server-api/api-tokens-client.ts` (new), `apps/web/src/lib/i18n/api-token-messages.ts` (new), `apps/web/src/routes/settings/tokens/`, `apps/web/src/routes/design-preview/tokens/`, `apps/web/src/routes/settings/+layout.svelte`, `apps/web/tests/server/settings-tokens.spec.ts` (new).

1. **The list**: name, place, scope, last 4 characters, expiry, last use; expired ones marked; one sentence when there is none.
2. **New token**: name, place, scope (read first), expiry (90 days first), the password; then the token once with Copy and a sentence that it is not shown again.
3. **Revoke** asks first and says what stops working.
4. **The API is closed**: the sentence of AP-10.8 above the list.
5. **Keyboard, a screen reader's words and axe**, light and dark, and 320 pixels wide.

## Steps

1. `git pull` on `feat/api-tokens`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AP-01.8 has Playwright tests on the server build for the own page, and a test that the static build has no such entry.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- After a reload the token is nowhere in the page, its storages or its history.
- Tick this part in README Status and rewrite README Handoff.
