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
- [x] Part 7 The chat is kept, and forgotten (2026-12-30; CI on the commit still open)
- [x] Part 8 Long answers and the day's limit (2026-12-30; CI on the commit still open)
- [x] Part 9 Table names, and texts that attack (2026-12-30; CI on the commit still open)
- [ ] Part 10 Keyboard, the whole way, and ready (built 2026-12-30; waits for its checks)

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
- D28 (2026-12-30, part 7): the chats have a database of their own, `dbtablesketch-assistant`, where the part file has a new store in the app's one with a raised version. Reason: the static app must have no entry of the assistant, and a raised version closes the database under every older tab that is still open, with its drafts. So there is no older version to open yet; the next change of these stores needs that test.
- D29 (2026-12-30, part 7): `assistantPanelGzipBytes` is 45,000: 40,168 measured, plus about 10%, rounded up to the next kB, as in D16. It was 36,757 before; the 3,411 are the storage, the keeper and the chat's half of both. Reason: AI-09 needs them, and nothing else could take them out.
- D30 (2026-12-30, part 7): what is dropped first of a large chat is the changes of its oldest answers, once all contents have more than 40,000,000 characters; the newest answer always keeps its own, and every message stays with the reason in place of View changes. Of more than 200 messages the oldest go. Reason: a text is small and tells what happened, and one suggestion can have 10 MB.
- D31 (2026-12-30, part 7): an idle tab shows the chat that another tab stored, and a busy one stores its own whole chat when it is done, but takes over at once what was applied. An answer that runs is stored without telling the others. A new chat, signing out and a deleted diagram empty the chat in every tab, with an answer that runs there. Reason: the newest whole chat wins, no suggestion is applied twice (D19), and nothing that was deleted is written back.
- D32 (2026-12-30, part 7): an answer that ran at a reload is a stopped one with its whole parts offered, and after a reload during Ask again the old answer is there when nothing of the new one had come. New chat asks nothing before it deletes. Reason: AI-07.5, D27, and `/new` is typed on purpose.
- D33 (2026-12-30, part 8): an answer's text is drawn in sections of about 2,000 characters (`answer-sections.ts`, `answer-text.svelte`), at most once in a frame: only the last one is read again, and of a text that is there at once each frame draws two more. A section ends only at a new block or an item of an outer list, a text under 2,000 characters is one section, and a long block of code is never given to the parser. Reason: the parser read the whole answer again with every piece, and above about 600 lines `isSlowToRead` showed all of it as typed. A list over 2,000 characters has the gap between two blocks once in each section.
- D34 (2026-12-30, part 8): the panel follows its end by the size of what is in it, and stops as soon as the person scrolls up, however little; at the end it follows again. Reason: before, a small step up was taken back by the next piece of a running answer.
- D35 (2026-12-30, part 8): `assistant` in `GET /api/auth/session` has `messages_left`, left out without a limit. Reason: AI-11.6 has the panel show how many are left, and after a reload it knew that only from the next answer, also when none was left.
- D36 (2026-12-30, part 8): the chat is stored as part 7 made it. Reason: by a script here, writing a Continue on 500 tables with 15 columns (1.5 MB, stored twice) takes 2 to 4 ms, and one near the 10 MB about 20. The browser tests measure it in CI with 300 tables.
- D37 (2026-12-30, part 8): there is no `answer-progress.svelte`. Reason: "24 tables so far" was there since part 1, in one line of `assistant-message.svelte`.
- D38 (2026-12-30, part 9): the panel takes the diagram's tables in place of `findTableId`, and `named-table.ts` finds them. The name as the diagram shows it goes first, then the name alone when exactly one table has it: `users` is the table without a schema also beside `auth.users`, since the diagram shows it so. Reason: the first of several was taken before, and the editor's static build needs nothing of it now.
- D39 (2026-12-30, part 9): in the reason of what was left out a table is found after the word "table", by its name or its id, and an id shows as the table's name. Reason: the core writes both, without backticks, and the text comes from the server as it is.
- D40 (2026-12-30, part 9): a kept chat is drawn from its end up, about 4,000 characters in a frame (`earlier-messages.ts`), and a long answer its last sections first. While that goes on the panel keeps the reading place itself, the browser's scroll anchoring is off, and the list has `aria-busy`. Reason: two sections of each of 200 messages in the first frame are up to 800,000 characters to parse.
- D41 (2026-12-30, part 9): in a long answer each section, and in a long chat every message but the newest ten, has `content-visibility: auto` (`skipped-out-of-view.ts`), only in browsers with scroll anchoring. Reason: CI's long frames were style and layout of the whole text, 40 to 95 ms with each piece of a text of 128,000 tokens, and a kept chat of 800,000 characters was not drawn after a minute. A height is a guess until it was in view, so the browser has to keep the reading place. This takes the place of what D40 says about anchoring: the panel itself keeps the place only at the very top and in browsers without anchoring.
- D42 (2026-12-30, part 9): the review of changes reads the core's two documents without the check that a file gets (`readOwnDocument` in `reviewed-changes.ts`). Reason: that check is made ready at its first use, 56 of the 80 to 97 ms that counting 200 tables took, and the core of the same page wrote both documents just before.
- D43 (2026-12-30, part 10): after Apply the focus is on the message's line of counts, not on Undo all, and after a refused Undo all too. Reason: a key that is still held down from Apply would undo it at once, and the line is read out with what was applied.
- D44 (2026-12-30, part 10): a suggestion is counted from the comparison alone, in tasks of its own (`compareReviewedPatch`), without the review's rows; and the stream gives the page its turn after 10 ms of reading, only while the page shows. Reason: counting 350 tables took 55 to 62 ms in one task on CI, and what came while the page was busy was read in one task of up to 111 ms.
- D45 (2026-12-30, part 10): the browser tests ask a long chat for its state with a script, `expectChatDrawn`, and find its messages by an attribute. Reason: at every check that does not hold yet, `toHaveAttribute` makes a snapshot of all that is in the element with its styles, and `getByRole` goes through every element of the panel; both run inside the page that is measured. The log says how long a frame was in no script of the page.
- D46 (2026-12-30, part 10): a diagram that answers 404 at opening takes the chat of who is signed in with it, only while there is an assistant. Reason: the account's id comes with the assistant's provider, and while it is off signing out still deletes the chat.
- D47 (2026-12-30, part 10): each frame draws one section of a text that is there at once, where D33 has two. Reason: drawing took 24 to 43 ms of a frame on CI, before its style and layout.
- D48 (2026-12-30, part 10): that long answers make no task over 50 ms is measured in the CI job `performance` (`tests/performance/assistant-speed.spec.ts`), with one browser at a time, the optimized server and two attempts, as every other such criterion is; the limit is the same. The tests against the server keep what they check of the same answers. Reason: two browsers and a sign-in server share the runner there, and the same text had 2 long tasks in one run and 30 in the next. A test that fails nothing writes into the log what the longest tasks are made of.
- D49 (2026-12-30, part 10): the text of a running answer is drawn at most 20 times a second, where D33 has once in a frame. Reason: each time the last section is read again, and the traces show that work and its garbage in the longest tasks. A text that is there at once still goes on in every frame.
- D50 (2026-12-30, part 10): the docs view sets its `scroll-padding-top` on the page's root with a script, where it had a rule with `html:has([data-docs-frame])`. Reason: the rule was in the editor too, and for each element that came or went the browser searched the whole page: about 20 ms of style in nearly every frame of a long answer, for one element.
- D51 (2026-12-30, part 10): of a running answer at most 800 characters more are drawn in a frame, and what came at once is caught up with in the next frames; and Copy below a block of code is a plain button with the classes of the shared one. Reason: the script that draws is what is left of a frame since D50, 20 to 27 ms, and a chat has thousands of these buttons. The limit and the 128,000 tokens in 16 seconds stay; no provider writes that fast.

## Handoff

- Done: parts 1 to 9, and part 10 is built; it is ticked once every check on its commit has passed. It has the panel by keyboard with axe on each state (`assistant-keyboard.spec.ts`), the whole way from the admin's settings to the undone step with a second person (`assistant-whole.spec.ts`), no assistant in shared views, docs, versions and embeds (`assistant-nowhere-in-public.spec.ts`), the changelog, the landing page's row and the architecture doc.
- Left: the checks of part 10's commit, then `gh pr ready 1400`. The adviser merges, ticks the criteria below and folds.
- Files: new in `apps/web/tests/server/`: `assistant-keyboard.spec.ts`, `assistant-whole.spec.ts`, `assistant-nowhere-in-public.spec.ts`; changed in `apps/web/src/lib/features/`: `assistant/` (the panel, `suggestion-line.svelte`, the chat's state, `editor-assistant.svelte.ts`, `suggestion-review.ts`), `change-review/reviewed-changes.ts`, `shell/diagram-editor.svelte`, `docs/docs-frame.svelte`.
- Fixed in part 10: the focus after Apply and after a refused Undo all (D43); Stop of an Ask again that brought nothing was read out as failed; that the chat will not be kept is read out; the chat of a diagram that is gone (D46).
- CI on part 9's commit `8013ae8c`: everything passed but three tests in `server e2e` 1/5 and 5/5. 200 tables in ten parts had no task over 50 ms.
- CI on part 10's first commit `c7fbdfb0`: the new specs passed, and the two Continues of AI-03.5 had no long task (D44). The same shards failed with three tests:
  - AI-01.8's attack test expected a table in view, and its notes make the review too high for that. The test goes to the first change now.
  - AI-03.4's text of 128,000 tokens had two tasks of 114 and 134 ms, at the retry one of 67 ms, where it was 18 and 5 before: D47.
  - AI-09.1's kept chat was not drawn after 60 s: at each check Playwright made a snapshot of the whole chat (D45).
- CI on part 10's second commit `8604d016`: the kept chat is drawn whole and keeps its reading place, so D45 was the reason, and the attack test passed. The runner was slower (11 minutes for the shard in place of 8), and the text had up to 30 tasks over 50 ms, the longest 175 ms; the kept chat had up to 31, the longest 537 ms, of which 516 in one animation frame. The two Continues had one of 51 ms, at the retry none. RT-07.8 (`live-pictures.spec.ts`), which was flaky on `707499fa` too, ran out of its 30 s twice and is not of this task.
- CI on part 10's third commit `39130858`: every check passed but `performance`, all five shards of `server e2e` among them. 200 tables and two Continues had no long task. The text had 95, 64, 53 and 55 ms, and the kept chat 55 ms, at the first attempt. The trace says of what: the test's own looks at the page (48 to 79 ms each), garbage collection (up to 122 ms, most of it from the attempt before), and about 20 ms of style in nearly every frame.
- CI on part 10's fourth commit `0d7d32dd`, with D49, a measurement that waits without looking and a page loaded anew for each attempt: only `performance` failed, with one test. The text of 128,000 tokens had no long task. The kept chat had 52 and 55 ms at the first attempt, and 90 and 161 ms at the second, nearly all of it garbage collection. The trace named D50, and the height of the message that is written, which was set 32,000 times in one answer and is set for skipped messages only now.
- CI on part 10's fifth commit `94e6f64a`: style takes 4 ms of a frame (D50). On a slower runner `performance` failed with two tests: the text with 57 and 97 ms, then 53, 76, 56 and 55; the kept chat with 52 ms, then 177. The first attempt of the kept chat was at 52 to 55 ms in every run, and garbage collection of 100 ms and more came only at the second. So D51, and the heap is cleared before each attempt.
- RT-01.2 (`live-speed.spec.ts`) missed its 200 ms on `39130858` with one of 24 times (214 ms) and passed on `0d7d32dd`.
- The criteria and what proves them, all in `apps/web/tests/server/` unless it says otherwise:
  - AI-01.1's page: `assistant-settings.spec.ts`, `assistant-whole.spec.ts`; AI-01.4: `assistant-off.spec.ts`, `assistant-nowhere-in-public.spec.ts`, `tests/e2e/assistant-static.spec.ts`; AI-01.5: `assistant-rights.spec.ts`; AI-01.6: `assistant-panel.spec.ts`; AI-01.7: `assistant-panel.spec.ts`, `assistant-keyboard.spec.ts`, `design-parity-assistant.spec.ts`; AI-01.8: `assistant-attacks.spec.ts`, `assistant-preview.spec.ts`
  - AI-03.1: `assistant-dialects.spec.ts`; AI-03.3, AI-03.6: `assistant-suggestion.spec.ts`; AI-03.4, AI-03.5: `assistant-long-answers.spec.ts`, their speed `tests/performance/assistant-speed.spec.ts`; AI-06.6: `assistant-table-names.spec.ts`
  - AI-07.1 to AI-07.3: `assistant-suggestion.spec.ts`; AI-07.4, AI-07.6: `assistant-apply.spec.ts`; AI-07.5: `assistant-keyboard.spec.ts`, `assistant-preview.spec.ts`, `assistant-chat-state.svelte.test.ts` and `assistant-server`'s Rust test of the connection
  - AI-09.1, AI-09.3, AI-09.5: `assistant-history.spec.ts`; AI-09.4: `chat-window.test.ts`, `chat-keeping.svelte.test.ts`; AI-11.4: `assistant-client.test.ts`, `assistant-chat-state.svelte.test.ts`; AI-11.6: `assistant-long-answers.spec.ts`. The server's halves are `assistant-server`'s Rust tests
  - What is of findings and cards in AI-01.8, AI-07.2 and AI-09.1 has no place on the page before `assistant-findings`, which tests it there
- Nobody has run `scripts/assistant/try-real-provider.ts` with a real provider for this task. No release waits for it.
- For `assistant-findings`: `contentsOf(answerId)` has the findings and the layout of an answer already, stored with the chat; the panel shows neither. A quick action is a message sent through `AssistantChatState.send`'s way, with the consent before it (AI-02.2). `viewChanges` is done when the review closes.
- For `own-ai-key`: whose provider answers, its host and its model come from `ShownProviderClient` alone; the consent is under account and host in `assistant-consent.ts`; the first use of an own key has to change what `GET /api/auth/session` tells, and the panel follows `provider_changed` already.
- For `proposals-panel`: `ChangeReviewState.show` takes `hasOwnIds`, `isShownWithoutFit`, `firstChanges`, `nameOf`, `applyReviewed` (for the apply at the server with the `digest`) and `signal`; `onApplied` gives the step's number too, null with `applyReviewed` (`docs/plans/11-ui-architecture.md`, Review of changes). `followStep` (`applied-suggestions.ts`) can follow PR-04.4's step as well. The review shows neither `edited_since` nor who sent it.
- Not covered: one block of code with hundreds of thousands of characters is drawn whole with each piece, and is not measured. A page that is loaded again within half a second of a change can lose that change. A typed message that was not sent is lost with the editor, without a question. Without Web Locks (a server without HTTPS) two tabs can both ask; one that opens in the middle of the other's answer shows it as stopped, and its whole parts could be applied there before the other tab offers the finished answer with other ids. The chat of a diagram that is gone stays while the assistant is off, until the person signs out here.
- Decisions: D1 to D51, D43 to D51 new.
- `review-hook.ts` stays: `change-review-pages.ts` hands changes over through it.
- Open questions: none.
