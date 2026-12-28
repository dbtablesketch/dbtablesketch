# phase-4-criteria Acceptance criteria up to 1.0.0 (#1247)

Milestone 0.5.0 is Phase 4 of `docs/plans/03-feature-scope.md` (REST API, MCP server, proposals, AI assistant, AI links) and milestone 1.0.0 its Phase 4b (the stable release). Nothing of them is built before its acceptance criteria are written; this task writes them, decides what they need decided and orders the building.

It is done as Phase 3's were (`docs/plans/archive/phase-3-criteria/`).

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue phase-4-criteria part N from docs/plans/tasks/phase-4-criteria/README.md.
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
| Worktree | `worktrees/phase-4-criteria` | 2026-12-28 |
| Branch | `docs/phase-4-criteria` from `origin/develop` at `fcb06eaa`; each part pulls it first | 2026-12-28 |
| Commits | `<type>:[#1247] summary` | 2026-12-28 |
| Pull request | #1254 (draft; part 6 marks it ready) | 2026-12-28 |
| CI | every part | 2026-12-28 |
| Issues | #1247 (planning); part sub-issues #1248 to #1253 (label `part`) | 2026-12-28 |
| Criteria | none ticked: this task writes criteria (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `docs/phase-4-criteria`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1247] merge develop into docs/phase-4-criteria"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/phase-4-criteria/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- This task changes docs only: nothing in `apps/`, `website/`, `crates/` or `packages/`, no CHANGELOG line, and `docs/wiki/` stays as it is.
- Criteria follow `docs/plans/acceptance/README.md`: numbered, one behavior each, and something a test in CI can check (a status code, a file, a count, a message), not a feeling. About 3 to 8 for a feature. A security rule names who is refused and with which code.
- Accepted features get no new criterion; what changes for them stands under the new feature. What is not built now gets one line: `Later: <what> (<phase>, <feature ID>).`
- Every feature is free for everyone, without tiers; optional limits are the admin's settings, off by default. Each feature says whether static mode has it.
- The owner wants no questions: take the option you recommend, write it into Decisions with its reason and into `docs/plans/04-decisions.md` under the next free number, and go on.
- Look facts of libraries, protocols and providers up in their own documentation of today, name the source, and mark what stays unverified as (verify). Licenses must fit AGPL-3.0.
- Docs name no other diagram product. AI tools are named only where a feature works with them (setup steps, providers).
- Before each commit run `bun scripts/acceptance.ts`, `bun scripts/roadmap/plan.ts --check`, `bun scripts/ci/no-em-dash.ts` and `bun scripts/ci/links.ts`; the status table and its counts change with the criteria.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-rest-api.md` | opus | #1248 | Criteria for AP-01 to AP-06 and AP-08 to AP-11 |
| 2 | `part-02-proposals.md` | opus | #1249 | Criteria for PR-01 to PR-07, VH-07, AP-07 and AL-03 |
| 3 | `part-03-mcp-and-links.md` | opus | #1250 | Criteria for MC-01 to MC-07, AL-01, AL-02 and WS-08 |
| 4 | `part-04-assistant.md` | opus | #1251 | Criteria for AI-01 to AI-11 |
| 5 | `part-05-stable-release.md` | opus | #1252 | Criteria for NV-10, PG-18, PG-19, DM-12, EX-13, EX-14 and NV-08's help docs search |
| 6 | `part-06-order-and-checks.md` | opus | #1253 | The building order as tasks, the status table and the pull request ready |

## Status

- [x] Plan drafted 2026-12-28.
- [x] Part 1 REST API
- [ ] Part 2 Proposals
- [ ] Part 3 MCP, links and the site
- [ ] Part 4 The assistant
- [ ] Part 5 Stable release
- [ ] Part 6 Order and checks

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `docs/phase-4-criteria`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): the REST API comes first, then proposals, then MCP, then the assistant. Reason: MCP and the assistant use the same reads and the same proposals, and `10-architecture.md` shares code only when two of them serve one use case.
- D3 (2026-12-28, adviser): the inventory is a wish list of 2026-11: where it no longer fits what was built since (levels, places, live editing, invitations), the criteria follow what was built and the inventory is changed. Reason: D24 to D27 are newer.
- D4 (2026-12-28, adviser): a change by an agent goes through the same operations, checks and rights as a person's, and nothing an outside text says is ever run or applied without a person. Reason: a schema's names and comments can hold instructions for a model.
- D5 (2026-12-28, part 1): the REST API is D29 in `04-decisions.md`: a second door at `/v1`, tokens for one place each, no 202, `Idempotency-Key`, no rate limit until the admin sets one, no CORS, and an OpenAPI 3.1 file written by hand in place of `utoipa`. Reason: each is given there.
- D6 (2026-12-28, part 1): the API says `dialect` with the document's values (`postgresql`, `sqlserver`), not the links' `driver` (`pgsql`, `sqlsrv`). Reason: one spelling within the API and its documents.

## Handoff

- Done: part 1. `acceptance/06-ai-api.md` is new with AP-01 to AP-06 and AP-08 to AP-11 (10 features, 49 criteria) and their rows in the status table (290 features, 1154 criteria). D29 and the rows T1 to T4, C3 and an addition to B5 in D24 (`04-decisions.md`); `api_tokens` and `api_idempotency_keys` (`06-data-model.md`); `/settings/tokens` (`11-ui-architecture.md`); the folders `api_tokens/` and `api/` (`10-architecture.md`); section 25 of the inventory rewritten.
- Checked by the adviser on every criterion of the REST API, D29 and the rows T1 to T4 read, nothing to change
- Left: parts 2 to 6.
- For part 2: AP-07 goes into `06-ai-api.md` between AP-06 and AP-08, with a row in the status table and one for its routes in D24 (T5 on; the two routes are not in T1 to T4 yet). AP-01.3 and AP-01.4 name "T1 to T4" and grow with it, as does the file's introduction. A proposal finds its objects by the `id` that AP-04.1 gives beside each name; Markdown (EX-10) has no ids. AP-06.1 takes a `patch` as PG-04.3 defines it, and AP-08.3 answers AL-03's file. A `read_write` token may only create so far; which level a proposal needs is part 2's to say. `forbidden` (403) for a level that is too low is in D29 but has no route yet.
- For part 3: MC-06 can share AP-10.3's setting and counts; MCP has no `Idempotency-Key`, so say what a `create_diagram` sent twice does. `driver` in the inventory's MCP section is `dialect` by D6. AP-11.1's file is the source of WS-08's reference page.
- For part 6: to build, AP-01 comes first (its page needs the design preview), then AP-09 to AP-11 with AP-02 to AP-05, then AP-06, which adds the SQL parser to the server (image budget SV-02.9). AP-08.3 waits for AL-03.
- Decisions: D1 to D6.
- Files: the ones under Done.
- CI: when part 1 ended, the starting commit `66e02445` had 13 checks finished without a failure and the rest still queued, and this part's push replaces that run. So no commit of the branch has been seen green yet: part 2 reads the check runs of this part's commit first. No test was written or run.
- Open questions: none.
