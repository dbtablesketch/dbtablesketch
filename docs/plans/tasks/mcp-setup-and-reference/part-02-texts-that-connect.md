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
