# single-sign-on Sign in through the organization's provider (#172)

Server mode only (decision D25). An instance can have one OpenID Connect provider: people sign in there, connect an account they have, and teams can take members from a claim. It is off on a new instance, and a server without it works as before. It covers TM-08 and TM-10 in `docs/plans/acceptance/05-sharing-teams.md` and what other features left open for it.

The work is eight parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue single-sign-on part N from docs/plans/tasks/single-sign-on/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/single-sign-on` | 2026-12-28 |
| Branch | `feat/single-sign-on` from `origin/develop` at `907348a8`; each part pulls it first | 2026-12-28 |
| Commits | `<type>:[#172] summary` | 2026-12-28 |
| Pull request | #1223 (draft; part 8 marks it ready) | 2026-12-28 |
| CI | every part | 2026-12-28 |
| Issues | #172 (TM-08), with #1052 (TM-10); part sub-issues #1215 to #1222 (label `part`) | 2026-12-28 |
| Criteria | TM-08.1 to TM-08.9, TM-10.1 to TM-10.6, AC-05.2, AC-05.3, AC-06.7, SV-12.2 (RT-04.4 needs `live-editor` too: the adviser ticks it when both are merged) (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/single-sign-on`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#172] merge develop into feat/single-sign-on"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/single-sign-on/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- This is the way into every account. A refusal says no more than its criterion allows, and each check has a test in which only that check fails. When something of the provider's answer is unclear, refuse.
- No token, code, `state`, `nonce`, verifier or client secret is in an answer, a log line at any level, an audit event, a `Debug` output or an error; the subject and the claims are in no log line either.
- An account is found by issuer and subject, never by email.
- The server follows no redirect of the provider, takes answers up to a bounded size and within a bounded time, and calls only addresses of the provider's own discovery document, `https` but for a loopback issuer.
- SQL exists for SQLite and PostgreSQL. A new test file goes into `databaseTestFiles` or `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`. Time comes from the `Clock` port.
- A new route has its row in the route tables (rights and audit events), and a new event kind its sentence on the audit page.
- A new screen or text goes into the design preview first, for the owner's look, and is built from the same components.
- All JavaScript of the app has almost nothing left in its budget (`performance-budgets.json`): raise it once, by what the pages of this task need.
- `live-editor` (#1213) runs beside this one: leave `features/live/`, `features/discussions/`, the storage controller, `diagram-editor.svelte` and the canvas alone. Its part 6 makes the ends of sessions and changes of access known to live connections at once, so a new way in which a session ends or a membership changes goes into Handoff for it. The task that merges second takes the next migration number. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-provider-and-its-settings.md` | opus | #1215 | The tables, the provider's client and the settings requests (TM-08.1) |
| 2 | `part-02-signing-in.md` | opus | #1216 | The code flow, every refusal, and sessions from the provider (TM-08.3, TM-08.7) |
| 3 | `part-03-who-may-join.md` | opus | #1217 | Accounts made by a sign-in, and accounts without a password (TM-08.4, TM-08.5, AC-05.2, AC-05.3) |
| 4 | `part-04-connecting-an-account.md` | opus | #1218 | Connect, disconnect, signing in again and signing out there (TM-08.6, TM-08.9, AC-06.7) |
| 5 | `part-05-teams-from-a-claim.md` | opus | #1219 | Memberships that follow the provider (TM-10.2 to TM-10.5, the requests of TM-10.1 and TM-10.6), and password sign-in off (TM-08.8) |
| 6 | `part-06-settings-pages.md` | opus | #1220 | Single sign-on in the instance settings, and Members from the provider in a team's (TM-08.1, TM-08.8, TM-10.1, TM-10.6) |
| 7 | `part-07-signing-in-on-the-pages.md` | opus | #1221 | Login, invitation and account pages, and the members' list (TM-08.2, TM-08.6, TM-08.8, TM-08.9, TM-10.4) |
| 8 | `part-08-a-real-provider.md` | opus | #1222 | The way through with Keycloak in CI (TM-08.2, TM-10), and the pull request ready |

## Status

- [x] Plan drafted 2026-12-28.
- [x] Part 1 The provider and its settings (its tests have not run yet: CI on its commit is open)
- [x] Part 2 Signing in (its tests have not run yet: CI on its commit is open)
- [x] Part 3 Who may join (its tests have not run yet: CI on its commit is open)
- [x] Part 4 Connecting an account (its tests have not run yet: CI on its commit is open)
- [ ] Part 5 Teams from a claim
- [ ] Part 6 The settings pages
- [ ] Part 7 Signing in on the pages
- [ ] Part 8 A real provider, and ready

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/single-sign-on`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): `openidconnect` (4.1.0 or newer) without its default features, over the HTTP client the server already has (`hyper` with `ring`), given as an adapter behind a port. Reason: `reqwest` would be a second client, and its default roots have a license the project does not take.
- D3 (2026-12-28, adviser): the crate brings `rsa`, which has the open advisory RUSTSEC-2023-0071 (timing of private keys). It is accepted: this server only checks signatures with public keys and never holds an RSA key. A comment in `Cargo.toml` says so. Reason: D25 chose the crate, and checking tokens by hand is the larger risk.
- D4 (2026-12-28, adviser): the real provider in CI is Keycloak in a container, pinned to a version, with a realm file in the repository. Reason: it is Apache-2.0, can be self-hosted as D25 names it, and has groups, a sign-out address and users with and without a confirmed email.
- D5 (2026-12-28, adviser): on SQLite `password_hash` becomes null-able by a new column, a copy, dropping the old one and renaming, never by making the table `users` again. Reason: dropping `users` with foreign keys on would delete everything that hangs on it, and `PRAGMA foreign_keys` does nothing inside a migration's transaction.
- D6 (2026-12-28, adviser): the settings are one row of `instance_settings` with the secret encrypted for its issuer and client id, as the email settings are. Reason: a stored secret must not be sent to another provider (SV-11.2's rule).
- D7 (2026-12-28, part 1): saving reads the discovery document only when the issuer, the client id or the client secret is in the request. Reason: while the provider is down an admin must still be able to change the rest, above all to turn password sign-in on again.
- D8 (2026-12-28, part 1): a provider needs a client secret, `DBTABLESKETCH_PUBLIC_URL`, and the required claim and its value together; an empty issuer means no provider and forgets the secret. A secret or a claim from the environment takes what it belongs to from there too. Reason: SV-11.2's rule, and half a required claim must never let everybody in.
- D9 (2026-12-28, part 1): `issuer_unreachable` also answers for a document this server cannot use (no token endpoint, an address without `https`, no usable key). Reason: TM-08.1 has two codes, and what is unclear is refused.
- D10 (2026-12-28, part 1): an account has one identity of an issuer (a unique index). Reason: Disconnect and signing in again are about the one identity.
- D11 (2026-12-28, part 2): the attempt is taken out by its state alone and compared with the browser's cookie afterwards. Reason: a state somebody else has seen is used up, not left for a second try.
- D12 (2026-12-28, part 2): the locked address of SV-04.11 waits at both addresses (429 `too_many_sign_ins`), but nothing that fails there counts as a failed sign-in. Reason: there is no password to guess, and one wrong setting or a new instance where nobody has connected would lock a whole office out of password sign-in, which `no_account` sends them to.
- D13 (2026-12-28, part 2): at most 200 attempts of one client address and 10,000 in all; one more takes the place of the oldest. Reason: starting needs no account, and nobody may push out the attempts of others.
- D14 (2026-12-28, part 2): a provider that cannot be asked is not asked again for 5 seconds after the failure, and everybody who waited gets that failure. A discovery document older than an hour is used for up to 2 hours in all while the provider does not answer, and it is then asked once a minute; one that names another issuer is refused at once. Reason: twenty people waited for minutes one after another, and a short failure of one address should keep nobody out.
- D15 (2026-12-28, part 2): a token with more audiences than this server is taken only when its `azp` is this client, and an `azp` always has to be. The algorithms are RS, PS and ES 256 and 384, RS and PS 512, and EdDSA, and the client secret is never a key for a signature. Reason: the crate leaves `azp` out and takes the provider's list.
- D16 (2026-12-28, part 2): a request that accepts `text/html` is a browser's and is led to `/login?error=<code>`, with `&next=` once the attempt is known; any other gets the API's error. Without a provider both get 404. Reason: TM-08.3 asks for the 401, and a person needs a page.
- D17 (2026-12-28, part 2): `chrono` is a direct dependency, without features. Reason: the crate's clock is of its type, and expiry has to follow the `Clock` port.
- D18 (2026-12-28, part 3): `/invite` starts with `POST /api/auth/oidc/start` and a JSON body (`invitation_token`, `next`), which answers 200 with `provider_address` and the attempt's cookie; the page then opens that address. Reason: the token stays out of every address, the check of the origin is every write's, a refusal is an answer the page can show, and a form that is redirected to another site is what a content security policy for forms stops.
- D19 (2026-12-28, part 3): `email_verified` counts only as the JSON value `true`. The text `"true"` lets the person sign in and leaves the email unconfirmed. Two features of the crate (`accept-string-booleans`, `accept-rfc3339-timestamps`) are on, and the claims are read from the text the signature is over. Reason: without the features a provider that writes a text there could sign in nobody.
- D20 (2026-12-28, part 3): the required claim is a text or a list of texts, compared letter for letter; a number, `true` or an object never has the value. Reason: what is unclear is refused.
- D21 (2026-12-28, part 3): an invitation that is gone when the browser is back, and one to a team or a diagram while the settings let it make no account, answer `no_account` (with `sso_creates_accounts` on the account is made, and an invitation that still works is used). Only another email, or none, answers `invitation_email_mismatch`. Reason: TM-08.4 wants one body for everybody who may not join, and `sign_up_closed` or `invitation_not_found` would be others.
- D22 (2026-12-28, part 3): an account made with an invitation is in the team or on the diagram at once, its maker is told, and the browser opens it (`/?team=<id>`, `/d/<id>`). Somebody who is connected already is only signed in, and the invitation stays for them to accept. Reason: the part asks for one transaction; a sign-in alone is no yes to an invitation for an account that exists.
- D23 (2026-12-28, part 3): the first session of a new account writes only `account_created`, with the way `provider` or `invitation`, as after sign-up. Reason: SV-12.2 has it so for passwords.
- D24 (2026-12-28, part 4): having signed in again is the time `sessions.signed_in_again_at`, in place of part 1's `signed_in_at`, which nothing read. An ordinary sign-in does not count: the provider may have let the browser through without asking anybody. It is good for 5 minutes and for everything done meanwhile, not used up by one action. Reason: TM-08.9 asks for a sign-in from the last 5 minutes, and a refusal such as `email_taken` would else send the person there twice.
- D25 (2026-12-28, part 4): with an `auth_time` the 5 minutes run from it, and one 5 minutes old or more than a minute in the future is refused (`sign_in_again`). Without one the way there and back counts from the return. Reason: `max_age` obliges the provider to send it, but some do not, and it was asked for `prompt=login`.
- D26 (2026-12-28, part 4): Disconnect ends the person's other sessions from the provider and keeps the one that asked, which ends when its sign-in said. Sessions from a password stay. Reason: somebody who disconnects may do so because the account there is not theirs alone any more; the session that asked has just given the password.
- D27 (2026-12-28, part 4): `last_sign_in_method` also answers a member with a password while `password_sign_in` is off, but no instance admin. It comes before the password is asked for. Reason: that password signs nobody in (TM-08.8).
- D28 (2026-12-28, part 4): a second identity of the provider in use is 409 `already_connected`, at the start and, for two attempts at once, at the return. Reason: an account has one identity of an issuer (D10).
- D29 (2026-12-28, part 4): sign-out answers 200 with `provider_sign_out` only after a session from the provider, else 204. The address has the `client_id`, no ID token and no page to come back to. It waits 2 seconds at most for a provider that has to be asked. Reason: a kept token would be one more secret, and a provider refuses a page nobody registered there, for which it may ask the person instead.
- D30 (2026-12-28, part 4): a way back without the session it started from answers `sign_in_failed` before the provider is asked. A browser is led to the page that asked; without the attempt's cookie, or when the attempt is gone with its session, to `/login`. Reason: whoever has only the state learns nothing of what it was for.

## Handoff

- Done: parts 1 to 4. Part 4: `POST /api/auth/oidc/connect` and `/disconnect` (`current_password`), `POST /api/auth/oidc/sign-in-again` (`next`), the return of both kinds in `connecting.rs`, `person_check.rs` in place of `check_current_password`, the address to sign out at, two notices, and the events `provider_connected` and `provider_disconnected` with their sentences in the preview and on the audit page.
- Checked here: `cargo clippy --all-targets`, `cargo fmt --check`, Prettier, ESLint and the typecheck of `apps/web`, which stops only at the four WASM modules this worktree has not built. No test of part 4 has run: `single_sign_on_connecting` is new, and `account_notices`, `single_sign_on_migration`, `single_sign_on_refusals`, `single_sign_on_joining`, `single_sign_on_secrets`, `guards`, `embed_tokens` and the unit tests in `sign_in_attempt.rs` changed. `account`, `account_deletion_api` and `sessions` cover code that moved.
- Fixed after part 1's CI (`68d1aa8a`): the ten `DBTABLESKETCH_SSO_*` settings on the configuration page of the user docs. After part 2's (`23b79a74`): a CodeQL alert in `tests/single_sign_on_secrets.rs`.
- Fixed after part 3's CI (`5c2a901b`, the first run of this branch whose Rust and PostgreSQL jobs came to their end): the router's own `Referrer-Policy` replaced the `no-referrer` of the sign-in's answers (a real fault: `lib.rs` now leaves one that is there), and two tests read `email` where the session's answer has `user.email`. These three tests were all that failed, on SQLite (1,913 of 1,916 passed) and PostgreSQL (989 of 992). Windows stopped at the first two of them, so its later test files have no result yet; every other check had passed.
- Fixed after part 4's CI (`9a439cf0`, read whole after its end): a test in `single_sign_on_joining` still asked for `wrong_password` where an account without a password now gets `sign_in_again` (the only failure on Ubuntu, 1,941 of 1,942 passed, and PostgreSQL, 1,017 of 1,018); the size of the app's JavaScript, 12 bytes over its budget (1,010,000 now); and a CodeQL alert for a session token from a test helper with `password` in its name. Windows stopped at the same test, so its later test files have no result yet. The e2e and performance jobs passed.
- Checked by the adviser on 2026-12-28: part 4 read in full (connecting, signing in again, disconnecting, their transactions, sign-out), nothing to change but the overlap that part 5 closes; its CI still ran.
- Left: parts 5 to 8. CI on part 4's commit is open: part 5 reads its check runs first.
- Migration 0020 changed again (`signed_in_again_at`, `purpose`): a database made from this branch before has to be made anew.
- Known and left: a sign-in at the provider that found its account just before that account is disconnected can still start its session just after. It ends by its own time.
- The crate costs little: the image of part 1's commit is 20,722,800 bytes against 20,526,638 on `develop` (budget 21,560,000, not raised), and `cargo build --release` in it took 4 min 29 s against 4 min 3 s.
- For part 5: `disconnect` in `connecting.rs` already reads `password_sign_in` (D27). A disconnected account has no sign-in that could end its memberships from the provider: decide what becomes of them there. `identity.claims` (`ProviderClaims`, every claim as the provider wrote it, `_claim_names` too) has the groups claim. A first sign-in goes through `join` and `start_first_session`, a later one through `start_provider_session`, and both need the memberships; a new account can be in a team by its invitation already, by hand. With `password_sign_in` off, `NoPasswordMail` is the mail for everybody the reset does nothing for.
- For part 6: the audit page's sentence for a suspended account says "with the right password", which is wrong for the way `provider`, a sign-in there says only "signed in", and `account_created` with the way `provider` has only the general sentence (`accountCreatedBy` in `audit-messages.ts`). Each needs a sentence, in the design preview first.
- For part 7: `GET /api/account` has `has_password` and `provider_connected`. Connect and Sign in again answer `provider_address`, for `location.assign`; a refusal comes back as `error` in the query of `/settings/account` or of the `next` given (`sign_in_failed`, `no_account`, `identity_in_use`, `already_connected`, `sign_in_again`, `account_suspended`). An account without a password leaves `current_password` out, and gets 403 `sign_in_again` where it has to sign in again first. Sign-out answers 200 with `provider_sign_out` (`provider_name`, `address`) or 204: `/login` offers that address. `/login` gets `error` (`sign_in_failed`, `no_account`, `invitation_email_mismatch`, `account_suspended`, `too_many_sign_ins`, `internal`) and maybe `next`. The button there is a link to `/api/auth/oidc/start?next=`, opened as a page and not with `fetch` or the app's router. On `/invite` it is `POST /api/auth/oidc/start` with `{"invitation_token", "next"}`, then `location.assign(provider_address)`; it answers 404 `invitation_not_found` for a link that does not work. A connected person comes back signed in with the invitation still open, so the page has to keep the token over the way there and give `next` `/invite`. The rule for `next` in `page-after-sign-in.ts` lets `/.//example.com` through as `//example.com`; `goto` refuses that address with an error, so it opens no other site, but the person sees no page: give it the server's second look (`path_on_this_server`). The mail to an account without a password says to choose "Continue with <name>" on the sign-in page: keep that text. The changelog has no line for single sign-on yet: it comes with the pages.
- For part 8: a provider lists `https://<public URL>/api/auth/oidc/callback` as the redirect address (`CALLBACK_PATH`). The name and the email are read from the ID token only, never from the userinfo address: a provider that leaves them out there makes no accounts.
- For `live-editor` (#1213): sessions from the provider end by time, which `SessionService::is_working` already answers, and now also when the person disconnects: `disconnect_identity` ends their other sessions from the provider (`END_PROVIDER_SESSIONS`), whose live connections have to close with 4401 as after a sign-out. Sign-out reads the session before it deletes it. A sign-in with an invitation adds a team member or a direct grant for an account that has no connection yet.
- The steps of a sign-in for tests are in `tests/common/provider_sign_in.rs` (`start_with_provider`, `connect`, `send_to_provider_from_session`, `come_back_with_session`, `send_to_provider`, `send_to_provider_with_invitation`, `good_claims`, `come_back`, `come_back_with_claims`); `FakeOpenIdProvider::give_token` sets the ID token for every code.
- Decisions: D1 to D30.
- Files: `crates/dbtablesketch-server/src/features/single_sign_on/` (`connecting.rs`, `sign_out.rs`, `joining.rs`, `identity.rs`, `sign_in_service.rs`, `sign_in_handlers.rs`, `repository.rs`), `src/infrastructure/openid_provider.rs`, `src/infrastructure/db/single_sign_on_sql.rs` with `sqlite/` and `postgres/` `single_sign_on.rs` and `invitations.rs` (`use_invitation`), `src/features/invitations/service.rs`, `src/features/password_reset/`, `src/features/email/mail_text.rs`, `migrations/*/0020_single_sign_on.sql`, `src/features/accounts/person_check.rs`, `tests/single_sign_on_connecting.rs`, `tests/single_sign_on_joining.rs`, `tests/common/provider_sign_in.rs`.
- Open questions: none.
