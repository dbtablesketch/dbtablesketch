# Part 2: Texts that really connect

## Goal

A copied text works, and a changed one that would not fails CI.

## Read first

1. This plan's README and part 1's Handoff.
2. MC-05.4 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. The Handoff of `docs/plans/archive/mcp-server/README.md` about real clients in CI.
4. The files the Code section names.

## Known facts

- `mcp-server` runs the real clients as Playwright specs on Node in the `server e2e` jobs (`apps/web/tests/server/mcp-clients.spec.ts`, D34 of its plan), with the official client packages as pinned development dependencies of `apps/web`: the connection of this part is a spec beside it, with the same helpers (`api-token-steps.ts`), and needs no new job.
- Placeholders differ (`${NAME}`, `${env:NAME}`, the name of a variable in a field, `${input:...}`): the test replaces what that program's documentation says, and nothing else.
- Bun parses TOML itself, but Playwright runs on Node and Vitest may too: look at which runtime a test has before relying on `Bun.TOML`. Add a package for it only when there is no other way, pinned and under a license that fits.
- Begin with the check runs of `0413701b`. This handover commit is only local, so that its run goes on: your first push takes it along and cancels the run. Before that push read once more what has failed there, and push as rarely as you can.
- The adviser read the pages again: the third program is Grok Build since 2026-11-30 and still reads `.cursor/mcp.json` with `${env:NAME}`; VS Code's Copilot harness reads `${NAME}` in header values and has no `${input:...}`. D5 and D6 stand, so the `${input:...}` in this part's Known facts is void.
- The real clients are Playwright specs on Node in the `server e2e` jobs (`mcp-clients.spec.ts`): put the connection of this part beside them, without a new job.
- For Codex the test has to make the header `Authorization: Bearer <value>` from `bearer_token_env_var` itself, as its documentation says; that is the one place where the test knows more than the text.
- `assistant-panel` (#1400) has not merged yet, and the fold of `mcp-server` (#1421) moves its plan to `docs/plans/archive/mcp-server/`; until then it is in `docs/plans/tasks/mcp-server/`. Do not merge `develop` in only for that.
- Begin with the check runs of `0413701b`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/api-tokens/agent-setup-texts.test.ts`, `apps/web/tests/server/agent-setup-texts.spec.ts` (new, beside `mcp-clients.spec.ts`).

1. **Parse** each text as JSON or TOML, and compare its fields with the documentation's.
2. **Put the value in** as the program does, connect with the address and the header it finds, list the tools.
3. **A wrong one** fails: a test with a changed header name.

## Steps

1. `git pull` on `feat/mcp-setup-and-reference`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- MC-05.4 has a test that names it for each of the four.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The value of the token is in no log of the CI job.
- Tick this part in README Status and rewrite README Handoff.
