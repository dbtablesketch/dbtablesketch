# Part 2: Signing in

## Goal

Somebody with a connected identity gets a session, and nobody else does.

## Read first

1. This plan's README and part 1's Handoff.
2. TM-08.2 to TM-08.4 and TM-08.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. SV-04.1 and SV-04.12 in `docs/plans/acceptance/07-platform.md`.
4. The files the Code section names.

## Known facts

- `crates/dbtablesketch-server/src/features/auth/session_service.rs`: `store_session` is where every session starts and `authenticate` renews one after a day to 30 more; a session of the provider has a fixed end and is never renewed.
- `LiveService` asks `SessionService::is_working` every 30 seconds, so a session that ends by time closes its connections already.
- `AccountWay` (`features/audit/event.rs`) has no provider yet; SV-12.2 wants the way in the event.
- `auth/guards.rs` leads a visitor without a session to `/login`, but for a list of open paths, and refuses writes from other origins: the way back is a top-level `GET`.
- The rule for `next` is in the app (`server-api/page-after-sign-in.ts`), and the server needs it now too.
- `HttpOpenIdProvider` holds the lock of `kept` while it asks. With nothing kept, or after an hour, and a provider that hangs, each sign-in waits its own 10 seconds behind all before it, so twenty people wait minutes. Remember a failure for a few seconds and answer those who waited with it, or let them share the one request; when what is kept is older than an hour and the provider cannot be asked, decide whether it may still be used for a while, and record it. Test it with several sign-ins at once and the fake clock.
- The algorithms a token may be signed with are a list of this server's own (RS256 and stronger, PS256, ES256 and the like), never what the discovery document offers alone: the crate takes the provider's list, and with a client secret set it can accept `HS256` and so a token signed with the secret. TM-08.3's tests get one for `HS256` signed with the client secret beside the one for `none`.
- Test `state`, the browser's cookie, `nonce`, issuer, audience with a second one and without the right `azp`, expiry and signature each alone, everything else right, so that no test passes because of another check.
- The way back carries the code and the state in the address: neither may reach the request log (`logging.rs`), the `Referer` of the page after it, or the browser's history longer than the redirect.
- `live-editor` (#1213) changes `features/live/` at the same time; `SessionService::is_working` stays as it is for it.
- Begin with the check runs of `68d1aa8a`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/single_sign_on/` (`sign_in_service.rs`, `sign_in_attempt.rs`, `repository.rs`, `identity.rs`), its SQL for both databases, `crates/dbtablesketch-server/src/features/auth/` (`session_service.rs`, `repository.rs`, `guards.rs`, `cookie.rs`), `crates/dbtablesketch-server/src/features/audit/event.rs`, `crates/dbtablesketch-server/tests/single_sign_on.rs`, `crates/dbtablesketch-server/tests/single_sign_on_refusals.rs` (new).

1. **`GET /api/auth/oidc/start?next=`** stores the attempt (the state's hash, nonce, verifier, `next`) for 10 minutes, sets the cookie and leads to the provider. A bound on how many attempts are kept, and old ones go.
2. **`GET /api/auth/oidc/callback`** takes the attempt out in one statement, so that it works once, compares the cookie, fetches the token and checks it: signature, algorithm, issuer, audience, `azp`, nonce, expiry. Each refusal leads to `/login` with a code that the page turns into its sentence, and as an API answer is 401 `sign_in_failed`.
3. **The redirect address** is built from `DBTABLESKETCH_PUBLIC_URL`, never from `Host`; without it a provider cannot be set.
4. **The session**: `signed_in_with`, `signed_in_at`, `sso_session_hours` from the sign-in however much it is used; the cookie's age fits it. A suspended account gets `account_suspended`.
5. **An unknown identity** gets `no_account`. Part 3 adds the ways to an account.
6. **Events** of a sign-in and of a failed one to an account that exists.
7. **Rate**: the address's limit of sign-in counts here too.

## Steps

1. `git pull` on `feat/single-sign-on`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-08.3 has a test for each refusal, TM-08.4 and TM-08.7 have theirs with a fake clock.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Two callbacks with one `state` at the same moment give one session.
- Tick this part in README Status and rewrite README Handoff.
