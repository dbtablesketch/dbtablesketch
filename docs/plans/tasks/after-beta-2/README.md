# after-beta-2 Repairs after the second beta (#1079)

Two faults CI found around the second beta: typing in the code of a very large diagram pauses for more than 50 ms on a slow computer (#1079), and the group toolbar moves just as Delete group is clicked (#1087).

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue after-beta-2 part N from docs/plans/tasks/after-beta-2/README.md.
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
| Worktree | `worktrees/after-beta-2` | 2026-12-26 |
| Branch | `feat/after-beta-2` from `origin/develop` at `0cbc784c`; each part pulls it first | 2026-12-26 |
| Commits | `<type>:[#1079] summary` | 2026-12-26 |
| Pull request | #1095 (draft; part 3 marks it ready) | 2026-12-26 |
| CI | every part | 2026-12-26 |
| Issues | #1079 (typing), #1087 (the group toolbar); part sub-issues #1092 to #1094 (label `part`) | 2026-12-26 |
| Criteria | CM-03.6 and GR-05.1 kept (tests name them; the adviser ticks them at the fold) | 2026-12-26 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/after-beta-2`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1079] merge develop into feat/after-beta-2"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/after-beta-2/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Nothing here changes what the app does or looks like: the design preview and the real canvas stay the same, pixel for pixel.
- No speed limit is raised, no try is added and no test is skipped: only the owner changes a limit.
- All JavaScript is at 829,173 of 830,000 bytes: write the size in Handoff, and take code out before raising `totalGzipBytes`.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. Parts 1 and 2 measure, so they do wait for the `performance` job of their pushes. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-a-slow-computer.md` | opus | #1092 | What fills the pause, named from traces (#1079) |
| 2 | `part-02-a-shorter-pause.md` | opus | #1093 | CM-03.6 holds on a slowed computer too (#1079) |
| 3 | `part-03-a-toolbar-that-stays.md` | opus | #1094 | Delete group is hit every time, and the pull request ready (#1087) |

## Status

- [x] Plan drafted 2026-12-26.
- [ ] Part 1 Typing measured on a slow computer
- [ ] Part 2 A shorter pause
- [ ] Part 3 A group toolbar that stays

## Decisions

- D1 (2026-12-26, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/after-beta-2`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-26, adviser): a slow computer is made by the browser itself, with `Emulation.setCPUThrottlingRate`, so that a measurement does not depend on which runner a job gets. Reason: three runs in a row passed with 37 ms at most, and a slow runner then had 71 ms.

## Handoff

- Done: part 1 has begun: `code-typing-speed.spec.ts` has a second, temporary test that prints what fills the tasks over 25 ms (usual, slowed, with a CPU profile and with a heap profile); its first run in CI is open.
- Left: parts 1 to 3.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D2.
- Files: none yet.
- Open questions: none.
