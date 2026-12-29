# Part 6: The admin's switch

## Goal

An admin can close the API at once, and nothing is lost by it.

## Read first

1. This plan's README and part 5's Handoff.
2. AP-10.8 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. SV-05.2 to SV-05.5 in `docs/plans/acceptance/07-platform.md`.
4. The files the Code section names.

## Known facts

- Settings are entries of the list in `crates/dbtablesketch-server/src/features/instance/settings.rs`; `playground_open` is a switch of the same kind, with its page's part in `apps/web/src/lib/features/settings/`.
- The setting may be fixed by an environment variable (SV-05.5): that comes with the list or needs an entry, as `playground_open` has it.
- The OpenAPI document answers also while the API is closed; its route comes with part 7, so leave the place for it.
- Beta 3 is merged into develop (`92d999ff`), and `release-upgrades` (#1300) follows within hours: do not merge develop yet unless GitHub shows a conflict.
- Begin with the check runs of `3f99da34`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/instance/settings.rs`, `crates/dbtablesketch-server/src/features/api/` (the guard), `crates/dbtablesketch-server/src/error.rs`, `apps/web/src/lib/features/settings/`, `apps/web/src/lib/i18n/`, the preview's settings, `crates/dbtablesketch-server/tests/v1_closed.rs` (new), `apps/web/tests/server/settings-api.spec.ts` (new).

1. **The setting**, on by default.
2. **The guard** before the token is looked at: 403 `api_closed` for every `/v1` route, unknown ones as AP-09.2 has them.
3. **The switch** in the instance settings, with a sentence on what it closes.
4. **Tests**: closed, opened again, and the same token works; one's tokens can still be seen and revoked meanwhile.

## Steps

1. `git pull` on `feat/api-tokens`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- AP-10.8 has a Rust test and a Playwright test for the switch; the sentence on `/settings/tokens` follows in part 8.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The texts name no feature that does not exist.
- Tick this part in README Status and rewrite README Handoff.
