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
- [ ] Part 4 In the editor
- [ ] Part 5 A suggestion on the canvas
- [ ] Part 6 Apply, Undo all, Ask again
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

## Handoff

- Done: parts 1 to 3. Part 3 wrote the stream's reader (`server-api/event-stream.ts`), the route's client (`server-api/assistant-client.ts`) and the chat (`features/assistant/assistant-chat-state.svelte.ts`), gave the event `part` its operations on the server (D11), and merged develop in. Nothing in the editor uses the chat yet.
- Not run yet, since no test runs on the laptop: the tests of part 3 (`event-stream.test.ts`, `assistant-client.test.ts`, `assistant-chat-state.svelte.test.ts`, and in `crates/dbtablesketch-server/tests/` the new `ai_07_5_a_complete_part_is_with_the_browser_before_the_answer_ends`, the changed `ai_03_2_*` in `assistant_answers.rs` and the changed test of Continue in `assistant_long_answers.rs`). The Rust test files were not compiled here either. `bun run check` passed but for the five type errors of the WebAssembly modules, which are not built in this worktree; `clippy` and `fmt` passed.
- CI on part 2's commit `2be64827`: nothing had failed when part 3 was pushed, but the run was not through, and the push ended it. Part 2's Rust tests on PostgreSQL and its browser tests (`assistant-settings.spec.ts`, `assistant-preview.spec.ts`, `assistant-trying-a-provider.spec.ts`) run on part 3's commit for the first time.
- Not looked at: `assistant-consent-*.png` with the longer list, in both themes and on the phone, since that run had made no pictures yet.
- Checked by the adviser on the commit, the reader, the client, the chat with D11 to D13, and the change on the server; CI on its head commit was still open and nobody has seen a whole run since part 1
- Left: parts 4 to 10. The next part begins with the check runs of the head commit and fixes what failed. A budget that may have moved is `discussionsPanelGzipBytes`, since two panels share the message text.
- For part 4: `new AssistantChatState(ports)`, whose ports are all the editor has to give: `provider` and `readProvider` (`ShownProviderClient`), `hasConsent(host)` and `keepConsent(host)`, `closedReason`, `whenStored`, `selectedTableIds`, `ask` (`new AssistantClient(diagramId, messages).ask`) and `reviewChanges`. One chat is for one diagram: call `close()` when the editor leaves it. `closedReason` is read again when something reactive in it changes.
- For part 4: `whenStored` is `LiveSavingPort.whenConfirmed()` and then the storage's `revisionOf(diagramId)`; a diagram that is saved whole has to be saved first. False or no revision is null, and the person reads that their changes are not on the server yet.
- For part 4: the class leaves out `viewChanges` and `undoChanges` of `AssistantChat`, which are parts 5 and 6, so the panel needs them added before it takes the class. Until part 5, `reviewChanges` can answer null: then no suggestion shows.
- For part 4: read `ShownProviderClient` once at the editor's load, only where a server is and somebody is signed in; show nothing below edit, although the answer tells everybody signed in (D9). The static build is checked for the section's text by `scripts/design-preview-flag.ts` (`serverPageText`), and not yet for the panel.
- For part 4: not in the preview yet are the AI menu's first item, the command and the tab in the editor. `design-parity-assistant.spec.ts` takes pictures only; the comparison of preview and editor goes there. `load-preview-assistant.ts` is the pattern of the loader. `apps/web/tests/server/fake-assistant-provider.ts` writes a whole answer at once, so a held back second half has to be added.
- For part 5: `reviewChanges({ operations, needsIds })` is `patch.review` with `gives_ids: needsIds`; it gives the operations of the core's answer back with the counts, or null when they do not fit. The chat calls it once when an answer ended. It does not count again when the panel is opened (D5), and when it gives null the message shows no line at all: both are part 5's. `contentsOf(answerId)?.changes` has the operations for View changes.
- For parts 5 and 6: `suggestion-line.svelte` takes counts by kind and mark, and `undoProblem` turns Undo all off with a reason. Ask again is not drawn. In the preview Ctrl/Cmd+Z after Apply does not set the message to Undone. Continue sends no operations once the old suggestion is `applied`, so the state has to be set there.
- For part 7: the whole chat is sent, and the server takes the newest 60,000 characters. New chat, the mark where the assistant no longer sees the messages, and the line that a chat will not be kept are not drawn. What has to be kept is `messages` and `contentsOf` of each answer (operations, findings, layout).
- For part 8: the messages left are told only at the end of an answer (`ended`), not before the first question of a day; `assistant` in `GET /api/auth/session` is the place when the panel is to say it earlier. The limit ends by itself at midnight UTC. Each piece of text is put into the message as it comes, not once in a frame. After a Continue that failed with an empty field, the problem's Try again is off and Continue is the way.
- For part 9: links are off by `readMessageWithoutLinks`, and code is drawn by the snippet `inlineCode` of `message-text.svelte`. A table is found by `findTableId`; the preview compares the name alone, without a schema. The reasons of what was left out show as plain text. `?show=assistant-attacks` has every attack text on both sides.
- The panel said "The answer is finished." to a screen reader when an answer failed before anything came and an older one was above it; it goes by the answer's id now (`assistant-panel.svelte`). No browser test covers it yet; part 4's announcements are the place.
- Part 1's panel is in the design preview of a build for a server, `/draw/d/online-shop?show=assistant` (or `bun run dev`), and its states by the names in `apps/web/src/lib/features/assistant/fake-chats.ts`.
- The plan of `assistant-server` is in `docs/plans/archive/assistant-server/`; `docs/plans/13-assistant-answers.md` has the question, the events and Continue.
- `proposals-panel` has not started, so this task goes first: where a part extends `ChangeReviewState` for operations that have their ids, make it so that a proposal can use it as well.
- Another part session runs in `worktrees/proposals-server` (the server, and the sentence of the move dialog on the dashboard), and `mcp-server` follows it. Leave `features/api/` and `features/mcp/` alone.
- The project is under Apache-2.0 since 2026-12-30: no code and no dependency under the GPL or AGPL.
- Decisions: D1 to D13.
- Files: of part 3 those named above, `apps/web/src/lib/server-api/server-api-request.ts` (`openAnswer`), `apps/web/src/lib/i18n/assistant-messages.ts` (`refusals`), `crates/dbtablesketch-server/src/features/assistant/` (`answer_events.rs`, `answering.rs`, `suggestion.rs`). Of part 2 `apps/web/src/lib/features/assistant-settings/`, `apps/web/src/lib/server-api/shown-provider-client.ts`, `apps/web/tests/server/` (`assistant-settings.spec.ts`, `fake-assistant-provider.ts`). Of part 1 `apps/web/src/lib/features/assistant/`, `apps/web/src/lib/features/design-preview/`, `apps/web/tests/server/assistant-steps.ts`.
- Open questions: none.
