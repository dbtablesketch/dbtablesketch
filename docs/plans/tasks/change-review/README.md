# change-review Changes seen before they are applied, and Take to your AI (#200)

Task B3 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, static and server mode. A patch for a diagram that has objects is run on a copy, drawn on the canvas with everything it changes listed, and applied by a person as one undo step, only as they saw it. The first use is Take to your AI (AI-10). Proposals, the assistant and the tools for an agent in the browser (`webmcp`, which comes right after) open the same review later, so it knows nothing of where a patch came from.

The work is nine parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue change-review part N from docs/plans/tasks/change-review/README.md.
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
| Worktree | `worktrees/change-review` | 2026-12-29 |
| Branch | `feat/change-review` from `origin/develop` at `7e36baa1`; each part pulls it first | 2026-12-29 |
| Commits | `<type>:[#200] summary` | 2026-12-29 |
| Pull request | #1323 (draft; part 9 marks it ready) | 2026-12-29 |
| CI | every part | 2026-12-29 |
| Issues | #200 (AI-10), with #198 (AI-08) and #186 (PR-03, only PR-03.5); part sub-issues #1314 to #1322 (label `part`) | 2026-12-29 |
| Criteria | AI-08.1 to AI-08.3, AI-10.1 to AI-10.7 and PR-03.5. PR-03.1 to PR-03.4, PR-03.6 and PR-03.7 are `proposals-panel`'s: what of them the review already does is a gain, and they are not ticked here (tests name them; the adviser ticks them at the fold) | 2026-12-29 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/change-review`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#200] merge develop into feat/change-review"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/change-review/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Nothing is changed, saved or sent before a person clicks Apply. The model's, the chat's or an agent's words are never shown as the count of changes: the core counts.
- The review takes a patch, a title and what Apply does as props. It has no word about chats, proposals or the assistant in it.
- The interface, the copied text and the docs name no AI product.
- The design preview gets the review and the dialog first, from the same components (AGENTS.md, preview parity). Nothing waits for the owner's look.
- The TypeScript core gets nothing new (`docs/plans/09-core-interface.md`, Temporary TypeScript core): a conformance check for a new request names it in `requires`, so that core skips it.
- `docs/wiki/` stays as it is. Other tasks run beside this one: leave the server's `features/api/` and `features/api_tokens/` alone.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-a-patch-on-a-copy.md` | opus | #1314 | `patch.review` in the core: a patch tried on a diagram with objects, its three lists, and new ids when asked (AI-08.1, AI-08.2) |
| 2 | `part-02-nothing-unseen.md` | opus | #1315 | Named schemas, layout changes, issues, what was edited since, and the digest (PR-03.5) |
| 3 | `part-03-apply-what-was-seen.md` | opus | #1316 | `patch.apply` with a digest on a diagram with objects, as one whole undo step, alone and with others (AI-08.3) |
| 4 | `part-04-schema-with-ids.md` | opus | #1317 | Markdown for AI with ids, and the text that tells a chat how to answer (AI-10.2) |
| 5 | `part-05-review-in-the-preview.md` | opus | #1318 | The review as a component: canvas, list, counts, Apply and Close, on `/d/online-shop?show=changes` |
| 6 | `part-06-review-in-the-editor.md` | opus | #1319 | The review over the real editor: it follows the diagram, applies what was seen and is undone whole |
| 7 | `part-07-take-to-your-ai.md` | opus | #1320 | The dialog with scope, question and Copy, first in the design preview (AI-10.1, AI-10.3, AI-10.7) |
| 8 | `part-08-the-answer.md` | opus | #1321 | An answer pasted into the dialog opens the review (AI-10.4 to AI-10.6) |
| 9 | `part-09-both-builds-and-ready.md` | opus | #1322 | The whole way on a server and in a live diagram, the sizes and the docs, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-29.
- [x] Part 1 A patch on a copy (2026-12-29)
- [x] Part 2 Nothing unseen (2026-12-29)
- [x] Part 3 Apply what was seen (2026-12-29)
- [x] Part 4 The schema with ids, and how to answer (2026-12-29)
- [ ] Part 5 The review, in the design preview
- [ ] Part 6 The review in the editor
- [ ] Part 7 Take to your AI
- [ ] Part 8 The answer comes back
- [ ] Part 9 Both builds, and ready

## Decisions

- D1 (2026-12-29, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/change-review`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-29, adviser): `patch.review` and the digest are in the core (`core.wasm` and `live-core.wasm`), not in a module of their own. Reason: they need the open document with its waiting batches, and Apply checks the digest there; a copy of 2,000 tables sent to another module costs more than the bytes.
- D3 (2026-12-29, adviser): the digest is SHA-256, by the `sha2` crate the server has already, over a text with one fixed order and form of values. Reason: it says that what was seen is what is applied, and whoever writes a patch may be somebody who gains from a second text with the same short hash. When it adds more than 8,000 bytes gzip to `core.wasm`, part 2 writes the numbers down and takes the smallest implementation it finds with a license that fits.
- D4 (2026-12-29, adviser): an id in an answer that the diagram does not have and no operation made is reported as from another diagram only when none of the ids the answer names from outside are in this one; otherwise the message names the object that is no longer there. Reason: somebody may delete a table between the copy and the answer, and "another diagram" would then be wrong.
- D5 (2026-12-29, adviser): the text of the ids is a second part behind Markdown for AI, written by the same exporter in `export.wasm` when an option asks for it; without the option the file stays the same bytes. Reason: EX-10's golden files, and MC-03.3 takes the same writer on the server.
- D6 (2026-12-29, adviser): the undo step of an answer is called "Apply changes from an answer", and goes back only whole, as an import. Reason: AI-07.4's label is the assistant's, and half an answer is nothing anybody saw.
- D7 (2026-12-29, adviser): a review that is open follows the diagram: after a change it is made anew at most once a second, and Apply waits for the newest. When what is listed has changed, PR-03.6's kind of notice says so. Reason: AI-07.3 wants the new review in place of an error.
- D8 (2026-12-29, part 1): in a review every group counts as the canvas draws it (GR-01), and a copy of a table without a position is placed as a new table is. For a link both stay as they were: only empty groups are in the way, and a copy goes 40 beside its source. Reason: AI-08.1 wants nothing new on what is there, and `patch.apply` for links answers as before.
- D9 (2026-12-29, part 1): `coreGzipBytes` goes from 472,000 to 478,000. `core.wasm` is 476,027 bytes with `patch.review` (470,710 before). Reason: the feature needs it (owner, 2026-12-24); parts 2 and 3 measure again.
- D10 (2026-12-29, part 2): `sha2` stays (D3): the digest and the lists of named schemas add 5,015 bytes gzip to `live-core.wasm`. `coreGzipBytes` goes from 478,000 to 488,000: `core.wasm` is 485,579 bytes with all of part 2 (476,027 before). Reason: the feature needs it (owner, 2026-12-24); part 3 measures again.
- D11 (2026-12-29, part 2): the digest takes added objects whole too, not only what the list names of them. Reason: the list has only a new column's name, and another type under the same name has to be another digest.
- D12 (2026-12-29, part 2): the order of groups and of a table's indexes counts as a layout change (`order`). Reason: `diff` does not list it (VH-05.1), so `group.move` and `index.move` were seen nowhere.
- D13 (2026-12-29, part 3): a `digest` that is no text, `null` too, fails with `invalid_request` and is never read as a link's patch. Reason: a caller that lost the digest would else apply to an empty diagram what nobody saw.
- D14 (2026-12-29, part 3): an operation that no longer runs fails in its own words (`not_found` with `op_index`), not with `conflict`. Reason: it says what is gone. The editor makes a new review after either.
- D15 (2026-12-29, part 4): the text explains the operations by samples, each a real operation that the core runs on a small schema of its own (`answer-examples.ts`), and leaves out those of the canvas and those that others do as well (`layout.*`, `group.move`, `index.move`, `table.duplicate`, `objects.delete`). Reason: AI-10.2 wants them run, and an answer needs none of the others.
- D16 (2026-12-29, part 4): `revision` is an option of the export beside `with_ids`. Reason: the server knows the number and the core does not; without it the line is left out.

## Handoff

- Done: part 4. `export` of `markdown_ai` takes `with_ids` (and `revision`, D16): behind the same bytes and an empty line stands `## Ids`, one line for each object of the scope, `` - column orders.user_id: `<id>` ``. `docs/plans/09-core-interface.md`, Export details, has the rules; the code is `crates/dbtablesketch-core/src/export/object_ids_text.rs`.
- For part 7: `answerText({ question, dialect, schemaText })` from `@dbtablesketch/core-protocol/link-prompts`, with `schemaText` the text of that export. A blank question becomes "I have not written one yet. Ask me what I need first." Without question and schema it has 8,216 (MySQL) to 9,102 (PostgreSQL) characters. The text says that a group line with "(with 2 more not in this export)" has members outside the selection. The TypeScript core ignores `with_ids` and gives the schema without ids; the preview needs a text of its own anyway.
- For part 8: `packages/core-protocol/fixtures/answers/` (its README has the format): `changes/` has 14 answers, `faulty/` 10, and `answers.json` says for each what a review lists or what is wrong. In `another-diagram.md` no id is in the diagram, in `object-is-gone.md` one is and one is not (D4). An answer above 10 MB and one nested too deep are for the test to make.
- Found by running the answers: two columns with `primary_key: true` are the error `multiple_primary_keys`, so the text asks for an index of the kind `primary` for a key of several columns. The patch prompt of Tools (AL-01) and `/agents.md` do not say so; they stay as they are here, and it is a small task of its own.
- Checked here, by a script outside the repository on the native harness: each sample and the example in each dialect, and each golden and faulty answer on the online shop, does what the fixtures say. The `ids_text` of `fixtures/export/with-ids/cases.json` was written from that run and read through.
- Not run yet, since no test runs on the laptop: `answer-text.test.ts`, `crates/dbtablesketch-core/tests/answer_fixtures.rs`, the two new tests in `tests/export_fixtures.rs` and the ids in the 2,000 tables test of `src/export/tests.rs`. `bun run check` passes but for the WebAssembly modules, which are not built here.
- Sizes: `export.wasm` 259,245 bytes gzip of 269,700, built here. `core.wasm` and `live-core.wasm` have none of this. No budget changed.
- CI on `64d30d5f` was read before this part's push, which cancels what was still running: nothing had failed. `js`, `e2e (app 4/6)` with EX-10.5, two of the three parity shards and the docker image had passed; both Rust jobs, the PostgreSQL 15 server tests, the other five app shards, `e2e (parity 2/3)`, `server e2e` and `performance` had not ended. So EX-10.5 is a flake so far, and nothing was changed for it.
- Checked by the adviser on the commit ff098cbf, the text a chat gets and the golden answers; its CI was still open.
- Left: parts 5 to 9. CI on this part's commit is still open: part 5 reads its check runs first.
- From part 3, for parts 5 and 6, in `CoreSession`: `reviewPatch({ ops, gives_ids?, first_changes?, snap_step? })` waits for typed code and answers the whole review; `applyReviewed(label, review, snapStep)` takes that answer (its `ops` and `digest`), and is checked against the playground's limit of tables before it is sent. Refusals are `CoreRequestError`: `conflict` when the listed changes are others by now, `not_found` or another code with `details.op_index` when an operation no longer runs (a new review says the same), `unsupported` when the diagram is read-only or this person may only view; and `TableCapError`. Nothing is changed then. Give both the same `snap_step`.
- From part 3, for part 6: undoing the step after somebody changed part of it fails with `conflict` and `details.whole` = `step`, as an import, for which the editor has the words (`undoFeedback.wholeStepStays`). The label of D6 is the caller's to give.
- Known limits: when somebody else's change reaches the server at the same moment as the applied patch, the patch meets it like any batch (the last value of a field stays, RT-01.4); the digest holds for the document this editor has. `edited_since` names only fields of changed objects: what somebody changed in an object the patch removes is not named, but the digest is another one. Two columns added to a table in another order give the same digest, as the lists do not say where a new column stands. A new table in a group goes 80 beside its members, and the group's region then grows over that space (part 1).
- Decisions: D1 to D16.
- Files: those above, `crates/dbtablesketch-core/src/export/markdown_ai_exporter.rs`, `packages/core-protocol/src/link-prompts/answer-examples.ts`, `answer-text.ts`, `docs/plans/09-core-interface.md`.
- Open questions: none.
