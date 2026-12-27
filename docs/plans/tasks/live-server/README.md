# live-server The server's order of changes (#1053)

The first of three tasks that let several people edit one diagram (decision D26), server mode only. The server puts the batches of all editors in one order, stores each before anybody is told and passes it on over a WebSocket. No editor connects yet: `live-code` adds the DBML text and `live-editor` the editor. It covers RT-01.1, RT-01.7, RT-04.1, RT-04.7, RT-04.9, RT-04.10, RT-07.3 and RT-07.4 in `docs/plans/acceptance/05-sharing-teams.md`.

The work is seven parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue live-server part N from docs/plans/tasks/live-server/README.md.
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
| Worktree | `worktrees/live-server` | 2026-12-27 |
| Branch | `feat/live-server` from `origin/develop` at `ba4e2ff8`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#1053] summary` | 2026-12-27 |
| Pull request | #1154 (draft; part 7 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #1053 (RT-04), with #173 (RT-01) and #1056 (RT-07); part sub-issues #1147 to #1153 (label `part`) | 2026-12-27 |
| Criteria | RT-01.1, RT-01.7, RT-04.1, RT-04.7, RT-04.9, RT-04.10, RT-07.3, RT-07.4. RT-01.9 is only measured here; `live-editor` closes it (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/live-server`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1053] merge develop into feat/live-server"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/live-server/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Nothing a person can see changes: no page, text, setting or changelog line. `apps/web/` stays as it is, but for generated protocol types when a type needs them.
- `core.wasm` does not grow: the editor's half in the core is behind a cargo feature `live`, off in the WASM builds until `live-editor` turns it on, and on in the server and in the core's tests.
- The core stays free of I/O, clocks, randomness and people's names: times, ids and user ids come in as values (D3 of `docs/plans/archive/own-undo/README.md`).
- No answer, close reason or log line tells whether a diagram exists to somebody without a level on it. No log line holds an operation, a document or a share id.
- SQL exists for SQLite and PostgreSQL; CI runs the repository tests on both, and a new test file goes into `databaseTestFiles` or `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`.
- Reading, running and writing a document is work of many milliseconds on a large diagram: it runs off the threads that answer requests, and no lock on one diagram holds up another.
- Tests of time use the fake clock of `tests/common/`; no test sleeps for seconds to wait for one.
- Another task may run beside this one. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours. Touch `state.rs`, `routes.rs`, `config.rs` and `tests/guards.rs` as little as possible.
- The names on the wire are those of `09-core-interface.md`. A name may change when building shows a better one, a rule not without a new decision; change the document in the same commit.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-live-document.md` | opus | #1147 | One batch on an open document in the core, and its time and memory on 2,000 tables (RT-01.9 measured) |
| 2 | `part-02-the-editors-half.md` | opus | #1148 | Waiting batches taken back and run again, and three simulated editors that end equal (RT-01.1) |
| 3 | `part-03-stored-batches.md` | opus | #1149 | Batches in both databases, and every reader with every batch in it (the storage half of RT-07.3) |
| 4 | `part-04-one-order.md` | opus | #1150 | The open diagrams of the server: accept, answer again, two servers (RT-04.7, RT-04.9) |
| 5 | `part-05-the-connection.md` | opus | #1151 | `GET /api/diagrams/{diagram_id}/live`: the handshake, joining, passing on (RT-04.1) |
| 6 | `part-06-limits-and-stopping.md` | opus | #1152 | Slow receivers, too large batches, and a server that stops (RT-04.10, the server half of RT-04.8) |
| 7 | `part-07-one-way-to-save.md` | opus | #1153 | `PUT` in the same order, imports and whole-document changes, and the pull request ready (RT-07.3, RT-07.4, RT-01.7) |

## Status

- [x] Plan drafted 2026-12-27.
- [ ] Part 1 The live document
- [ ] Part 2 The editor's half
- [ ] Part 3 Stored batches
- [ ] Part 4 One order for each diagram
- [ ] Part 5 The connection
- [ ] Part 6 Limits and stopping
- [ ] Part 7 One way to save

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/live-server`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the editor's half in the core (taking waiting batches back and running them again) is built here and not in `live-editor`. Reason: RT-01.1 simulates three editors, and a second implementation in the test would prove nothing.
- D3 (2026-12-27, adviser): until `live-code`, a batch for a diagram whose `dbml_text` is not null is refused with `unsupported`, and so is a batch with `code_changes`. Reason: the server cannot change the text yet, and a text that disagrees with the schema must never be stored.
- D4 (2026-12-27, adviser): the connection checks session and level every 30 seconds already here and closes with 4401 or 4404. Reason: the socket is reachable as soon as this is merged, and nobody may go on receiving after their access ended. Doing it at once (RT-04.3, RT-04.4) is `live-editor`.
- D5 (2026-12-27, adviser): `presence` messages are read, checked for their size and dropped. Reason: `presence` is a task of its own, and RT-04.10 limits them.
- D6 (2026-12-27, adviser): `PUT` stays the way today's editor saves, and joins the same order: with nobody connected it does what it did, at the same cost. Reason: every self-hosted server runs on it until `live-editor`.

## Handoff

- Done: part 1 is written (`crates/dbtablesketch-core/src/live/`); its speed is being measured in CI.
- Left: part 1's numbers, then parts 2 to 7.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D6.
- Files: none yet.
- Open questions: none.
