# steady-zoom A change of the zoom touches only what it changes (#1557)

Each change of the zoom styles the whole canvas again, since `--canvas-zoom` stands on its outer element and is inherited by everything, while only the connection dots use it. Following somebody whose zoom changes with each step fails RT-08.7 now and then for it, and with it the `performance` job of commits that have nothing to do with it.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue steady-zoom part N from docs/plans/tasks/steady-zoom/README.md.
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
| Worktree | `worktrees/steady-zoom` | 2027-01-01 |
| Branch | `fix/steady-zoom` from `origin/develop` at `f90ff476`; each part pulls it first | 2027-01-01 |
| Commits | `<type>:[#1557] summary` | 2027-01-01 |
| Pull request | #1561 (draft; part 3 marks it ready) | 2027-01-01 |
| CI | every part | 2027-01-01 |
| Issues | bug #1557; part sub-issues #1558 to #1560 (label `part`) | 2027-01-01 |
| Criteria | RT-08.7 and PF-01.5 (ticked already; they stay so, and hold with room), CV-19.1 for the dots (tests name them; the adviser ticks them at the fold) | 2027-01-01 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `fix/steady-zoom`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1557] merge develop into fix/steady-zoom"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/steady-zoom/`.
- For now the owner allows light checks on the laptop (2027-01-01, until they say stop): eslint and the unit tests of the files a part changes, each through the lock that all worktrees share and that waits for its turn: `lockf -k ~/prefetch/dbtablesketch/one-check.lock <command>`. Still only in CI: svelte-check, Playwright, whole builds, whole suites and heavy cargo runs. This goes before the rule above for these checks alone.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- This branch stands on `feat/steady-speed` (#1503), which changes the same files: part 1 merges it in first (`git merge feat/steady-speed -m ...`), and this one merges after it. Change nothing that it brought.
- The limits in `performance-budgets.json`, the number of attempts and what is measured stay as they are; they are the owner's.
- What people see stays the same, while zooming and at rest: the design preview is the reference (CV-19), and no pixel comparison changes.
- `merge-changes`, `offline-app` and `guided-tour` are open beside this one; none changes `canvas-view.svelte`. Keep to the folder `features/canvas/`, `features/canvas-ui/` where the dots need it, and tests.
- CI has a long queue: a part commits as it goes and pushes once at its end.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-what-the-zoom-styles.md` | opus | #1558 | A test that counts what a change of the zoom styles, and the variable away from the canvas's outer element |
| 2 | `part-02-following-with-room.md` | opus | #1559 | The samples of RT-08.7 and PF-01.5 on many runners, before and after |
| 3 | `part-03-ready.md` | opus | #1560 | The sampling workflow gone, and the pull request ready |

## Status

- [x] Plan drafted 2027-01-01.
- [ ] Part 1 What the zoom styles
- [ ] Part 2 Following with room
- [ ] Part 3 Ready

## Decisions

- D1 (2027-01-01, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `fix/steady-zoom`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2027-01-01, adviser): no line in the changelog unless the samples show that zooming is smoother by what a person can notice. Reason: the changelog is written for users.

## Handoff

- Done: nothing yet; the plan is written.
- Left: parts 1 to 3.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D2.
- Files: none yet.
- Open questions: none.
