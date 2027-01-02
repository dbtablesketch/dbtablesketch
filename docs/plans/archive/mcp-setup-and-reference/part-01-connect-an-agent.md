# Part 1: Connect an agent

## Goal

A person with a token copies a few lines and their agent is connected.

## Read first

1. This plan's README.
2. MC-05 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D31 in `docs/plans/04-decisions.md`, Sign-in, and its sources: read the four pages again.
4. The files the Code section names.

## Known facts

- The page is `apps/web/src/lib/features/api-tokens/own-api-tokens.svelte` with a start page of its own (`own-api-tokens-start-page.svelte`); the team's page has other tokens and does not get the section.
- `api_open` off closes `/v1` and `/mcp`: how the page learns that is there from `api-tokens`; with it off the section is gone.
- The address is the instance's public one (`DBTABLESKETCH_PUBLIC_URL`'s value, as other links use it), with a path before it when the server is under one.
- The third program's documentation was seen under another name on 2026-12-28 (D31, Sources): use the name its page has now.
- Copy buttons exist (`copy-text-button.svelte` in the discussions, one for a new token): use one.

## Code

Files: `apps/web/src/lib/features/api-tokens/connect-an-agent.svelte`, `apps/web/src/lib/features/api-tokens/agent-setup-texts.ts` and its test (new), `apps/web/src/lib/features/api-tokens/own-api-tokens.svelte`, `apps/web/src/lib/i18n/` for its texts, the page of the design preview, `apps/web/tests/server/connect-an-agent.spec.ts` (new).

1. **The texts** by one function of the address, for each program: file, content, and where it goes.
2. **The tabs** by keyboard, the choice remembered in this browser.
3. **What to do first**: make a token with Read or Read and write, put it in the variable; the password prompt in VS Code.
4. **Not there** with `api_open` off, in the static build and on the team's page.

## Steps

1. `git pull` on `feat/mcp-setup-and-reference`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- MC-05.3 and MC-05.5 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The clipboard has exactly the shown text.
- Tick this part in README Status and rewrite README Handoff.
