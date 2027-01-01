# Part 1: Both names

## Goal

The app offers its tools to a browser with the new names, and to one with the old names as before.

## Read first

1. This plan's README.
2. `docs/plans/04-decisions.md`, D35, from One adapter to The trial.
3. `~/prefetch/dbtablesketch/browser-tools-162/definitions/`: Chromium's interface files of its main branch, read 2027-01-01 (`tool_manager`, `window_tool_manager`, `tool_manager_tool`, `tool`, `tool_source`).
4. The files the Code section names.

## Known facts

- `window.toolManager.registerTool(tool)` takes one argument, `{ name, execute, naturalLanguageProperties, signal }`. The signal is a field of the tool, not of a second argument.
- `naturalLanguageProperties` has `title` (may be left out), and `description`, `inputSchema` and `outputSchema`, all three required. Without `naturalLanguageProperties` a tool is for other pages only, and no agent sees it.
- `annotations` are inside `naturalLanguageProperties`: `effectHint` (`unknown`, `none`, `modifies`, `consequential`), `outputTrustHint` (`unknown`, `trusted`, `untrusted`) and `audienceHint` (`unknown`, `user`, `developer`).
- `execute(input, { signal })` gets the signal always. What it answers becomes JSON, so our text arrives as a JSON string; the schema of every answer is `{ type: "string" }`.
- By the draft the promise of `registerTool` is also rejected when the signal ends before the browser has answered. `offerTool` is already silent about that.
- `window.toolManager` is `[SecureContext]`, as the old name is.
- `load-agent-tools.ts` is in the first load: only the condition may grow there.

## Code

Files: `apps/web/src/lib/features/agent-tools/browser-tools.ts`, `apps/web/src/lib/features/agent-tools/load-agent-tools.ts`, `apps/web/src/lib/features/agent-tools/browser-tools.test.ts`; `apps/web/src/lib/features/agent-tools/agent-tool.ts` only if a field is missing for the annotations.

1. **The condition**: `"toolManager" in window || "modelContext" in document`. Say in the comment which Chrome has which.
2. **The adapter**: a type for each of the two shapes, one function for each that turns an `AgentTool` into the browser's (`offerToToolManager`, `offerToModelContext`), and `offerTool`, which takes the first the browser has (D2) and keeps its one `try` and its warning. `answerCall` stays as it is for both.
3. **The hints**: `effectHint` is `none` for a tool that only reads. For `open_schema` and `suggest_changes` choose between `modifies` and `unknown` by what the draft says of them (section on annotations in `definitions/webmcp-index.bs`, the draft itself) and by MC-08.3, and write the choice as a decision. `outputTrustHint` is `untrusted` where `answersWhatPeopleTyped`, else `trusted`. `audienceHint` is `user`.
4. **The unit tests**: the exact argument for the new names; only the new names are used when both are there; a browser with neither is offered nothing; a refused tool breaks nothing. Run the describe block for calling a tool against both shapes, with one table of stand-ins.

## Steps

1. `git pull` on `fix/browser-tools-162`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The unit tests name MC-08.1, MC-08.6 and MC-08.8 and cover the new names, the old ones, both and neither.
- Only the two files name the browser's API in `src`.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
