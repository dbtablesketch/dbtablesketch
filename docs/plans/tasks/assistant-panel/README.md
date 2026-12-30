# assistant-panel The assistant's panel (#191)

Task B5 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, server mode only (decision D32). After it a person who may edit a diagram asks the assistant in a panel beside it, sees what it suggests on the canvas, and applies it as one undo step. The quick actions, the cards of findings and what gets lost are the task `assistant-findings`.

The work is ten parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue assistant-panel part N from docs/plans/tasks/assistant-panel/README.md.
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
| Worktree | `worktrees/assistant-panel` | 2026-12-30 |
| Branch | `feat/assistant-panel` from `origin/develop` at `1ad0b832`; each part pulls it first | 2026-12-30 |
| Commits | `<type>:[#191] summary` | 2026-12-30 |
| Pull request | #1400 (draft; part 10 marks it ready) | 2026-12-30 |
| CI | every part | 2026-12-30 |
| Issues | #191 (AI-01), with #193 (AI-03), #196 (AI-06), #197 (AI-07) and #199 (AI-09); part sub-issues #1390 to #1399 (label `part`) | 2026-12-30 |
| Criteria | AI-01.1's page, AI-01.4 to AI-01.8, AI-03.1, AI-03.4, AI-06.6, AI-07.1 to AI-07.6, AI-09.1, AI-09.3 to AI-09.5; the panel's half of AI-03.3, AI-03.5, AI-03.6, AI-11.4 and AI-11.6, which are ticked with this task (tests name them; the adviser ticks them at the fold) | 2026-12-30 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/assistant-panel`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#191] merge develop into feat/assistant-panel"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/assistant-panel/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The review is `ChangeReviewState` (`docs/plans/11-ui-architecture.md`, Review of changes). It is used as it is or extended, and never copied; Take to your AI, the browser's agent tools and proposals keep their tests as they are.
- The static build, `/draw`, shared views and embeds hold no file, no text and no entry of it: it comes in through a loader that is undefined there, as `discussionsInEditor` in `features/discussions/load-discussions-panel.ts` does.
- Whatever the provider or a person wrote is text: DS-10.1's Markdown without links, no `{@html}`, and nothing of it is a command.
- Nothing applies by itself. Apply stands in the review and nowhere else in this task.
- The preview (`/d/online-shop?show=assistant`) gets the panel first, and the editor renders the same components (CV-19). Nothing waits for the owner's look.
- The route, its events and the settings are `assistant-server`'s: `docs/plans/archive/assistant-server/README.md`, Handoff. What is wrong there is fixed there, with a Rust test. Browser tests on a server use its fake provider; no test needs the network or a key.
- Later each person can use a key of their own (D37, AI-13, the task `own-ai-key`). Build nothing of it, but keep whose provider answers, its host and its model in one place that the panel reads, and the consent under account and host in one function.
- Another task may run beside this one on the server (`/mcp`): leave `features/api/` and `features/mcp/` of the server alone.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-panel-in-the-preview.md` | opus | #1390 | The messages, the field, the consent and every state of an answer, from made-up chats (AI-01.6's and AI-01.7's look) |
| 2 | `part-02-settings-section.md` | opus | #1391 | Assistant on `/settings/instance`, and whether it is on told to the editor (AI-01.1's page, AI-01.4's switch) |
| 3 | `part-03-chat-state-and-stream.md` | opus | #1392 | The client of the route, its events, one chat with its answers (AI-07.5's and AI-11.4's half in the browser) |
| 4 | `part-04-in-the-editor.md` | opus | #1393 | The tab, the AI button's first item, the command, the consent, the rights (AI-01.4 to AI-01.7) |
| 5 | `part-05-suggestion-in-the-review.md` | opus | #1394 | The line of counts, View changes, Apply only what was seen (AI-07.1 to AI-07.3, AI-03.3's and AI-03.6's half) |
| 6 | `part-06-apply-undo-ask-again.md` | opus | #1395 | One undo step with the assistant's name, taken back from the message (AI-07.4, AI-07.6, AI-03.1) |
| 7 | `part-07-kept-in-the-browser.md` | opus | #1396 | Storage under account and diagram, `/new`, signing out, what is sent of a long chat (AI-09.1, AI-09.3 to AI-09.5) |
| 8 | `part-08-long-answers.md` | opus | #1397 | Counting while it runs, Continue, what is left today (AI-03.4, AI-03.5's and AI-11.6's half) |
| 9 | `part-09-names-and-attacks.md` | opus | #1398 | Names that locate a table, DS-10.2's texts in every place (AI-06.6, AI-01.8) |
| 10 | `part-10-whole-and-ready.md` | opus | #1399 | The panel without a mouse, a question that becomes tables, the texts, the pull request ready |

## Status

- [x] Plan drafted 2026-12-30.
- [x] Part 1 The panel in the design preview (2026-12-30; CI on the commit still open)
- [x] Part 2 The admin's section in the app (2026-12-30; CI on the commit still open)
- [x] Part 3 The stream and the chat's state (2026-12-30; CI on the commit still open)
- [x] Part 4 In the editor (2026-12-30; CI on the commit still open)
- [x] Part 5 A suggestion on the canvas (2026-12-30; CI on the commit still open)
- [x] Part 6 Apply, Undo all, Ask again (2026-12-30; CI on the commit still open)
- [ ] Part 7 The chat is kept, and forgotten
- [ ] Part 8 Long answers and the day's limit
- [ ] Part 9 Table names, and texts that attack
- [ ] Part 10 Keyboard, the whole way, and ready

## Decisions

- D1 (2026-12-30, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/assistant-panel`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-30, adviser): the panel is a tab of the right panel, opened by the first item of the AI button's menu, a command and View. Reason: AI-01.7, and the owner wants AI to be easy to find (2026-12-30).
- D3 (2026-12-30, adviser): a suggestion is kept as the server gave it, with its ids, and the review reads it with `gives_ids: false`. Reason: the server gave the ids once (AI-03.2), and a second set would let one suggestion be applied twice as other tables.
- D4 (2026-12-30, adviser): the browser is the only place of a chat: the state writes it to the browser's database under account and diagram, and what is sent is made from that. Reason: D32, The chat.
- D5 (2026-12-30, adviser): the sentence about an answer's changes is counted by the core of the tab when the answer ended, and again when the panel is opened. Reason: AI-07.1 trusts no word of the model, and the diagram may have changed.
- D6 (2026-12-30, part 1): the preview's specs are in `apps/web/tests/server/` (`assistant-preview.spec.ts`, `design-parity-assistant.spec.ts`), not in `tests/e2e/` as the part file says. Reason: `tests/e2e/` runs on the static build, which has no panel (rule above), and `scripts/bundle-size.ts` fails a static build that has the Markdown parser. Discussions do the same.
- D7 (2026-12-30, part 1): the preview has the AI tab only with `?show=assistant` and the names that begin with it. Reason: the other previews and their comparisons with the editor keep their three tabs until the editor has the fourth.
- D8 (2026-12-30, part 1): the panel takes one object, `AssistantChat` (`assistant-chat.ts`), with what shows and what can be done. Reason: the preview's made-up chat and part 3's state both are one, and no component changes for it. The provider's host and model are its `provider`.
- D9 (2026-12-30, part 2): whether there is an assistant, its host and its model are `assistant` in `GET /api/auth/session`, for everybody signed in and only while it is on and works; no other setting is there, and nothing for who is signed out. Reason: a diagram that is not saved yet has no answer of its own to carry it, and its panel says "Save the diagram"; anybody with an account can have a diagram with edit; the consent needs the account's id beside the host; and with a key of one's own (AI-13) the answer differs by person. Whoever has only view or comment on the open diagram is told by the answer, and the editor shows them nothing (part 4).
- D10 (2026-12-30, part 2): the consent and the admin's section name everything a request holds: the messages of both, the diagram's name, description and database, its tables, relationships, enums, groups and notes with their comments, the selected tables, and with Continue the changes so far. Reason: AI-01.6's short list leaves out what AI-06.1 sends.
- D11 (2026-12-30, part 3): the event `part` has the operations of its part (`ops`, with the ids the model wrote). Reason: AI-07.5 offers the complete parts after Stop, and AI-11.4 after a lost connection, and the server sent operations only in `suggestion` at the end, which neither ever gets. D3 holds: such a suggestion gets its ids once, by the first `patch.review` in the browser (`needsIds`), and is kept with them.
- D12 (2026-12-30, part 3): a question right after Stop is held back until one second after it, and is sent once. `13-assistant-answers.md` said that the panel tries it once more, and says this now. Reason: the browser sends nothing again by itself, and the server has noticed by then (AI-07.5). The person sees "Writing..." meanwhile; when the server still says `assistant_answering`, the message is back with a sentence and Try again.
- D13 (2026-12-30, part 3): after a failure the message is back in the field, before what was typed since. A question of which nothing came leaves the chat; one with a text, a part, findings or a reason stays with its answer as `failed`. A Continue that fails puts nothing into the field: its button is there again. After an event `failed` only the server's `suggestion` counts, so who lost their level is offered no parts.
- D14 (2026-12-30, part 4): two commands, `assistant.ask` (the AI menu's first item and the palette; it opens the panel and puts the focus into it) and `view.assistant` (View and the palette; it shows and hides the panel). There is no key for it. Reason: an item of the AI menu that closes an open panel would surprise, and AI-01.7 asks for no key.
- D15 (2026-12-30, part 4): a command has `isOffered`, and while that is false `CommandRegistry.find` does not know it. Reason: AI-01.4 wants nothing to show, where `isAvailable` leaves a disabled item in the menus.
- D16 (2026-12-30, part 4): the panel has a budget of its own, `assistantPanelGzipBytes`, 38,000: 33,732 measured, plus about 10%, rounded up to the next kB, as for Discussions. Reason: AI-01.7 keeps its code out of what the editor loads.
- D17 (2026-12-30, part 4): when the level ends, or the editor is left, the answer that runs is dropped (`dropAnswer`): its text stays as not complete and no part is offered, where Stop offers the whole parts. Reason: D13, who lost their level is offered nothing, also once they have it again.
- D18 (2026-12-30, part 4): with autosave off a question does not save by itself. The person reads that their changes are not on the server yet. Reason: only Save saves then.
- D19 (2026-12-30, part 5): while an answer goes on from a cut off one, View changes of the old one is off with the reason beside it, until the new answer has ended and is counted; and Continue does nothing while a review is open or about to open. The new suggestion then always takes the old one's place, also when it does not fit just now; when none came, the old one can be viewed again. Reason: the new one has the old changes with other ids, and both applied would make the tables twice.
- D20 (2026-12-30, part 5): a suggestion that does not fit stays in its message with the reason in names, and View changes opens it with Apply off. Reason: AI-07.3; it can fit again. This takes the place of part 3's rule that it is not offered.
- D21 (2026-12-30, part 5): the places of new tables and notes are taken out of a suggestion before each review, which finds them again. Reason: the server found them on the diagram as it was when the answer ended, and something else may lie there by now (AI-08.1).
- D22 (2026-12-30, part 5): the names of a suggestion's objects are kept with it (`AnswerChanges.names`), read from the diagram when the question goes out. Reason: the core's message has only the id of what was deleted since.
- D23 (2026-12-30, part 5): the tab gets its words from `assistantInEditor.tabWords`, and the preview's part asks for the dev server by `MODE` in place of `DEV`. Reason: `bun test` builds the app with `NODE_ENV=test`, which makes a development build. That one keeps a component that nothing uses, with all it imports, and has `DEV` true; the check found the assistant's words there. A production static build had none of them before either.
- D24 (2026-12-30, part 6): the event `history` has the numbers of the steps that Undo and Redo would take (`undo_step`, `redo_step`), only from a core with live editing, and the message goes by them. Reason: every suggestion's step has the same label, and steps merge, are refused and run again, so no count in the page can say which one is on top.
- D25 (2026-12-30, part 6): when somebody else's change refuses the undo, the message stays Applied and Undo all is off with that reason, since the core takes the step out of the history (RT-05.2). Changes that the server refuses after Apply are offered again as before. Reason: the message says what the diagram has.
- D26 (2026-12-30, part 6): what was undone keeps its line when an answer went on from it, but only the later answer can be viewed; while the earlier one is applied, also after a Redo, the later one cannot. Reason: D19, for every order of Undo, Redo and Continue.
- D27 (2026-12-30, part 6): when nothing of the new answer of Ask again comes, by a failure or Stop, the old answer is back, and nothing goes into the field. Ask again on an answer to Continue asks for the rest once more, with the changes so far. Reason: a good answer is not lost to a busy provider.

## Handoff

- Done: parts 1 to 6. Part 6: Undo all, Undo and Redo agree on the message, Ask again replaces the last answer, D19's gap is closed, and a whole schema is suggested, applied and undone in each dialect.
- CI on part 5's commit `3ca133a4`: two failures, both fixed in a commit of their own. `js`: the test of `isOffered` had no `HTMLElement`. `server e2e (1/5)`: after Close the focus did not go back to View changes, since a button fades in with its visibility too and takes no focus in the first frame; the review tries again for some frames (the cause is read from the code and has not been seen fixed in a browser). When part 6 was pushed, shards 2/5 and 3/5, `e2e (app 1/6)`, `performance` and the server tests on PostgreSQL 15 were still running, and the push ended them.
- CI on part 6's commit `e2120665`: `js` failed in three tests of `assistant-chat-state.svelte.test.ts`, fixed by part 7. Two applied a step that the fake history did not have. The third found a mistake: while Ask again runs on an answer that goes on from another one, the earlier one named an answer that is not shown any more as the reason.
- Not run yet, since no test runs on the laptop: every test of part 6. Rust: `a_step_keeps_its_number_and_no_later_one_gets_it` (`editing/history.rs`), `an_applied_patch_is_the_same_step_...` (`live/reviewed_patch_tests.rs`), `ai_03_1_...` (`assistant_suggestions.rs`), and the check that `HistoryStatus.ts` is what its Rust type generates (it was written by hand). Unit: the new ones in `assistant-chat-state.svelte.test.ts`. Browser: `tests/server/assistant-apply.spec.ts`, `assistant-dialects.spec.ts` and two in `assistant-preview.spec.ts`.
- Checked here: format, lint and types, `cargo check`, `cargo clippy` and `cargo fmt --check`, the fixtures of AI-03.1 on the TypeScript core by a script (each dialect gives the fixture's schema), and the sizes of both builds (the assistant's panel 36,757 bytes of 38,000; the WebAssembly modules were not built anew, so the core with the numbers of the steps is measured in CI).
- Checked by the adviser on both commits, by reading how a step is followed in the history, the chat state and the numbers of the steps in the core; its tests have not run yet.
- Left: parts 7 to 10. The next part begins with the check runs of the head commit and fixes what failed.
- For part 7: AI-07.4's "after a reload" has no test yet, since the chat is gone then. What is stored as applied comes back with `undoProblems.historyGone` and `isInHistory` false: `AppliedSuggestions.add` with `undoStep: null` does that. An undone one stays undone. What each answer goes on from (`#continued`, with the changes) has to be stored too, or D19 and D26 end with the reload.
- For part 7: a chat that two tabs share can have its suggestion applied in one while the other goes on from it or has its review open. D19 and D26 know only their own tab, so what the storage tells has to set `applied` and then `#settleViewProblems` too. The step's number is of one tab only.
- For part 7: `AnswerChanges` has `names`, which is stored with the operations.
- For part 7: the chat lives in `EditorAssistant.opened` with the account's id, and is gone when the editor is left; a typed message is lost with it, without a question. When another account signs in, the chat is hidden, and only the same person gets it back. The consent is in the browser's local storage under `dbtablesketch.assistant-consent.<account>.<host>` (`assistant-consent.ts`), and signing out leaves it.
- For part 7: the whole chat is sent, and the server takes the newest 60,000 characters. New chat, the mark where the assistant no longer sees the messages, and the line that a chat will not be kept are not drawn. What has to be kept is `messages` and `contentsOf` of each answer (operations, findings, layout).
- For part 8: the messages left are told only at the end of an answer (`ended`), not before the first question of a day; `assistant` in `GET /api/auth/session` is the place when the panel is to say it earlier. The limit ends by itself at midnight UTC. Each piece of text is put into the message as it comes, not once in a frame. After a Continue or an Ask again that failed with an empty field, the problem's Try again is off, and Continue or Ask again is the way.
- For part 9: links are off by `readMessageWithoutLinks`, and code is drawn by the snippet `inlineCode` of `message-text.svelte`. The editor's `findTableId` (`diagram-editor.svelte`) takes the name with its schema or alone, and the first table with it when several have the same; the preview compares the name alone. The reasons of what was left out show as plain text. `?show=assistant-attacks` has every attack text on both sides.
- For part 10: the focus goes to the field, to the consent's heading (not its button, so no key agrees by accident) or to the messages, when `assistant.ask` opens the panel. When Undo all is refused its button is off and the focus is on nothing, and after Apply, whose View changes is gone, too. Stop of an Ask again that brought nothing is read out as "The answer failed.". The changelog has no line on the panel yet.
- For `proposals-panel`: `ChangeReviewState.show` takes `hasOwnIds`, `isShownWithoutFit`, `firstChanges`, `nameOf`, `applyReviewed` (for the apply at the server with the `digest`) and `signal`; `onApplied` gives the step's number too, null with `applyReviewed` (`docs/plans/11-ui-architecture.md`, Review of changes). `followStep` (`applied-suggestions.ts`) can follow PR-04.4's step as well. The review shows neither `edited_since` nor who sent it.
- An editor that could not ask the server whether there is an assistant has none until it is loaded again.
- The browser tests' provider can hold the end of an answer back (`heldBack` in `fake-assistant-provider.ts`) and counts the requests that were broken off. `assistant-steps.ts` has the steps in the editor, with a suggestion for the shop.
- Part 1's panel is in the design preview of a build for a server, `/draw/d/online-shop?show=assistant` (or `bun run dev`), and its states by the names in `apps/web/src/lib/features/assistant/fake-chats.ts`.
- The plan of `assistant-server` is in `docs/plans/archive/assistant-server/`; `docs/plans/13-assistant-answers.md` has the question, the events and Continue.
- `proposals-panel` has not started, so this task goes first: where a part extends `ChangeReviewState` for operations that have their ids, make it so that a proposal can use it as well.
- `proposals-server` (#1381) was not on develop when part 6 ended; when it is, merge it in, since both change the live connection's messages. `mcp-server` follows it. Leave `features/api/` and `features/mcp/` alone.
- The project is under Apache-2.0 since 2026-12-30: no code and no dependency under the GPL or AGPL.
- Decisions: D1 to D27, D24 to D27 new.
- Files: `crates/dbtablesketch-core/src/editing/history.rs`, `history/live_steps.rs`, `session/events.rs`; `packages/core-protocol/fixtures/assistant/` (new); `apps/web/src/lib/state/core-session.svelte.ts`; `apps/web/src/lib/features/assistant/` (new: `applied-suggestions.ts`; changed: `assistant-chat-state.svelte.ts`, `assistant-chat.ts`, `assistant-message.svelte`, `assistant-panel.svelte`, `suggestion-line.svelte`, `suggestion-review.ts`, `open-assistant.ts`, `editor-assistant.svelte.ts`); `change-review-state.svelte.ts`; `diagram-editor.svelte`; `design-preview/preview-assistant-chat.svelte.ts`, `preview-diagram.svelte.ts`; `i18n/assistant-messages.ts`.
- Open questions: none.
