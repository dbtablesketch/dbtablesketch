# steady-speed Speed tests that fail only for a reason (#1485)

On 2026-12-31 three of 15 `performance` jobs failed, each on another test and on commits that had nothing to do with it: PF-01.5 while presenting (54 ms of 50), PR-03.7 (96 ms) and AI-03.4 (156 ms). The processor alone does not explain it. Every pull request and every merge meets this job, so each miss costs a run of all of CI. This task finds what the misses are made of, makes the app do less there, and changes no limit.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue steady-speed part N from docs/plans/tasks/steady-speed/README.md.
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
| Worktree | `worktrees/steady-speed` | 2027-01-01 |
| Branch | `feat/steady-speed` from `origin/develop` at `5ef705f8`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#1485] summary` | 2027-01-01 |
| Pull request | #1503 (draft; part 4 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | feature issue #1485; part sub-issues #1499 to #1502 (label `part`) | 2027-01-01 |
| Criteria | AI-03.4, PR-03.7, PF-01.5 (ticked already; they stay so, and hold with room) (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `feat/steady-speed`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1485] merge develop into feat/steady-speed"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/steady-speed/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The limits in `performance-budgets.json`, the number of attempts, the size of what is measured and the criteria stay as they are; they are the owner's. A test is never made to pass by measuring less.
- Say in Handoff what was measured and what is only thought. One run proves nothing here: a claim names how many runs it stands on, and on which processors.
- What people see stays the same: the look of an answer, of a review and of the canvas, and the design preview (CV-19). The pixel comparisons and `assistant-long-answers.spec.ts` hold it.
- Traces and logs: `gh api --allow-escape-sequences repos/shibbirweb/dbtablesketch/actions/jobs/<id>/logs > file`; the artifact `performance-results` is kept for a day. The adviser's saved logs are `~/prefetch/dbtablesketch/adviser/perf-*.txt`: with a miss `perf-1431-3.txt`, `perf-1490.txt`, `perf-1493.txt`, `perf-1498.txt`, passed `perf-ok-*.txt`.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-name-the-cause.md` | opus | #1499 | Each counted attempt logs its garbage collections and the machine's speed; a temporary job samples the three tests on many runners |
| 2 | `part-02-a-long-answer.md` | opus | #1500 | AI-03.4's text of 128,000 tokens without a long collection |
| 3 | `part-03-a-followed-review.md` | opus | #1501 | PR-03.7 with room, by reading and copying less of a large diagram |
| 4 | `part-04-presenting-and-ready.md` | opus | #1502 | PF-01.5 while presenting, the sampling job gone, the pull request ready |

## Status

- [x] Plan drafted 2027-01-01.
- [ ] Part 1 A miss names its cause
- [ ] Part 2 A long answer keeps less
- [ ] Part 3 A review that follows does less
- [ ] Part 4 Presenting with room, and ready

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/steady-speed`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): the sampling job of part 1 is temporary: it is on this branch only and part 4 takes it out before `gh pr ready`. Reason: about one `performance` job in five failed, so a cure can only be seen in many runs, and the required checks must not change.
- D3 (2027-01-01, adviser): no line in the changelog unless people can notice a change. Reason: the changelog is written for users.
- D4 (2027-01-01, part 1): the sampling job is a workflow of its own, `.github/workflows/speed-samples.yml`, and not a job in `ci.yml`. Reason: `scripts/ci/workflow-gates.test.ts` (DR-02.3) lets no job of `ci.yml` stay out of the `passed` gate. It runs on a push to this branch that changes more than `docs/`, and a miss does not turn it red. Part 4 deletes the file and sets the count of Chromium jobs in that test back to 6.

## Handoff

- Done: part 1 is under way. The log of each counted attempt of AI-03.4 (the text), PR-03.7 and PF-01.5 names the collections in its long tasks (`apps/web/tests/performance/garbage-collections.ts`), and the machine's speed is logged before and after each. The first samples (`cf743023`, 8 runners, 24 repeats with the trace and 24 without) are read; the second ones, with the trace alone, are open.
- The trace lengthens no task that can be seen: AI-03.4 and PR-03.7 together had 2 of 50 attempts over 50 ms with it, and 5 of 52 without.
- Left: the table of the second samples (part 1), then parts 2 to 4.
- Decisions: D1 to D4.
- Files: see Done; the workflow and its count in `scripts/ci/workflow-gates.test.ts` are temporary (D4).
- Open questions: none.
