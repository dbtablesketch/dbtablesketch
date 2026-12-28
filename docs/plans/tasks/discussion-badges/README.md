# discussion-badges Discussions on the canvas (#178)

Server mode only (decision D27). An object with open discussions says so on the canvas, a discussion outlives its object and can be put elsewhere, and whoever wants a quiet canvas hides the badges. The server has the summary, the anchor and the read marks since `discussions-server`, the editor the panel since `discussions-panel` (both in `docs/plans/archive/`). What comes in live, mentions and mails are `discussions-live-and-mails`.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue discussion-badges part N from docs/plans/tasks/discussion-badges/README.md.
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
| Worktree | `worktrees/discussion-badges` | 2026-12-28 |
| Branch | `feat/discussion-badges` from `origin/develop` at `9ded00f3`; each part pulls it first | 2026-12-28 |
| Commits | `<type>:[#178] summary` | 2026-12-28 |
| Pull request | #1261 (draft; part 5 marks it ready) | 2026-12-28 |
| CI | every part | 2026-12-28 |
| Issues | #178 (DS-03), with #180 (DS-05), #183 (DS-08) and #182 (DS-07.4); part sub-issues #1256 to #1260 (label `part`) | 2026-12-28 |
| Criteria | DS-03.1 to DS-03.4, DS-03.7, DS-05.1 to DS-05.3, DS-05.5, DS-08.1 to DS-08.3, and DS-07.4's badges (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/discussion-badges`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#178] merge develop into feat/discussion-badges"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/discussion-badges/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The design preview (`/d/online-shop`) shows each new look first and is built from the same components in `features/discussions/` and `features/canvas-ui/`, which take props and know no request. Never change what the preview had before.
- A badge changes no size, place or handle of what it is on, and the canvas without discussions is the same picture as before.
- Numbers come from the summary alone. The canvas asks for no thread, and the light index has none.
- The static build has no file of it but what the design preview needs; labels of commands that only a server has stay out of `en.ts`.
- Server e2e tests go in small files `apps/web/tests/server/discussions-<topic>.spec.ts`; each opens its own page and diagram.
- What the editor has of discussions goes through `discussionsInEditor` in `load-discussions-panel.ts`, which is undefined in the static build; import nothing of `features/discussions/` in `diagram-editor.svelte` directly.
- Sizes when this began: all JavaScript 1,040,574 of 1,046,000 bytes, the panel 38,847 of 40,000 (`performance-budgets.json`). DS-02.6 (the list of 500) once had a task of 51 ms of 50 on CI and passed on the retry: watch it.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-last-name.md` | opus | #1256 | A discussion keeps the name of its deleted object, however it was deleted (the Rust half of DS-05.1 and DS-05.2), and the list can be asked for one object |
| 2 | `part-02-badges-in-the-preview.md` | opus | #1257 | The badge on a table, a group and a note, first in the design preview (the look of DS-03.1 to DS-03.4) |
| 3 | `part-03-badges-on-the-canvas.md` | opus | #1258 | Real numbers, the way into the panel and back, and the switch (DS-03.1 to DS-03.4, DS-03.7, DS-08) |
| 4 | `part-04-deleted-objects.md` | opus | #1259 | What the panel says of a deleted object, and a first message whose object goes meanwhile (DS-05.1, DS-05.2, DS-05.5) |
| 5 | `part-05-attach-elsewhere-and-ready.md` | opus | #1260 | Attach to another object, Detach, and the pull request ready (DS-05.3) |

## Status

- [x] Plan drafted 2026-12-28.
- [x] Part 1 The last name (2026-12-28; its tests run first in CI, see Handoff)
- [ ] Part 2 Badges in the preview
- [ ] Part 3 Badges on the canvas
- [ ] Part 4 Deleted objects
- [ ] Part 5 Attach elsewhere, and ready

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/discussion-badges`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): the last name is written in the transaction that stores the change which takes the object away, from the names in the document before it. Only ids that went are written, and only threads that hang on them. It is never read while the object exists, and an object that comes back leaves it as it is. Reason: D27 stores nothing else, and "deleted" is worked out each time.
- D3 (2026-12-28, adviser): a sticky note's name is the beginning of its text on one line, at most 80 characters, and "Empty note" without any. Reason: a note has no name, and the panel calls it the same way.
- D4 (2026-12-28, adviser): a badge stands on the edge of its object, outside the header's row of signs, drawn by one layer over the canvas and not inside the table's card. Reason: DS-03.3 wants no covered name and no other size, and a layer is redrawn alone when a number changes.
- D5 (2026-12-28, adviser): badges are drawn at the levels that show columns' names. Groups and notes follow the same rule, by the zoom. Reason: DS-03.3 for tables, and a canvas with badges on some kinds alone would mislead.
- D6 (2026-12-28, adviser): until messages come in live the summary is read when the diagram opens, after an own write or read mark, and when the page becomes visible again. Reason: as the panel does it (`discussions-panel`).
- D7 (2026-12-28, adviser): attaching to another object is a mode of the canvas with a line above it that says what to do; one click or Enter on an object ends it. It changes no selection and is no undo step. Reason: discussions are no change of the diagram.
- D8 (2026-12-28, adviser): the server filters the list by object (`anchor_kind` and `anchor_id` beside `status` and `cursor`), and the panel asks for that list. Reason: `listThreadsOf` reads page after page of 50 until a thread of the object comes, and a badge on the oldest of 500 would take ten requests.

## Handoff

- Done: part 1. The transaction that takes a table, group or note out of the document writes its name to `last_anchor_name` of its threads: a live batch (operations, typed code, undo, `document.replace`) through `NewBatch.removed_objects`, a `PUT` without a connection through `DiagramChange.objects` and `read_removed_objects`, which reads the stored document only when an object with threads is not in the new one. The list and a thread answer `last_anchor_name` beside `anchor`; it stays when the object comes back, so read it only while the document lacks the object. `GET .../discussions` takes `anchor_kind` and `anchor_id` together. Migration `0021_discussions_of_an_object.sql` adds the index for both; SQLite's query plan uses it (PostgreSQL's plan was not looked at).
- Checked by the adviser on the commit, its files and Handoff read; the adviser reads the diff while part 2 runs and sends what it finds
- Fixed in part 2: `ds_01_2_a_thread_sent_again_answers_also_when_its_object_is_gone` failed in CI, since it did not expect the name of the deleted table.
- Left: parts 2 to 5.
- For part 2: CI on part 1's commits is still open. Not run yet: every new or changed Rust test (`tests/discussion_deleted_objects.rs`, `tests/discussion_reading.rs`, `tests/discussion_status.rs`, the unit tests in `anchor.rs` and `page.rs`); only `cargo clippy --all-targets`, `cargo fmt --check`, and the format and lint steps of `bun run check` passed here. Its typecheck stops in `apps/web` on five missing modules of `src/lib/core/wasm-modules/`, which are not built in this worktree; no TypeScript changed. The commit this part began from (`3b23dabf`) has all 62 checks green. Compare the times that `live_batch_speed` prints with those of `3b23dabf` (every batch now collects the names of all objects first, expected well under 1 ms on 2,000 tables, not measured) and write both here; if it costs more than 1 ms, collect them only for batches that can delete.
- For part 4: `discussions-client.ts` does not know `last_anchor_name`, `anchor_kind` and `anchor_id` yet (part 3 needs the last two). The name can be null for a deleted object: a first message that was judged against the document just before the deletion was stored. Show "Deleted table" without a name then.
- Decisions: D1 to D8. The DBML text has no sticky notes, so typed code can delete no note; the test covers a table and a group there.
- Files: `crates/dbtablesketch-server/src/features/discussions/anchor.rs` (`NamedObject`, `named_objects`, `names_of_removed`), `page.rs`, `infrastructure/db/{sqlite,postgres}/discussions.rs` (`keep_last_names`) and `documents.rs`, `tests/discussion_deleted_objects.rs`.
- Open questions: none.
