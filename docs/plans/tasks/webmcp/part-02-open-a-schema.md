# Part 2: Open a schema

## Goal

An agent that wrote a schema puts it on the screen, and nothing that was there is lost.

## Read first

1. This plan's README and part 1's Handoff.
2. MC-08.1 and MC-08.5 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. PG-04 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
4. The files the Code section names.

## Known facts

- `openDiagramLink` (`apps/web/src/lib/features/diagram-links/open-diagram-link.ts`) makes a new unsaved diagram of a link's SQL, DBML or changes in a short core session, and says why it cannot; the start page then opens the file. `readDiagramLink` works on an address, so the step after it is the one to share. On a server's tools page `readToolVisitor` decides where a draft opens.
- An empty diagram is filled by the import into the open diagram (IM-13) for SQL and DBML and by `session.applyPatch` for changes; each is one undo step already. Whether it is empty is asked again right before: with live editing somebody else may have added a table meanwhile.
- `hasContent` is false for a text without a table: nothing is opened then.
- The import's reading has warnings and skipped statements with their lines: the answer names the first 20 and how many more there are, as MC-04.1 does.
- Small, first: `void import("./agent-tools-state.svelte.ts").then(...)` in `load-agent-tools.ts` has no `catch`, so a page whose network is gone gets an unhandled rejection. Swallow it as the other loaders for things nobody asked for do; MC-08.6 wants no error.
- `change-review` is merged and its plan is in `archive/` soon: develop needs no merge here, since this branch starts from it.
- `open_schema` on the design preview's tools pages: no. A preview page opens nothing, so it gets no tool; the frame takes that from whoever renders it.
- In the editor `open_schema` is offered only while the diagram is empty and the person may edit it, so `AgentPage`'s part for a diagram needs both; `suggest_changes` (part 3) needs the second.
- The dialect of an open, empty diagram: `dialect` that differs from it converts nothing, since there is nothing. Take what the import into an open diagram does today, and say in the answer which dialect the diagram has.
- Texts of the four tools follow Chrome's advice in `~/prefetch/dbtablesketch/webmcp/doc-best-practices.md`: what it does and when to call it, short, no list of fields that the schema has already.
- Begin with the check runs of `1baf51f5`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/agent-tools/open-schema.ts` (new), `apps/web/src/lib/features/diagram-links/open-diagram-link.ts` (what both use), the start page, `apps/web/src/lib/features/tools/tools-page-frame.svelte`, `apps/web/src/lib/features/shell/diagram-editor.svelte`, `apps/web/tests/e2e/agent-open-schema.spec.ts`, `apps/web/tests/server/agent-open-schema.spec.ts` (new).

1. **The input**: exactly one of `ddl`, `dbml`, `patch`, and `dialect` with the document's names; anything else is refused by name.
2. **A new diagram** from the start page and the tools pages, unsaved, also on `/draw` and signed in on a server.
3. **The empty diagram** that is open: filled in one undo step, refused with a word about `suggest_changes` once it has an object.
4. **The answer**: number of tables, what was not kept, that nothing is saved yet. What cannot be read: the reason with its line, and nothing opened.

## Steps

1. `git pull` on `feat/webmcp`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- MC-08.5 has Playwright tests on both builds.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A diagram with one note and no table counts as not empty.
- Tick this part in README Status and rewrite README Handoff.
