# api-tokens API tokens and the first routes of /v1 (#205)

Task A2 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D29). A person makes a token for one place, and a program with it lists the diagrams there and reads what one of them is, at `/v1`. It is the door that `api-reading`, `api-creating`, proposals and MCP go through later, so what answers, refuses and is described here holds for all of them.

The work is nine parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue api-tokens part N from docs/plans/tasks/api-tokens/README.md.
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
| Worktree | `worktrees/api-tokens` | 2026-12-29 |
| Branch | `feat/api-tokens` from `origin/develop` at `7e36baa1`; each part pulls it first | 2026-12-29 |
| Commits | `<type>:[#205] summary` | 2026-12-29 |
| Pull request | #1310 (draft; part 9 marks it ready) | 2026-12-29 |
| CI | every part | 2026-12-29 |
| Issues | #205 (AP-01), with #206 (AP-02), #207 (AP-03), #213 (AP-09), #214 (AP-10) and #215 (AP-11); part sub-issues #1301 to #1309 (label `part`) | 2026-12-29 |
| Criteria | AP-01.1 to AP-01.8, AP-02.1 to AP-02.4, AP-03.1 to AP-03.3, AP-09.1 to AP-09.5, AP-10.8, AP-11.1 and AP-11.2; what names `/mcp` (AP-01.5, AP-10.8) or a route of a later task (T2's schema, T3 to T6) is built for the routes that exist and ticked after the task that adds the rest (tests name them; the adviser ticks them at the fold) | 2026-12-29 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/api-tokens`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#205] merge develop into feat/api-tokens"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/api-tokens/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- `/v1` has its own routes, answers and extractor and calls the services `/api` calls: no rule about a diagram is written a second time.
- A token, its hash and the `Authorization` header are in no log line, audit event, mail, error or `Debug` output.
- No page, text or doc says that schemas can be read, diagrams made or agents connected yet: only what works after this task. `docs/wiki/` stays as it is.
- The design preview gets each page first, from the same components, which take props and know no request.
- A new Rust test file is named in `scripts/ci/server-tests-on-both-databases.ts`; a new route has its row in a table of rights, its audit kinds and, below `/v1`, its place in the OpenAPI document.
- Other tasks run beside this one: leave `features/discussions/`, `features/live/`, `features/canvas/` and the discussions of the app alone. A migration takes the next free number when it is merged, so look at develop again before the last part.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-stored-tokens.md` | opus | #1301 | Tokens in both databases: made, found, listed, revoked, and gone with what they hang on (the store's half of AP-01.2 and AP-01.6) |
| 2 | `part-02-making-and-revoking.md` | opus | #1302 | One's own tokens and a team's over `/api`, with audit events and the notice (AP-01.1, AP-01.2, AP-01.7) |
| 3 | `part-03-the-door.md` | opus | #1303 | `/v1` with its extractor, its table, its errors and its first route, one diagram (AP-01.3, AP-03, AP-09) |
| 4 | `part-04-the-list-and-rights.md` | opus | #1304 | The diagrams of the token's place in stable pages, and every wrong right refused (AP-01.4, AP-01.5, AP-02) |
| 5 | `part-05-tokens-that-end.md` | opus | #1305 | Expiry, last use, the clean-up, and the 30 days of accounts without a password (AP-01.6) |
| 6 | `part-06-the-admins-switch.md` | opus | #1306 | `api_open` on the server and in the instance settings (AP-10.8) |
| 7 | `part-07-the-description.md` | opus | #1307 | `openapi/v1.json`, checked against the router and the published schema (AP-11.1, AP-11.2) |
| 8 | `part-08-ones-own-tokens-page.md` | opus | #1308 | `/settings/tokens`, first in the design preview (AP-01.8) |
| 9 | `part-09-team-page-and-ready.md` | opus | #1309 | `/settings/teams/<team id>/tokens`, the whole way tested, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-29.
- [x] Part 1 Stored tokens (2026-12-29; its tests run in CI, still open when the part ended)
- [x] Part 2 Making and revoking (2026-12-29; its tests run in CI, still open when the part ended)
- [x] Part 3 The door (2026-12-29; its tests run in CI, still open when the part ended)
- [x] Part 4 The list, and whose it is (2026-12-29; its tests run in CI, still open when the part ended)
- [x] Part 5 Tokens that end (2026-12-29; its tests run in CI, still open when the part ended)
- [x] Part 6 The admin's switch (2026-12-29; its tests run in CI, still open when the part ended)
- [x] Part 7 The description (2026-12-29; its tests run in CI, still open when the part ended)
- [x] Part 8 The page of one's own tokens (2026-12-29; its tests run in CI, still open when the part ended)
- [ ] Part 9 The team's page, and ready

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/api-tokens`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): the extractor `TokenBearer` is the only way a `/v1` handler gets a person, and it does not know cookies; `CurrentUser` does not know tokens. Reason: neither can open the other's door by a mistake in one place.
- D3 (2026-12-29, adviser): the routes of `/v1` are built with `RuledRouter` from a table of their own, whose rows are T1 to T6 with the scope each needs. Reason: AP-01.3, AP-01.4 and AP-11.2 walk through one list, and a route without a row stops the server.
- D4 (2026-12-29, adviser): the place of a token is judged in the same query as the person's level. Reason: a diagram of another place and one that does not exist must take the same way to the same 404.
- D5 (2026-12-29, adviser): `last_used_at` is written behind the answer and only when the stored one is older than 5 minutes; a failure is logged and changes no answer. Reason: reading must not wait for a write, and SQLite has one writer.
- D6 (2026-12-29, adviser): a cursor holds the time and id of the last diagram, written as the lists of `/api` write theirs, without a signature. Reason: it says nothing the person did not get, and each page is judged anew (AP-02.4).
- D7 (2026-12-29, adviser): expired tokens are deleted after 30 days by the daily clean-up of the audit log's kind, not when a page is opened. Reason: a read must write nothing.
- D8 (2026-12-29, part 4): a cursor of `/v1` is D6's time and id in base64url, and one that reads back to another text is refused. Reason: a diagram's id may be any text, so it would not go into an address as it is.
- D9 (2026-12-29, part 5): a person who never signed in counts as one whose last sign-in is too long ago, and a sign-in again at the provider for one action (TM-08.9) is no last sign-in. Reason: the time is `users.last_sign_in_at`, which every start of a session writes, and a session from the provider ends within 30 days anyway.
- D10 (2026-12-29, part 8): `GET` and `PATCH /api/account` say `api_open` beside `user`, and the page reads it there. Reason: only admins read the instance settings, SV-05.7 keeps it out of `/api/instance/public`, and the lists of tokens stay plain lists.

## Handoff

- Done: parts 1 to 8. Part 8: `/settings/tokens` lists one's tokens, makes one and revokes one, with "API tokens" in the settings navigation of the server build. The design preview has it at `/design-preview/tokens`, with the states `list`, `empty`, `closed`, `failed`, `new`, `new-refused`, `new-sign-in-again`, `made` and `revoke`, from the same components.
- What there is in `apps/web/src/lib/features/api-tokens/`: `own-api-tokens-start-page.svelte` (requests), `own-api-tokens.svelte` (the page, props only), `api-token-list.svelte`, `new-api-token-dialog.svelte`, `issued-api-token.svelte`, `revoke-api-token-dialog.svelte`, the states `ApiTokensState` and `NewApiTokenState`, `api-token-draft.ts` and `load-api-token-pages.ts`. The texts are in `lib/i18n/api-token-messages.ts`, the requests in `lib/server-api/api-tokens-client.ts`.
- For part 9: `ApiTokenList` takes the tokens, `placeNameOf`, `isExpired` and `onRevoke`. A team's list needs the person's name where the own one has the place, and its texts for somebody else's token. `ApiTokensState` also reads the teams and `readIsApiOpen`; `ApiTokensClient` has no team requests yet (`GET /api/teams/{team_id}/tokens` with `person` as `{ id, name }`, and `DELETE` on one). The changelog line names only one's own page, so part 9 adds the team's.
- The token's text is in `NewApiTokenState.issuedText` alone and gone when the dialog closes; a click beside the dialog does not close it while the token shows. What was typed is kept over the sign-in at the provider in the session storage, without the password. `TabDraftKeeper` (`features/accounts/tab-draft-keeper.ts`) now does that for this page and for the account page, whose `AccountDraftKeeper` extends it.
- The page says that Read and write does the same as Read for now, since no route of `/v1` writes yet: `api-creating` changes that hint (`scopeHints`).
- CI of part 7 (`0ed17ad4`): nothing had failed when part 8 was pushed, but the server tests on PostgreSQL, `rust`, `server e2e` and the e2e shards were still running, and the push cancels them. So part 7's tests count as not run until they have passed on part 8's commit: `tests/openapi_document.rs`, the unit test `ap_01_3_a_route_that_needs_a_token_is_not_open_to_everybody`, `v1_closed.rs`, `v1_diagram.rs`, `v1_door.rs`, `v1_errors.rs`, `v1_rights.rs`, `v1_list.rs` and `api_tokens_ending.rs`.
- CI of part 8: pushed without waiting. Not run yet: `tests/server/settings-tokens.spec.ts`, `tests/e2e/tokens-preview.spec.ts` (it has the test that the static build has no such page), the unit tests `api-tokens-client.test.ts`, `api-tokens-state.svelte.test.ts`, `new-api-token-state.svelte.test.ts`, `api-token-draft.test.ts` and the unchanged `account-draft.test.ts` over the new keeper, `ap_10_8_everybody_signed_in_learns_whether_the_api_is_open` in `v1_closed.rs`, and the changed `guards.rs`. Nobody has looked at the page in a browser yet. `cargo clippy --all-targets`, `cargo fmt`, Prettier and ESLint passed; the type check of `apps/web` found only the five WASM modules that are not built in this worktree (`src/lib/core/wasm-modules/`).
- Sizes: the last measured total was 1,053,202 bytes of 1,160,000 (`6729ef26`); no budget changed.
- Develop was not merged in; the adviser says when.
- Checked by the adviser on the commit ca1bf3c2 and its files; its CI was still open.
- Left: part 9.
- For every later Rust test: `SharingServer::send_request` waits until the use of a token is stored, so a comparison of the tables needs one request with the token before it (as `assert_library_is_missing` in `v1_rights.rs`). A test that calls `answer_of` itself calls `settle_api_token_uses`. The tests that walk through the routes with a token take them from `routes_with_token()`, and `v1_get` checks each answer against the document. Name no value `secret`, `password` or `token` that a test prints (CodeQL).
- A new route of `/v1` needs its line in `V1_ROUTE_RULES` and its description in `openapi/v1.json`, with the scope in `security` as `[{ "apiToken": ["read"] }]`. `insufficient_scope` is not in the document, since no route needs `read_write` yet. `JsonBody` (`features/api/json_body.rs`, AP-09.3) reads bodies for the routes of later tasks; no route uses it so far.
- A token rests (403 `sign_in_again`) while its person cannot sign in with a password and last signed in more than 30 days ago; no list says so. `last_used_at` is stored behind the answer, at most every 5 minutes; an expired token is deleted after 30 days. Making, listing and revoking tokens at `/api` go on while the API is closed.
- Decisions: D1 to D10.
- Files: beside those above `crates/dbtablesketch-server/src/features/api/`, `openapi/v1.json`, `features/bearer.rs`, `features/api_tokens/` and `features/accounts/{dto,handlers}.rs`, `migrations/*/0024_api_tokens.sql`, `tests/common/v1_requests.rs`, `tests/common/openapi_answers.rs`.
- Open questions: none.
