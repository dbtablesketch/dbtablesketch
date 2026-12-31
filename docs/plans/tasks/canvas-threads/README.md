# canvas-threads Threads pinned on the canvas (#1351)

Task B12 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0. The owner asked on 2026-12-29 to keep the discussions as they are and to add threads on the canvas itself beside them. A canvas thread is a discussion with a place (decision D36): a Thread tool puts it there, a pin shows it, and a bubble beside the pin holds the thread. A pin is free on the canvas, or connected to a table or a group and moves with it (owner). Server mode only.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue canvas-threads part N from docs/plans/tasks/canvas-threads/README.md.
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
| Worktree | `worktrees/canvas-threads` | 2026-12-29 |
| Branch | `feat/canvas-threads` from `feat/assistant-findings` (local) at `9ffb4337` | 2026-12-29 |
| Commits | `<type>:[#1351] summary` | 2026-12-29 |
| Pull request | none yet, see Local only below | 2026-12-29 |
| CI | every part | 2026-12-29 |
| Issues | #1351 (DS-11), with DS-12 and DS-13 (numbers in `scripts/roadmap/roadmap-issue-numbers.json`); part sub-issues #1472 to #1478 (label `part`) | 2026-12-29 |
| Criteria | DS-11.1 to DS-11.5, DS-12.1 to DS-12.6 and DS-13.1 to DS-13.6 (tests name them; the adviser ticks them at the fold) | 2026-12-29 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/canvas-threads`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1351] merge develop into feat/canvas-threads"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/canvas-threads/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- DS-01 to DS-10 are Accepted and stay as they are: none of their tests is changed but to add a canvas thread among its own discussions.
- A canvas thread is a thread with a pin, two numbers; it is listed in Threads, a thread without one in Discussions, and none becomes the other (D36). Code and docs say canvas thread, since a discussion is made of a thread too; what people read says Thread, and never comment. Rights, mentions, mails, unread marks, live messages and the public's silence are those of the discussions; nothing of them is written a second time.
- The bubble renders the panel's thread view and state (`features/discussions/thread-view.svelte`, `thread-state.svelte.ts`), and both show one state.
- The static build holds no file and no text of it, and everything of the editor goes through `discussionsInEditor` (`features/discussions/load-discussions-panel.ts`).
- Example people in what somebody looks at are the owner's, in this order: Shibbir, Raihan, Rezaul, Minhaz, Shakib, with `<name>@example.com`. No other names are made up.
- `docs/wiki/` stays as it is; the changelog gets its line in the last part.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.
- **Local only for now** (owner, 2026-12-31): GitHub gives the account no runners, so nothing is pushed, no pull request is opened and no workflow is started until the adviser writes here that it is over. This goes before every other line about pushing, pulling, pull requests and CI in this plan and its parts. A part commits locally, runs the local checks, ticks itself in Status, names in Handoff each test that has not run, and ends. The last part writes the pull request's description to `~/prefetch/dbtablesketch/canvas-threads/body.md`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-look-in-the-preview.md` | opus | #1472 | The look, with made-up threads (the preview half of DS-11.1, DS-12.1 and DS-12.3) |
| 2 | `part-02-stored-pins.md` | opus | #1473 | `pin` in the requests and answers of discussions (DS-11.3, the Rust half of DS-13.2 and DS-13.3) |
| 3 | `part-03-placing.md` | opus | #1474 | The Thread tool in the editor, by pointer and by keyboard (DS-11.1, DS-11.2, DS-11.4, DS-11.5) |
| 4 | `part-04-bubble.md` | opus | #1475 | Reading and answering beside the pin and in a tab of its own, live (DS-12) |
| 5 | `part-05-staying-in-place.md` | opus | #1476 | Moved, deleted and brought back objects, connecting by drop and by menu (DS-13.1 to DS-13.3) |
| 6 | `part-06-many-pins.md` | opus | #1477 | Gathered pins, the switch, and the speed with 500 (DS-13.4 to DS-13.6) |
| 7 | `part-07-whole-and-ready.md` | opus | #1478 | The way of two people and a guest, axe, the texts, the pull request ready |

## Status

- [x] Plan drafted 2026-12-29.
- [ ] Part 1 The tool, a pin and a bubble in the design preview
- [ ] Part 2 Pins on the server
- [ ] Part 3 Placing a thread
- [ ] Part 4 The bubble and the Threads tab
- [ ] Part 5 Free and connected pins
- [ ] Part 6 Many pins, and hidden ones
- [ ] Part 7 Keyboard, the whole way, and ready

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/canvas-threads`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): the pins come with the discussions' summary and not by a route of their own. Reason: DS-03.7 allows the editor one request, and the summary is read again after every live event already.
- D3 (2026-12-29, adviser): the place of a pin is worked out by one pure function from the object's box, the stored place and the zoom, beside `badge-places.ts`. Reason: the drawing, the gathering, the bubble and Show on canvas need the same answer, and it can be tested without a browser.
- D4 (2026-12-29, adviser): badges give way to pins: a pin is an obstacle for `placeBadges`, never the other way round. Reason: a person chose the pin's spot, and a badge has five places.

## Handoff

- Done: nothing yet; the plan is written.
- Left: parts 1 to 7.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D4.
- Files: none yet.
- Open questions: none.
