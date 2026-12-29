# Part 1: What the browser has

## Goal

A page can offer tools to an agent, and a browser without them notices nothing.

## Read first

1. This plan's README.
2. MC-08 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D35 in `docs/plans/04-decisions.md`.
4. Chrome's page about its imperative API, read again: https://developer.chrome.com/docs/ai/webmcp/imperative-api.md.txt (a copy of 2026-12-29 is `~/prefetch/dbtablesketch/webmcp/doc-imperative-api.md`).
5. The files the Code section names.

## Known facts

- In that copy the API is `document.modelContext`: `registerTool(tool, { signal })`, taken away by aborting the signal, with `getTools()` and `executeTool()` to look and call from the page. The draft standard has `window.toolManager`. Look at which of them the newest Chrome has, and support what a released browser has, not more.
- The flag for a person is `chrome://flags/#enable-webmcp-testing`. Whether Playwright's Chromium (`@playwright/test` in `apps/web/package.json`) has the API behind a start argument is unknown: find the feature's name in Chromium's source, and try it in CI, since no browser test runs here. If it does not, the tests bring a small stand-in for the API that keeps to the published shape, and Handoff says so.
- `load-change-review.ts` and its like show how code is loaded only when it is needed; `scripts/bundle-size.ts` checks the first load.
- The API is there in secure contexts only.

## Code

Files: `apps/web/src/lib/features/agent-tools/` (new: `browser-tools.ts` the adapter, `agent-tools-state.svelte.ts`, `load-agent-tools.ts`, `agent-tool.ts` the shape of a tool), `apps/web/tests/e2e/agent-tools-pages.ts` (new: steps for the tests), `apps/web/tests/e2e/agent-tools.spec.ts` (new).

1. **Look first**: what Chrome has now, its stage, the end of the trial, what other browsers say; correct D35 and its sources where they are out of date.
2. **The adapter**: is it there; offer a tool until a signal is aborted; an error of a tool becomes a text that begins with a code and says what to do next.
3. **Coming and going**: a set of tools belongs to one opening of a page or a diagram. After it has ended, a call that still arrives is refused.
4. **The check** in the first load: one condition, then the loader.
5. **Tests**: with the API a first tool is listed and called, and gone after leaving; without it no request for the code, no error, no message.

## Steps

1. `git pull` on `feat/webmcp`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Vitest covers the adapter, `agent-tools.spec.ts` names MC-08.6, and D35 says what the newest Chrome has.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The growth of the first load, in bytes, is in Handoff.
- Tick this part in README Status and rewrite README Handoff.
