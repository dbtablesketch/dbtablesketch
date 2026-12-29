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
- [x] Part 5 The review, in the design preview (2026-12-29)
- [x] Part 6 The review in the editor (2026-12-29)
- [x] Part 7 Take to your AI (2026-12-29)
- [x] Part 8 The answer comes back (2026-12-29)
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
- D17 (2026-12-29, part 5): the review takes the core's answer with the file it was made on (`reviewed`), not the operations, and hands the same object to `onApply`. Reason: the caller asks the core anyway (D7), and what is applied is then what is on the screen. The preview lets a real core try a patch (`preview-changes.ts`) on its own diagram.
- D18 (2026-12-29, part 5): the pixel comparison of this part holds the review's changed and removed objects (a table's header, a changed and a removed column, a removed table) against compare mode on the same page's pair. Reason: no images are stored, and the editor's review to compare a whole screen with comes in part 6, which adds that.
- D19 (2026-12-29, part 5): what stays the same is faded by weaker colors, not by opacity, which only lines and group borders get. Reason: text at half opacity fails the contrast that axe checks. An added line is dashed and a removed one dotted, in the review alone.
- D20 (2026-12-29, part 6): changes that do not run when they are handed over are refused to the caller, and no review opens; only a review that is open already shows why its changes do not fit any more. Reason: the dialog of part 8 has a place for the reason beside the answer, and an empty review helps nobody.
- D21 (2026-12-29, part 6): Apply waits only for a newer review with another digest to be drawn, not for one that lists the same (narrows D7). Reason: while somebody else moves tables Apply would else be disabled for a moment every second, and the digest guards it anyway.
- D22 (2026-12-29, part 6): the browser tests hand changes over by `window.reviewChanges`, which only builds with the design preview have (`review-hook.ts`). Reason: the stable channel leaves it out, and no CI job needs another build. It goes when nothing uses it any more.
- D23 (2026-12-29, part 7): the dialog's code is not in the idle prefetch, unlike the review's. Reason: AI-10.7 says it is in no file the editor loads before it is opened. With the network gone before the first opening a toast says that it could not be loaded.
- D24 (2026-12-29, part 7): the design preview's text is written by a real core from the preview's own diagram, not by a fixed text. Reason: the preview starts cores for Import and the review already, and the dialog can then be compared with the editor's, text and all.
- D25 (2026-12-29, part 7): the text has no `Revision:` line (D16), on a server neither. Reason: the review checks an answer against the diagram as it is, and the number in the editor is the tab's own, not the server's.
- D26 (2026-12-29, part 8): changes are looked for in the code blocks first, and only when none has any among the objects that start a line. A block with no `ops` is passed over, a patch wins over SQL or DBML beside it, and SQL or DBML counts only when it makes a table. Reason: many chats' own copy button takes the fences away, and answers show queries and sample rows too.
- D27 (2026-12-29, part 8): whether an answer is about another diagram (D4) is asked only after the core has refused it. Reason: one that names nothing of this diagram never runs, and the ids of thousands of tables are then read only for a refused one.
- D28 (2026-12-29, part 8): the part for the answer goes with the level (and for a file of a newer version), not while another tab edits the diagram or the code has errors: the review opens then, and says why Apply is off. Reason: both pass, and an answer that was pasted should not go away for them.
- D29 (2026-12-29, part 8): `docs/wiki/editor/keyboard-shortcuts.md` has one new row. Reason: the required test WS-03.4 holds that page to the app's list of shortcuts; the rest of `docs/wiki/` stays as it is.

## Handoff

- Part 9 has begun: the prompts page and `/agents.md` say how a primary key of several columns is written, and the whole way has its tests on both builds. The review takes the focus from the dialog that handed the changes over.
- Done: part 8. The dialog of Take to your AI has a field for the chat's answer. Show changes opens the review with the changes of all its code blocks, Apply makes them as one undo step and empties the field, and Close comes back to the dialog with the answer in it. In the design preview and the editor.
- How it is built: `readAnswer` (`read-answer.ts`) finds the changes, a schema in SQL or DBML, or why neither; `json-fault.ts` counts the depth and finds the line of a fault without `JSON.parse`; `answer-ids.ts` has the rule of D4; `AnswerState` (`answer-state.svelte.ts`) holds the text and what was found. The editor gives the dialog `AnswerPorts` (`take-to-ai-source.ts`), or null for somebody who may not edit.
- For part 9 and `webmcp`: `changeReview.show` takes `onShown` too, called just before the review covers the editor and never for refused changes, to close what handed them over. `ImportFlow.readPastedText(text)` opens Import with a text read as if it had been pasted.
- Mended from parts 6 and 7, in two commits of their own: the logic of `ChangeReviewState.followEditor` is now in `noteEditor`, which its effect calls, since effects do not run in Vitest here (two tests failed); a new table counts once in the review without its columns (`change-review.spec.ts`); a group of one table says "1 table" (`take-to-ai.spec.ts`); the shortcut in the docs (D29).
- CI on `8d3150f7`: every job ended. `js`, `e2e (app 2/6)` and `e2e (app 6/6)` failed for what is mended above; all others passed, with part 6's live tests and the pixel comparisons of parts 6 and 7. `CM-11.2 a code too large for a link` (`code-mode-files.spec.ts`) passed at the second try. CI on this part's commit is still open.
- Not run yet, since no test runs on the laptop: `json-fault.test.ts`, `read-answer.test.ts`, `answer-state.svelte.test.ts`, the new tests in `import-flow.svelte.test.ts` and `change-review-state.svelte.test.ts`, `take-to-ai-answer.spec.ts`, and the changed `take-to-ai-preview.spec.ts` and `design-parity-take-to-ai.spec.ts`. The likeliest to need work: the focus after Close, the golden answers in the preview, and the answer above 10 MB.
- The size budgets (PF-03.1) have not been measured since part 6: the `js` job stopped before that step.
- Checked here: prettier and eslint on the changed files, and svelte-check, but for the WebAssembly modules, which are not built here. Nobody has looked at the dialog in a browser yet; the pictures of `take-to-ai-preview.spec.ts` have the new part (`test-results/pictures/`, a day).
- Checked by the adviser on the commits b37a2df1, 23b28146 and d73c276d and their files, nothing to fix; their CI was still open.
- Left: part 9. It reads the check runs of this part's commit first. On a server and in a live diagram (`tests/server/take-to-ai.spec.ts`): the golden answers, that the part for the answer comes and goes with the level (AI-10.6; the static tests have only the preview's `?show=view-only` and `?show=can-comment`), and `/draw`. The steps are in `take-to-ai-pages.ts` (`showChangesOf`, `answerField`, `answerFinding`) and the answers in `answer-fixtures.ts`.
- From part 4, a small task of its own: two columns with `primary_key: true` are the error `multiple_primary_keys`; the patch prompt of Tools (AL-01) and `/agents.md` do not say that a key of several columns needs an index of the kind `primary`.
- Known limits: a change that does not fit is named by its place and the core's words, which have the id of an object that is gone, not its name. An answer in a quoted block (`> `) is not found. When somebody else's change reaches the server at the same moment as the applied patch, the patch meets it like any batch (RT-01.4); the digest holds for the document this editor has. `edited_since` names only fields of changed objects. Two columns added to a table in another order give the same digest. A new table in a group goes 80 beside its members, and the group's region then grows over that space (part 1). Notes that a selected group brings along are in the text but not in the count beside Selection.
- Decisions: D1 to D29.
- Files: `apps/web/src/lib/features/take-to-ai/`, `apps/web/src/lib/features/design-preview/` (`preview-take-to-ai.ts`, `preview-changes.ts`, `preview-change-review.svelte`), `apps/web/src/lib/i18n/take-to-ai-messages.ts`, `apps/web/tests/e2e/` (`take-to-ai-answer.spec.ts`, `answer-fixtures.ts`, `take-to-ai-pages.ts`).
- Open questions: none.
