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
- [x] Part 5 Teams from a claim (its tests have not run yet: CI on its commit is open)
- [x] Part 6 The settings pages (its tests have not run yet: CI on its commit is open)
- [x] Part 7 Signing in on the pages (its tests have not run yet: CI on its commit is open)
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
- D31 (2026-12-28, part 5): a sign-in locks its teams first, in the order of their ids, and the person after them, not the other way round as the part file has it. It reads what changes, locks only those teams, reads again once the person is locked, and starts again when another team is concerned (5 tries). Reason: deleting an account and every change of a member lock the teams first and the person last, so the other order could stop each other on PostgreSQL. A sign-in that changes no membership locks no team.
- D32 (2026-12-28, part 5): while the admin has no provider or no claim named, a sign-in changes no membership, and members from the provider can be changed and removed like any other. Reason: nobody asked for the claim, so its absence says nothing, and nobody could remove these members otherwise. Any role given by hand then makes the membership one by hand.
- D33 (2026-12-28, part 5): the values are at `/api/teams/{team_id}/claim-values`: `GET`, `POST` with `value` and `role` (201, also for a value that is there, which gets the role) and `DELETE` with the `value` in the body. Reason: groups are named `/staff/leads` at some providers, and proxies change an encoded slash in a path. White space around a value is cut off, as in the other settings.
- D34 (2026-12-28, part 5): a claim is not read either when it is `null`, when `_claim_names` names it although it is there, and when `_claim_names` is no object. A text in the list that no team can list (empty, over 500 characters, with a control character) is left out and the rest counts. Reason: what is unclear changes nothing, and PostgreSQL refuses a NUL.
- D35 (2026-12-28, part 5): a change by the provider writes `member_joined`, `member_role_changed` or `member_left` with the way `provider` and the person as who caused it. The values write `claim_value_added` (also for another role) and `claim_value_removed`, with the value. Reason: these are the same changes, and the value was typed by an admin of the team and is no claim of anybody.
- D36 (2026-12-28, part 5): Disconnect ends the memberships from the provider in its transaction, as a sign-in without any value (the adviser's decision); those by hand stay.
- D37 (2026-12-28, part 5): passwords are off only while a provider is set. Without one everybody can use them again, whatever the settings or the environment say, and the next provider does not turn them off unless the request says so. A provider that is set and does not work turns them on for nobody but the instance admins. Reason: no save and no missing variable may lock everybody out, and a fault must not open what the admin closed.
- D38 (2026-12-28, part 5): a right password that is refused (TM-08.8) counts as a failed sign-in and is logged with the failure `password_sign_in_off`; a suspended account gets the same 401 then. Reason: the limit would otherwise tell which password was right.
- D39 (2026-12-28, part 5): with passwords off, sign-up and an account by an invitation with a password answer 403 `sign_up_closed`, `sign_up_open` and `can_create_account` are `false`, and an invitation still makes an account at the provider. A reset link made before answers `reset_link_not_found`, and the mail says that nobody signs in to the account with a password, as "has no password" would be wrong. The operator's `reset-password` command works as before.
- D40 (2026-12-28, part 5): the budget for all JavaScript of the app goes from 1,000,000 to 1,010,000 bytes. Part 4's sentences brought it to 1,000,012, and part 5's come on top. The first load is not concerned.
- D41 (2026-12-28, part 6): `GET` and `PUT /api/instance/single-sign-on` also answer `redirect_address`, null without a public URL, and `GET /api/instance/public` answers `provider_name` while people can sign in at a provider, and leaves it out otherwise. Reason: the redirect address follows `DBTABLESKETCH_PUBLIC_URL`, which the page cannot know from its own address, and a provider compares it letter for letter; a team's page and `/login` both need the name (SV-05.7's Later names it).
- D42 (2026-12-28, part 6): the page turns passwords off only for the provider that is saved, with its issuer unchanged in the form; the server also takes both at once. Reason: the number of people who have not connected is about the saved issuer, and a question with a wrong number is worse than a second save.
- D43 (2026-12-28, part 6): what a save does beyond its fields stands above Save as soon as the form says it: members stay in their teams when the claim or the provider goes (D32), and nobody is connected to another issuer while passwords are off. Neither asks in a dialog. A team's page asks for the values only while `provider_name` is there, so a provider that is set but does not work hides the section. Reason: no failed request on every team's page of a server without a provider.
- D44 (2026-12-28, part 6): the budget for all JavaScript of the app goes from 1,010,000 to 1,020,000 bytes, 1,011,266 measured with a build of this part here and CI's WebAssembly modules. Part 7 has 8,700 bytes left. Whoever merges second after `live-editor` adds the two up.
- D45 (2026-12-28, part 7): `GET /api/instance/public` answers `password_sign_in: false` while only instance admins can sign in with a password, and leaves the field out otherwise. It does not depend on `provider_name`. Reason: with a provider that does not work `/login` still has to show "Sign in as admin", and the answer of a server without a provider stays as it was.
- D46 (2026-12-28, part 7): `/login` shows its form once that answer is there, and the plain form when it fails. Reason: with passwords off the form would else flash up. `/login` and `/settings/account` are behind loaders like `/invite`, so the static build no longer has them, and the JavaScript budget stays at 1,020,000: 1,019,080 measured with a build of this part here and CI's WebAssembly modules.
- D47 (2026-12-28, part 7): for an account without a password the page sends the request first and offers "Sign in again at <name>" only when the server answers `sign_in_again`. Reason: only the server knows whether the 5 minutes still run, and one sign-in is good for several actions (D24).
- D48 (2026-12-28, part 7): the name, the email and the email typed out to delete the account are kept in the tab's session storage on the way to the provider, for the same account, for 10 minutes and one reading, also on the way of Connect. A password never is. After a refusal the fields are back, but the dialog to delete stays closed.
- D49 (2026-12-28, part 7): a refusal is shown only for a code in the list of its page, and anything else in the address shows nothing. Reason: anybody can send such a link.
- D50 (2026-12-28, part 7): with passwords off an invitation has only "Continue with <name>", without Sign in, which stays while no provider works. Reason: nobody but an admin could use it, and they have `/login`.
- D51 (2026-12-28, part 7): the list of members says "From the sign-in provider", without its name, to everybody in the team. A page takes the provider as deciding (TM-10.4) while `claim-values` answers, so a provider that is set but does not work leaves the buttons there, and the server's 409 says why. Reason: a plain member's page asks for no name, and only the server knows the claim.
- D52 (2026-12-28, part 8): Keycloak runs in a step of `server e2e`, not as a service of the job. Reason: a service starts before the checkout, so it could not read the realm file. It is started before the builds and starts up during them.
- D53 (2026-12-28, part 8): the realm takes the redirect address `http://127.0.0.1/api/auth/oidc/callback` at any port and asks for PKCE with `S256`. Reason: every test has a server of its own on a free port, Keycloak lets the port of a loopback address differ, and a provider that insists on PKCE shows that it is sent.
- D54 (2026-12-28, part 8): the tests of Keycloak share its three people, and only one test changes what a person has there. Without the container they are skipped on a laptop and fail in CI. Reason: a test that is silently left out there would show nothing.

## Handoff

- Done: parts 1 to 7. Part 7: "Continue with <name>" on `/login` and `/invite`, every refusal's sentence, the form behind "Sign in as admin" with passwords off, Connect and Disconnect on `/settings/account`, signing in again there in place of a password (email, first password, deleting the account), "Sign out of <name> too" on `/login`, and the members from the provider in a team's list.
- For the owner's look, all in the design preview: `/design-preview/sign-in/` with `provider`, `refused`, `passwords-off`, `provider-not-working`, `signed-out`, `account`, `account-connected`, `account-no-password` (Save with another email leads through signing in again), `account-signed-in-again` and `account-refused`; `/design-preview/invitation/provider` and `provider-passwords-off`; `/design-preview/teams/provider`, whose members now come from the provider. From part 6: `/design-preview/single-sign-on/` with `off`, `no-public-url`, `on`, `environment`, `unreachable`, `secret-again`, `turning-passwords-off` and `passwords-off`; `/design-preview/teams/provider-empty`; the audit sentences at `/design-preview/audit/instance` and `/design-preview/audit/team` with `?kind=`.
- Checked here: `cargo clippy --all-targets` of the server, `cargo fmt --check`, Prettier, ESLint, the whole typecheck (with CI's WebAssembly modules, without errors), the size of the static app (D46), and pictures of seven preview states. No test of part 7 has run. New: `single-sign-on-pages.spec.ts` and `single-sign-on-account.spec.ts` (server), `sign-in-provider-preview.spec.ts`, `account-draft.test.ts`, `account-provider-state.svelte.test.ts`, `provider-client.test.ts`, `provider-sign-in-messages.test.ts`, and `tm_08_8_the_public_answer_says_passwords_are_off_also_with_a_broken_provider`. Changed: the unit tests of `auth-client`, `account-client`, `teams-client`, `page-after-sign-in`, `invitation-state`, `team-settings-state`, `email-confirmation-state` and `source-link`.
- CI of part 6 (`46ee1ea4`): nothing had failed when part 7 was pushed. Still running then, and cancelled by the push: `server e2e`, `e2e (app 1/6)`, `rust (ubuntu-latest)` and `rust (windows-latest)`; every other job had passed. So no result of part 6's server specs is known: part 8 reads them in the run of part 7's commit.
- Checked by the adviser on part 7 read (`/login`, `/invite`, `/settings/account`, the draft kept over the way, the list of members, `password_sign_in`), nothing to change; of part 6 only `server e2e`, one e2e shard and the two Rust jobs had no result, and the CI of part 7 still ran
- CI of part 7 (`563f1c19`): every check passed but `server e2e`, where 463 of 464 tests passed. The one that failed found a fault: after an account was made with an invitation to the instance, the browser was led back to `/invite`, whose link was used up by then, because the page sends `next: "/invite"` and the Rust tests sent none. Part 8 leads it to the start page (`join` in `sign_in_service.rs`), and the steps of the Rust tests now send what the page sends.
- Left: part 8.
- Known and left: a link that holds a schema in its `#` (PG-04) opened at `/login` is lost on the way to the provider. Sending it along would show the schema to the server or the provider. The link works when it is opened again after signing in.
- Known and left: somebody who is signed in and comes back to `/login?error=` (the attempt's cookie was gone, D30) is led to the start page like every signed-in visitor (AC-01.4), so they do not see the sentence.
- Known and left: signing in at the provider again (`record_sign_in_again`) locks the person before the session, and deleting the account the other way round. At the very same moment PostgreSQL may end one of the two with a 500; nothing is stored wrongly.
- Known and left: somebody the provider put into a team who then accepts an invitation to it uses the invitation up and stays a member from the provider, as accepting changes nothing for a member (TM-01).
- For part 8: `tests/server/provider-steps.ts` has the steps on the pages (`continueWithExample`, `signInAtProvider`, `openAccountPage`) and a `test` with the fake provider; `tests/server/fake-openid-provider.ts` now signs `person` in without asking, refuses when it is null, checks PKCE and has `/logout`. Keycloak asks for a name and a password, so its way needs those steps between the button and the page.
- For part 8: a provider lists `https://<public URL>/api/auth/oidc/callback` as the redirect address (`CALLBACK_PATH`). The name and the email are read from the ID token only, never from the userinfo address: a provider that leaves them out there makes no accounts.
- For `live-editor` (#1213), once it is merged, each after its transaction. `AccessChange::OfPerson(user_id)`: a sign-in at the provider that changed a membership (`create_provider_session`, which would have to answer whether it did), Disconnect (`disconnect_identity`, which also ends the person's other sessions from the provider with `END_PROVIDER_SESSIONS`: 4401 as after a sign-out), and an account made with an invitation. Adding or removing a value changes nobody's access before their next sign-in. Sessions from the provider also end by time, which `SessionService::is_working` answers, and turning passwords off ends none. `claim_value_added` and `claim_value_removed` are new kinds for `can_change_access` in its `tests/live_access.rs`: neither can. Part 7 has no new way in which a session ends or a membership changes. Whoever merges second adds the two JavaScript sizes up: 920 bytes are left here.
- The steps of a sign-in for Rust tests are in `tests/common/provider_sign_in.rs`; `FakeOpenIdProvider::give_token` sets the ID token for every code. A session token must not come from a function with `password` in its name: CodeQL takes it for a password that is hashed with SHA-256.
- Migration 0020 changed in part 4 (`signed_in_again_at`, `purpose`): a database made from this branch before has to be made anew.
- Decisions: D1 to D54.
- Files: `apps/web/src/lib/features/accounts/` (`login-page.svelte`, `login-start-page.svelte`, `account-page.svelte`, moved from the route, `account-start-page.svelte`, `account-provider-state.svelte.ts`, `account-draft.ts`, `provider-connection.svelte`, `provider-button.svelte`, `sign-in-again.svelte`, `delete-account-dialog.svelte`, `load-sign-in-pages.ts`), `apps/web/src/lib/features/teams/` (`invitation-page.svelte`, `invitation-state.svelte.ts`, `team-settings.svelte`, `team-settings-state.svelte.ts`), `apps/web/src/lib/server-api/provider-client.ts`, `apps/web/src/lib/i18n/provider-sign-in-messages.ts`, `apps/web/src/lib/features/design-preview/` (`preview-sign-in.svelte`, `preview-sign-in.ts`), `crates/dbtablesketch-server/src/features/instance/` (`dto.rs`, `handlers.rs`).
- Open questions: none.
