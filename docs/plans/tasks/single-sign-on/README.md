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
- [ ] Part 2 Signing in
- [ ] Part 3 Who may join
- [ ] Part 4 Connecting an account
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

## Handoff

- Done: part 1. Migration `0020_single_sign_on.sql` for both databases; `features/single_sign_on/` with `GET` and `PUT /api/instance/single-sign-on`; `DBTABLESKETCH_SSO_*` (ten settings); `infrastructure/openid_provider.rs`; the fake provider. Fields of the API: `issuer`, `client_id`, `client_secret` (answered as `client_secret_set`), `button_name`, `sso_creates_accounts`, `required_claim`, `required_claim_value`, `sso_groups_claim`, `sso_session_hours`, `password_sign_in`, with `problem`, `public_url_set` and `set_by_environment`.
- Checked here: `cargo clippy --all-targets`, `cargo fmt`, formatting and ESLint. `bun run typecheck` fails in this worktree on four modules of the WebAssembly build that was not made here, and on nothing else. No test has run: the new files are `openid_provider`, `single_sign_on_settings`, `single_sign_on_secrets` and `single_sign_on_migration`, and `settings`, `audit_events_of_settings`, `account` and `reset_password` changed.
- Checked by the adviser on its code is read; two things were found, named in the facts for part 2; its tests have not run yet
- Fixed after part 1's CI (`68d1aa8a`): the `js` job missed the ten `DBTABLESKETCH_SSO_*` settings on the configuration page of the user docs, which a test compares with `config.rs`.
- Left: parts 2 to 8. CI on part 1's commit is still open: part 2 reads its check runs first.
- For part 2, to record: the image's size and build time with the crate, from the docker image job on part 1's commit, against `develop` without it (`907348a8`: 20,526,638 bytes, `cargo build --release` in it 4 min 3 s). When it is over `docker.compressedBytes` (21,560,000), raise that by its rule.
- For part 2: `SingleSignOnSettingsService::working_settings` gives the settings to sign in with, `None` without a provider or with a problem. `HttpOpenIdProvider::discovery` and `discovery_for_unknown_key` answer the kept metadata; the port `OpenIdProvider` has only `read_discovery` and gets the operations of a sign-in there, so that the crate's types stay in the adapter. `BoundedHttpClient` in it is the client for the token request too. `sign_in_attempts` has only the columns of the data model: what part 2 to 4 need more (the browser's cookie, the invitation, the kind of attempt) goes into migration 0020 itself, since it is not released. New sessions store `signed_in_at`, and `signed_in_with` is still the column's default `password`.
- For part 3: `UserWithPasswordHash.password_hash` is an `Option`; sign-in without one takes the dummy hash's time, and `check_current_password` answers `wrong_password`. `NewUser.password_hash` is still a `String`.
- For part 5: the database refuses an owner with `is_from_provider`, so making a member an owner has to clear it in the same statement. Turning password sign-in off without a provider already answers 422 `invalid_fields` with `provider_required`; from the environment alone it is not checked.
- For part 6: the audit page shows the keys `single_sign_on.<field>` as they are, since `settingNames` in `describe-audit-event.ts` has no labels for them yet.
- The fake provider (`tests/common/fake_openid_provider.rs`) signs with ES256 (`SigningKey::token`), also with a key it does not list, and makes `unsigned_token`. It has no token endpoint yet.
- Decisions: D1 to D10.
- Files: `crates/dbtablesketch-server/src/features/single_sign_on/`, `src/infrastructure/openid_provider.rs`, `migrations/*/0020_single_sign_on.sql`, `src/config.rs`, `src/error.rs`, `tests/common/fake_openid_provider.rs`, `tests/common/single_sign_on_server.rs`, `tests/openid_provider.rs`, `tests/single_sign_on_*.rs`.
- Open questions: none.
