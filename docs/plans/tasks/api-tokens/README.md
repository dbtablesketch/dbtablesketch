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
- [ ] Part 3 The door
- [ ] Part 4 The list, and whose it is
- [ ] Part 5 Tokens that end
- [ ] Part 6 The admin's switch
- [ ] Part 7 The description
- [ ] Part 8 The page of one's own tokens
- [ ] Part 9 The team's page, and ready

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/api-tokens`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): the extractor `TokenBearer` is the only way a `/v1` handler gets a person, and it does not know cookies; `CurrentUser` does not know tokens. Reason: neither can open the other's door by a mistake in one place.
- D3 (2026-12-29, adviser): the routes of `/v1` are built with `RuledRouter` from a table of their own, whose rows are T1 to T6 with the scope each needs. Reason: AP-01.3, AP-01.4 and AP-11.2 walk through one list, and a route without a row stops the server.
- D4 (2026-12-29, adviser): the place of a token is judged in the same query as the person's level. Reason: a diagram of another place and one that does not exist must take the same way to the same 404.
- D5 (2026-12-29, adviser): `last_used_at` is written behind the answer and only when the stored one is older than 5 minutes; a failure is logged and changes no answer. Reason: reading must not wait for a write, and SQLite has one writer.
- D6 (2026-12-29, adviser): a cursor holds the time and id of the last diagram, written as the lists of `/api` write theirs, without a signature. Reason: it says nothing the person did not get, and each page is judged anew (AP-02.4).
- D7 (2026-12-29, adviser): expired tokens are deleted after 30 days by the daily clean-up of the audit log's kind, not when a page is opened. Reason: a read must write nothing.

## Handoff

- Done: parts 1 and 2. Part 2 made `GET` and `POST /api/account/tokens`, `DELETE /api/account/tokens/{token_id}`, `GET /api/teams/{team_id}/tokens` and `DELETE .../{token_id}` (row B5 in `TEAM_ROUTE_RULES`), all described in `docs/plans/09-core-interface.md`. Making and revoking writes its event in the transaction of the change: `api_token_created` and `api_token_revoked` in a team's log, `account_api_token_created` and `account_api_token_revoked` in the instance's, each with the name, scope, expiry and the token's person. Making one sends the notice `AccountChange::ApiTokenCreated`.
- CI of part 1: all 62 checks of `aa1546b8` passed, its tests on SQLite and PostgreSQL among them.
- CI of part 2: its commit was pushed without waiting, and no test of it has run yet: `tests/api_tokens.rs` and `tests/api_token_secrets.rs` (new), what changed in `api_token_store.rs` and in the tests that walk the routes and kinds (`audit_events_of_teams`, `team_route_roles`, `live_access`, `audit_secrets`, `embed_tokens`, `guests`, `guards`), the unit tests of `audit/event.rs` and `audit/kind.rs`, and `describe-audit-event.test.ts`. `cargo clippy --all-targets`, `cargo fmt --check`, Prettier and ESLint on the changed files passed; the type check only misses the built WASM modules of `apps/web` (`bun run build:wasm` there makes them; part 8 needs them). Part 3 reads the check runs first.
- Checked by the adviser on the tick, the push and the files of `0847c17e`; the adviser reads its code while part 3 runs and sends what is found into the tab.
- Left: parts 3 to 9.
- For part 3: `find_api_token` finds an expired token too and answers its person, `has_password` and `last_sign_in_at`; the caller judges expiry. The service to extend is `ApiTokenService` (`features/api_tokens/service.rs`). `tests/api_token_secrets.rs` uses a token through the store and on `/api/diagrams`, since no route takes one yet: send it to `/v1` there too.
- For part 5: `note_api_token_use` always writes, so the 5 minutes are the caller's. `delete_api_tokens_expired_by` takes the time itself (now less 30 days). Deleting an expired token writes no event so far, and neither does ending one with its membership or account, whose own event tells of it.
- For parts 8 and 9: a list has `team_id` and not the team's name (`GET /api/teams` has it); a team's list also has `person` as `{ id, name }`. The field codes are `name_required`, `name_too_long`, `team_id_invalid`, `scope_invalid` and `expiry_invalid`. The audit pages have their sentences and preview events. `CHANGELOG.md` has no line yet, since nobody can reach any of this before the page: part 8 writes it.
- Decisions: D1 to D7.
- Files: `crates/dbtablesketch-server/src/features/api_tokens/`, `crates/dbtablesketch-server/src/infrastructure/db/api_token_sql.rs`, `sqlite/api_tokens.rs` and `postgres/api_tokens.rs` beside it, `migrations/*/0024_api_tokens.sql`, `apps/web/src/lib/features/audit/describe-audit-event.ts`.
- Open questions: none.
