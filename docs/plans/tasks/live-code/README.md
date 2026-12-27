# live-code The server's DBML text (#1055)

The second of three tasks that let several people edit one diagram (decision D26), server mode only. The server keeps the DBML text of a live diagram: a change on the canvas becomes edits of the text, typed code becomes a change of the schema, each in one batch. No editor connects yet: `live-editor` comes after it. It covers RT-06.3, RT-06.4 and RT-06.6 to RT-06.8 in `docs/plans/acceptance/05-sharing-teams.md`.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue live-code part N from docs/plans/tasks/live-code/README.md.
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
| Worktree | `worktrees/live-code` | 2026-12-27 |
| Branch | `feat/live-code` from `origin/develop` at `b75d6014`; each part pulls it first | 2026-12-27 |
| Commits | `<type>:[#1055] summary` | 2026-12-27 |
| Pull request | #1174 (draft; part 5 marks it ready) | 2026-12-27 |
| CI | every part | 2026-12-27 |
| Issues | #1055 (RT-06); part sub-issues #1169 to #1173 (label `part`) | 2026-12-27 |
| Criteria | RT-06.3, RT-06.4, RT-06.6, RT-06.7, RT-06.8. RT-06.3 and RT-06.4 also name what a person sees, which `live-editor` adds: here their Rust tests (tests name them; the adviser ticks them at the fold) | 2026-12-27 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/live-code`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1055] merge develop into feat/live-code"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/live-code/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Nothing a person can see changes: no page, text, setting or changelog line. `apps/web/` stays as it is, but for generated protocol types when a type needs them.
- `core.wasm` and `dbml.wasm` do not grow: what only live editing needs is behind the cargo feature `live`, what needs the reader behind `dbml-import`.
- The core stays free of I/O, clocks, randomness and people's names: times, ids and user ids come in as values.
- No answer, close reason or log line holds an operation, a document, code or a share id.
- Reading a text is work of up to hundreds of milliseconds: it runs off the threads that answer requests, and holds up no other diagram.
- SQL exists for SQLite and PostgreSQL, and a new test file goes into `databaseTestFiles` or `otherTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`. Tests of time use the fake clock of `tests/common/`.
- Another task may run beside this one. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours.
- The names on the wire are those of `09-core-interface.md`. A name may change when building shows a better one, a rule not without a new decision; change the document in the same commit.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-text-follows.md` | opus | #1169 | Operations on a live document with a text become edits of it, and the time of reading 2,000 tables is known (RT-06.8 measured) |
| 2 | `part-02-typed-code.md` | opus | #1170 | A batch of `code_changes`: moved behind others, read, a schema change or `code_conflict` (RT-06.3, RT-06.4) |
| 3 | `part-03-the-editors-half.md` | opus | #1171 | A session on a live document with a text: sending code, receiving it, undoing it (RT-06.7) |
| 4 | `part-04-simulation-with-code.md` | opus | #1172 | Random code edits among the batches of RT-01.1's simulation: every copy equal and the text right after each batch (RT-06.6) |
| 5 | `part-05-code-on-the-server.md` | opus | #1173 | The server takes and stores code, reads off the request threads, and the pull request ready (RT-06.8) |

## Status

- [x] Plan drafted 2026-12-27.
- [ ] Part 1 The text follows
- [ ] Part 2 Typed code
- [ ] Part 3 The editor's half
- [ ] Part 4 The simulation with code
- [ ] Part 5 Code on the server

## Decisions

- D1 (2026-12-27, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/live-code`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-27, adviser): the server reads code, everybody else runs what the server made of it: a stored and a sent batch hold the text edits and the schema change as data. Reason: running a batch again (opening a diagram, another server, an editor without the code open) must not need a reader, and must give the same bytes.
- D3 (2026-12-27, adviser): what an editor makes of its own typed code before the server's answer is only for the person to see at once; the confirmed batch takes its place. Reason: two readings of moved text could differ, and every copy has to end equal.
- D4 (2026-12-27, adviser): a diagram whose stored text has errors keeps it (D26). Operations on it change the schema and leave the text; the first code without errors makes both agree again. Until then RT-06.6 does not speak of it, since no batch made that text. Reason: refusing every change would lock such a diagram for all.

## Handoff

- Done: part 1 is under way: `LiveCode` and `LiveDocument::follow_code` are written with their tests, which CI runs for the first time; `examples/live_code_speed.rs` measures them, in CI by the workflow `live-code-timing.yml`, which goes out again before the part ends.
- Left: the rest of part 1, then parts 2 to 5.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D4.
- Files: none yet.
- Open questions: none.
