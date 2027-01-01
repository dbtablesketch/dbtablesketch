# Part 2: In the browser

## Goal

The pages' tools come, answer and go in a browser with the new names.

## Read first

1. This plan's README and part 1's Handoff.
2. `apps/web/tests/e2e/agent-tools-pages.ts` and `apps/web/tests/e2e/agent-tools-in-browser.spec.ts`.
3. `apps/web/tests/e2e/agent-tools-whole-steps.ts`, for the four tools.
4. The files the Code section names.

## Known facts

- Playwright 1.65.1 has Chromium 159, whose source has no `window.toolManager` and no `WebMCPv2`. So these tests need a stand-in for the browser's side; say so in its comment, with the start argument that takes its place later (`--enable-blink-features=WebMCPv2`).
- The browser's own API for the old names is real in the existing tests. They stay as they are.
- An agent reads the tools with `new ToolSource(window).tools` and calls one with `tool.execute(input)`, which answers the JSON value.
- CI is full: if the run on part 1 has not ended when your spec is written, commit, do not push, and say so in Handoff; the adviser pushes.
- Begin with the check runs of `ef995d82`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: new `apps/web/tests/e2e/agent-tools-new-names.spec.ts`, new `apps/web/tests/e2e/new-tool-names.ts` with the stand-in.

1. **The stand-in**: an init script that gives `window.toolManager` and `window.ToolSource` as the definition has them. It refuses what the browser refuses: a missing `description`, `inputSchema` or `outputSchema`, a name that is taken, a signal that has ended, a hint that is not in the list. It sends input and answer through JSON, and takes a tool away when its signal ends.
2. **The tests**, each named by its criterion: the start page offers `open_schema`, and opening a schema with it shows the diagram; a diagram offers the other three, and they go when it is left; `get_schema` answers the diagram's text; `suggest_changes` opens the review and changes nothing; with both names there, the old one is offered nothing.
3. **Without either**: `agent-tools.spec.ts` covers it. Leave it.

## Steps

1. `git pull` on `fix/browser-tools-162`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The new spec file passes in CI, and the existing `agent-*.spec.ts` files pass unchanged.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
