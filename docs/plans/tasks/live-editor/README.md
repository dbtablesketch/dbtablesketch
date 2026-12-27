# live-editor Every diagram on a server is live (#173)

Server mode only (decision D26). The server orders live changes (`archive/live-server/`) and keeps the code of a diagram (`live-code`), and the core has the editor's half of both; no editor connects yet. This task connects it: changes are saved as they are made and seen by everybody, conflicts have a notice, a lost connection loses nothing. Avatars, cursors and selections are the next task, `presence`. It covers RT-01, RT-04 to RT-07 in `docs/plans/acceptance/05-sharing-teams.md` as far as they are not ticked. It is one task because an editor that is live but does not save, or not in Code mode, must not reach `develop`.

The work is ten parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue live-editor part N from docs/plans/tasks/live-editor/README.md.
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
| Worktree | `worktrees/live-editor` | 2026-12-28 |
| Branch | `feat/live-editor` from `origin/develop` at `3485b077`; each part pulls it first | 2026-12-28 |
| Commits | `<type>:[#173] summary` | 2026-12-28 |
| Pull request | #1213 (draft; part 10 marks it ready) | 2026-12-28 |
| CI | every part | 2026-12-28 |
| Issues | #173 (RT-01), with #1053 (RT-04), #1054 (RT-05), #1055 (RT-06) and #1056 (RT-07); part sub-issues #1203 to #1212 (label `part`) | 2026-12-28 |
| Criteria | RT-01.2 to RT-01.6, RT-01.8, RT-01.9, RT-04.2 to RT-04.6 (RT-04.4 but for a provider's session), RT-04.8, RT-05.1, RT-05.5 (but for RT-07.6's version), RT-05.6, RT-06.1, RT-06.2, RT-06.5, and the Playwright halves of RT-06.3 and RT-06.4, RT-07.1, RT-07.2, RT-07.5, RT-07.7, RT-07.8 (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/live-editor`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#173] merge develop into feat/live-editor"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/live-editor/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Static mode, `/draw` and the shared view change in nothing: no request, no file, no byte in their first load, and `core.wasm` stays as it is.
- The UI never touches the document: the core worker answers `live.receive`, and state follows from its events, as for one's own changes.
- What a person typed, drew or dragged is never thrown away in silence: it is applied, waits, or is named in a notice with a way to keep it.
- People are named by name only, never by email or team, in messages, notices and tests alike. A deleted account is "Deleted account".
- The canvas looks and behaves as `/d/online-shop` does; a new notice or status text goes into the design preview first, for the owner's look, and existing texts of criteria are taken word for word.
- New end-to-end tests are in spec files of their own (`apps/web/tests/server/live-<feature>.spec.ts`) with shared steps in `live-steps.ts`; two people are two browser contexts with two accounts. A test waits for what is on the screen or for a message, never for a time.
- A Rust test file that is new goes into `databaseTestFiles` of `scripts/ci/server-tests-on-both-databases.ts`; time comes from the `Clock` port and the upkeep's rounds, in the browser from an injected clock and timer.
- Another task may run beside this one on the server: leave `features/discussions/`, `features/email/` and `features/notifications/` alone. Before a `cargo` command look whether another one runs (`pgrep -x cargo`) and wait for it; stop no process that is not yours.
- `diagram-editor.svelte` (2,488 lines) and the storage controller (1,348) do not grow by what can stand in a file of its own: live state is in `apps/web/src/lib/features/live/`.
- All JavaScript of the app was at 999,945 of 1,000,000 bytes gzip before this task (`performance-budgets.json`): the first part that adds to it raises that budget by what the task needs, as little as possible, with the measured number in the `$comment` and in Handoff. The first load's budget stays, so live editing loads only with a diagram on a server.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-a-core-that-is-live.md` | opus | #1203 | The module, the protocol's types and the core client's three requests |
| 2 | `part-02-the-connection.md` | opus | #1204 | `LiveConnection`: joining, sending, receiving and coming back, against a fake socket (RT-04.5's times) |
| 3 | `part-03-saving-as-made.md` | opus | #1205 | The editor is live: no `PUT`, the save status, the settings, tagging (RT-07.1, RT-07.2, RT-07.5) |
| 4 | `part-04-nobody-is-disturbed.md` | opus | #1206 | Incoming changes while one types, drags, selects or looks (RT-01.8, RT-05.1, RT-05.6) |
| 5 | `part-05-conflicts-have-a-notice.md` | opus | #1207 | What was replaced, refused or taken along, by name (RT-01.3 to RT-01.6, RT-05.5) |
| 6 | `part-06-levels-and-sessions.md` | opus | #1208 | Access and sessions that change while connected, and the docs that follow (RT-04.2 to RT-04.4) |
| 7 | `part-07-offline-and-back.md` | opus | #1209 | Waiting changes, coming back, a day away, a server that restarts (RT-04.5, RT-04.6, RT-04.8) |
| 8 | `part-08-code-with-several-people.md` | opus | #1210 | Typed code over the connection (RT-06.1 to RT-06.5) |
| 9 | `part-09-without-a-connection.md` | opus | #1211 | Saving where a proxy blocks sockets, one upload of the pictures, old diagrams (RT-07.7, RT-07.8) |
| 10 | `part-10-fast-and-ready.md` | opus | #1212 | The times of RT-01.2 and RT-01.9, the whole pass, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-28.
- [ ] Part 1 A core that is live
- [ ] Part 2 The connection
- [ ] Part 3 Changes are saved as they are made
- [ ] Part 4 Nobody's work is disturbed
- [ ] Part 5 Conflicts have a notice
- [ ] Part 6 Levels and sessions
- [ ] Part 7 Offline and back
- [ ] Part 8 Code with several people
- [ ] Part 9 Without a connection, and pictures
- [ ] Part 10 Fast enough, and ready

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/live-editor`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): the server build has a fifth WebAssembly module, `live-core`, the core with the feature `live`, in place of `core.wasm`; the static build keeps `core.wasm` as it is. Reason: `core.wasm` has 1.3 kB left in its budget, and static mode would carry code it can never run. Part 1 measures both; if the difference is under 10 kB gzip the part may use one module for both and say so here.
- D3 (2026-12-28, adviser): a `batch` message carries `user_name` beside `user_id`, read when it is told, and the editor remembers the names it has met. Reason: notices name people, `people` comes only with `presence`, and somebody who made a change may be gone by then.
- D4 (2026-12-28, adviser): the live connection is an adapter on the main thread, behind an interface with a fake for tests; the core worker has no socket. Reason: `09-core-interface.md`.
- D5 (2026-12-28, adviser): whether an editor is live is one state (`connecting`, `live`, `offline`, `unavailable`, `ended`) that the save status, the settings and the storage controller read; nobody else asks the socket. Reason: RT-07.7 needs the way of saving of today, unchanged, in the state `unavailable`.
- D6 (2026-12-28, adviser): what waits is also kept in the browser's recovery draft of that diagram and account. Reason: a crashed tab must not lose more than today (PG-08.3), and code with errors is nowhere else (RT-06.2).

## Handoff

- Done: nothing yet; the plan is written.
- Left: parts 1 to 10.
- For part 1: start from this README and the part's Code section.
- Decisions: D1 to D6.
- Files: none yet.
- Open questions: none.
