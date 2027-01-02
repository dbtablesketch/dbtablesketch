# phase-4-criteria Acceptance criteria up to 1.0.0 (#1247)

Milestone 0.5.0 is Phase 4 of `docs/plans/03-feature-scope.md` (REST API, MCP server, proposals, AI assistant, AI links) and milestone 1.0.0 its Phase 4b (the stable release). Nothing of them is built before its acceptance criteria are written; this task writes them, decides what they need decided and orders the building.

It is done as Phase 3's were (`docs/plans/archive/phase-3-criteria/`).

The work is six parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue phase-4-criteria part N from docs/plans/archive/phase-4-criteria/README.md.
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
- [x] Part 2 Proposals
- [x] Part 3 MCP, links and the site
- [x] Part 4 The assistant
- [x] Part 5 Stable release
- [x] Part 6 Order and checks

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `docs/phase-4-criteria`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): the REST API comes first, then proposals, then MCP, then the assistant. Reason: MCP and the assistant use the same reads and the same proposals, and `10-architecture.md` shares code only when two of them serve one use case.
- D3 (2026-12-28, adviser): the inventory is a wish list of 2026-11: where it no longer fits what was built since (levels, places, live editing, invitations), the criteria follow what was built and the inventory is changed. Reason: D24 to D27 are newer.
- D4 (2026-12-28, adviser): a change by an agent goes through the same operations, checks and rights as a person's, and nothing an outside text says is ever run or applied without a person. Reason: a schema's names and comments can hold instructions for a model.
- D5 (2026-12-28, part 1): the REST API is D29 in `04-decisions.md`: a second door at `/v1`, tokens for one place each, no 202, `Idempotency-Key`, no rate limit until the admin sets one, no CORS, and an OpenAPI 3.1 file written by hand in place of `utoipa`. Reason: each is given there.
- D6 (2026-12-28, part 1): the API says `dialect` with the document's values (`postgresql`, `sqlserver`), not the links' `driver` (`pgsql`, `sqlsrv`). Reason: one spelling within the API and its documents.
- D7 (2026-12-28, part 2): proposals are D30 in `04-decisions.md`: one patch format by id, comment sends through a token and edit applies in a session, all or nothing on the diagram as it is now, refused when it is not what the person saw, a version always tagged first, no mail. Reason: each is given there.
- D8 (2026-12-28, part 3): MCP, the prompts and the reference pages are D31 in `04-decisions.md`: no sessions, the official Rust SDK, D29's tokens and no OAuth before 1.0.0, eight tools, the tool without sign-in off by default, one count of requests for `/v1` and `/mcp`, prompts as a page of the app, and reference pages made from the shown release's files. Reason: each is given there.
- D9 (2026-12-28, part 4): the assistant is D32 in `04-decisions.md`: one provider set by the admin, no chat in static mode, Chat Completions and the Messages API behind one port, tools and not structured output, a proposal's operations and no others, applied by a person as one own undo step, the chat only in the browser. Reason: each is given there.
- D10 (2026-12-28, part 5): what is left before 1.0.0 is D33 in `04-decisions.md`: the installed app and merging in static mode only, a lock in the document that edit may open, a diagram in an image on by default but for private ones on a server, a tour on a copy that is never stored, and no release that waits for a person's check. Reason: each is given there.
- D11 (2026-12-28, part 5): three IDs more than the part named. NV-12 has what was left of NV-08, since CI refuses an accepted feature with an open criterion. WS-04 moves from Phase 5 to Phase 4b, since the site's `/app/` and `/docs/` are built from `develop` and would show unreleased code after 1.0.0. DR-08 is what the release itself proves.
- D12 (2026-12-28, part 6): the building order and what was changed while reading the criteria as one are D34 in `04-decisions.md`: the review of a patch is a task of its own before proposals and assistant, the assistant does not wait for the API or MCP (D2 was the order of writing), and #1245 is PF-04, a feature of its own. Reason: each is given there.

## Handoff

- Done: all six parts. Part 6 merged develop in (the fold of `presence`), read all new criteria as one, and wrote Building order of Phase 4 and Phase 4b in `03-feature-scope.md`: 22 tasks in two lanes, 14 for 0.5.0 and 8 for 1.0.0, with what each needs, what is measured first and which criteria are ticked later than their task. A script found each of the 285 criteria in it exactly once. New: PF-04 with 4 criteria (`acceptance/07-platform.md`, for #1245) and D34. Now 331 features and 1389 criteria.
- Changed in the criteria: AP-06.6 (a deleted first diagram), DM-12.7 (no patch locks or unlocks), PG-19's introduction and PG-19.8, EX-14.3 and WS-04.3 (betas up to 1.0.0 have no `/next/`), WS-04.1 (`/next/download/`; `/api/` and `/mcp/` only at the root), WS-08's Later line, DR-08.3 (Prepare release writes the sample file), and point 3 of the Definition of Done. D24's matrices needed no new row.
- Left: nothing in this plan. The adviser merges, and folds.
- What the owner may want to change, the most important first. Nothing waits for an answer; each has the choice that was made:
  1. API tokens, MCP and the assistant never change a diagram by themselves: they send or suggest, and a person applies it after seeing every change (D29, D30, D32).
  2. The assistant is on servers only, with one provider the admin sets up, off until then. Static mode has Take to your AI instead: copy the schema into any chat and paste its answer back (D32).
  3. A PNG or SVG holds the diagram by default, but not for a private diagram on a server, where D20 said by default everywhere: a posted picture would carry comments and sample rows (EX-13).
  4. ChatGPT cannot connect to a server before 1.0.0, since it takes no token and wants a sign-in with OAuth. Claude Code, Codex, Cursor and VS Code can (D31).
  5. The lock guards against slips only: whoever may edit may unlock (DM-12).
  6. From 1.0.0 on `/app/` and `/docs/` show the stable release and the newest work moves to `/next/` (WS-04).
  7. The design preview is in no published build from 1.0.0 on; `bun run dev` keeps it (DR-08.6).
  8. No release waits for a person's look at real answers of an AI provider or at the installed app on a real desktop (D33).
  9. Installing the app and starting it offline is static mode only (PG-18), and so is merging changes made elsewhere (PG-19).
  10. API tokens end after at most 2 years, 90 days being chosen first (AP-01).
- For the adviser: the fold of `discussions-panel` (#1237) had not reached develop at this part's push. When it does before the merge, it changes the status line of `acceptance/README.md` again: keep both sides and take the counts `bun scripts/acceptance.ts` names. The roadmap sync after the merge makes issues for NV-12, DR-08 and PF-04 and moves WS-04 to 1.0.0; #1245 can be closed as PF-04's, or linked to it. Next to start: `patch-contract-and-prompts` (A1) beside `discussion-badges`. `large-diagram-pictures` (B1) needs nothing either. No beta between the merges of `proposals-server` and `proposals-panel`.
- Decisions: D1 to D12.
- Files: `docs/plans/03-feature-scope.md`, `04-decisions.md` (D34), `acceptance/`, `02-feature-inventory.md` (PF-04), `07-site.md`, `08-releases.md`.
- For the tasks that build them: planned requests of the core stand in `09-core-interface.md`, Planned requests, and the planned `settings.locked` under its table in `06-data-model.md`. Tests compare the tables there with the protocol and the file format (CR-01.1, CR-06.1), so the task that builds one adds its row in the same commit as the code. CI failed on this once, on `99491729`; its cause was in parts 2, 4 and 5, whose runs had never finished.
- CI: the state on the head commit is in the pull request; it was marked ready only after every check had passed. No commit before this part's was seen fully green, since each push replaced the run before it. No test was written: this plan changes docs only.
- Unverified: what stands under What is unknown in the building order is measured in each task's first part. Beside it: at what length chat apps cut links and Cursor's name (D31), whether each system opens files by an ending of two parts (D33), and whether local models of a usual size manage the patch format (D32).
- Open questions: none.
