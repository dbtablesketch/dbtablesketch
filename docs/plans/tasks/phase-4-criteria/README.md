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
- [x] Part 2 Proposals
- [x] Part 3 MCP, links and the site
- [x] Part 4 The assistant
- [x] Part 5 Stable release
- [ ] Part 6 Order and checks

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

## Handoff

- Done: parts 1 to 5. Part 5 wrote NV-10, NV-12 (`acceptance/01-canvas-editor.md`), DM-12, PG-18, PG-19 (`02-diagrams-and-storage.md`), EX-13, EX-14 (`03-import-export.md`), WS-04 and DR-08 (`08-distribution-website.md`): 9 features, 60 criteria, with their rows in the status table (330 features, 1385 criteria). WS-03.4 says now how it is proved. D33, with a line in D20 and D23, the lock in row A3 of D24, and D32 changed so that no release waits for the look at a real provider (`04-decisions.md`); Before 1.0.0 in `08-releases.md`, with what CI checks apart from what only a person can; the inventory, Phase 4b and Phase 5 of `03-feature-scope.md`; `settings.locked` (`06-data-model.md`); `merge.review`, `merge.apply` and `diagram.lock` (`09-core-interface.md`); `/tour` and saving (`11-ui-architecture.md`); versioned builds (`07-site.md`).
- Checked by the adviser on D33, the list before 1.0.0 and the criteria of the stable release read, nothing to change
- Left: part 6.
- For part 6: to build, AP-01 comes first (its page needs the design preview), then AP-09 to AP-11 with AP-02 to AP-05, then AP-06, which adds the SQL parser to the server (image budget SV-02.9). AL-03 comes before AP-08.3 and AP-07; the proposals need AP-01 and AP-04 and the preview's panel and review first; VH-07 is built with PR-04. RT-05.5 and RT-07.6 are the pattern for PR-04.4. MCP comes after AP-06 and AP-07 (MC-03.6 and MC-04 need both), MC-01 first (`rmcp`, image budget again); MC-05.3 and AL-01's page need the preview. AL-01 and AL-02's link part need only AL-03 and no server; WS-08 needs AP-11, MC-07, MC-05.3 and the release workflow, and its pages appear with the first release after that.
- For part 6, the assistant: it needs AL-03, PR-01's check and ids, PR-03's review, and `get_schema`'s text with ids (MC-03.2, MC-03.3, MC-07.5, MC-07.6), but no token and no `/mcp` route. AI-10 needs of these only AL-03, PR-03's review and the ids, no server feature, so it can come first, with `patch.apply` on a diagram that has objects (AI-07.3, AI-08). Then the port, both adapters and the settings (AI-01.1 to AI-01.4, AI-11), then the panel with AI-06, AI-07 and AI-09, then AI-02, AI-03 and AI-05, and AI-04 last (cards, badges, `naming.count`). The preview needs the settings section, the panel with its cards and AI-10's dialog first. SV-11 is the pattern for the key and the environment, DS-10 for showing text.
- For part 6, milestone 1.0.0: DM-12 comes first, as it changes the file format and is asked by PG-19.8, PR-04 and AI-07 (DM-12.7 needs the proposals and the assistant built). PG-19 needs only `diff` and the recorder of today. EX-13 and EX-14 share the packing of PG-07 and one reader, and EX-14.3's `/next/app/` needs WS-04; EX-11.1's list and its test get the HTML file. NV-12 needs WS-04 for its addresses, PG-18.2 needs NV-12, PG-18.1 the beta's own path of WS-04. NV-10 is the last feature, after everything it shows. DR-08.1 to DR-08.3 can be built at any time and are worth having before the next beta; DR-08.4 to DR-08.6 and the docs of WS-03.4 come at the end. PG-18, PG-19 and DM-12 all touch the storage controller, so they do not run side by side. The preview needs first: the lock's menu items and icon, the merge dialog, the option of EX-13, the HTML format, the tour.
- For part 6, to read against each other: DM-12.7 with PR-04 and AI-07 (none of them names the lock), PG-19.8 with PG-09.7, and WS-08's Later line on the beta's reference with WS-04.
- For the adviser: NV-12 and DR-08 are new features and WS-04 changes its milestone, so the roadmap sync after the merge makes two issues and moves one. What the owner may want to look at: EX-13 is off for private diagrams on a server, where D20 said on by default.
- Decisions: D1 to D11.
- Files: the ones under Done.
- CI: open, and it needs the merge of develop first. The pull request conflicts with develop in `docs/plans/acceptance/README.md` alone (the status table and its counts, changed by the fold of `presence`), so GitHub started only 3 check runs for this part's commit `1b4adbe3`. The merge was left to part 6, as part 5's file says: it begins with `git fetch && git merge origin/develop -m "chore:[#1247] merge develop into docs/phase-4-criteria"`, keeps both sides' rows, and corrects the counts by `bun scripts/acceptance.ts`. No commit of the branch has been seen fully green yet: `16cf6338` had 27 passed, 1 neutral, none failed and 10 still open when it was replaced. The local checks (acceptance, roadmap, em-dash, links) pass. No test was written or run.
- Unverified: what the merge adds to `core.wasm`, whether each system opens files by an ending of two parts (`.dbts.json`), how Safari treats a `file://` page that goes to the app (all D33); what the `digest` hash adds to `core.wasm` (D30, PR-05); what `rmcp` adds to the image, whether the patch contract fits in 48,000 characters, at what length chat apps cut links, and Cursor's name, whose docs now say Grok Build (all D31); how long the assistant's instructions with the contract are, and whether local models of a usual size manage the patch format (D32).
- Open questions: none.
