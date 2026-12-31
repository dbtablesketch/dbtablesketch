# Part 1: API tokens, the REST API and agents

## Goal

Somebody with a program or an AI agent connects it to their server and knows what it can and cannot do.

## Read first

1. This plan's README.
2. `docs/plans/archive/docs-for-beta-3/README.md`, Rules for every part and Decisions (`sed -n`): how the pages are written.
3. What is new since the last beta: `git diff v0.1.0-beta.3 develop -- CHANGELOG.md | grep '^+- '`.
4. The Handoffs of `docs/plans/archive/api-tokens/README.md`, `api-reading`, `api-creating`, `mcp-server` and `mcp-setup-and-reference`.
5. The files the Code section names.

## Known facts

- The app's words are in `api-token-messages.ts` and `connect-an-agent-messages.ts`; the routes in `crates/dbtablesketch-server/src/features/`, the limits beside them.
- The admin's switch `api_open`, and the one that lets programs without a token make links, are instance settings: `self-hosting/accounts-and-settings.md` has the table of those.
- A token never applies, shares or deletes anything (PR-07.2, MC-04.6).

## Code

Files: `docs/wiki/ai-and-programs/meta.json`, `api-tokens.md`, `connect-an-agent.md` (new), `docs/wiki/meta.json`, `docs/wiki/self-hosting/accounts-and-settings.md`, `https-and-proxy.md` where a proxy matters.

1. **`api-tokens.md`**: making a token of one's own and a team's, the scopes, how long it lasts, where it is shown once, revoking; a first request with `curl`; reading a schema, short and in full; making a diagram from SQL, DBML or a document; the same request sent twice; limits and what an error says; the link to the reference.
2. **`connect-an-agent.md`**: the address, the settings for the four programs as the app shows them, what an agent can do and what it only proposes, links without a token, what goes wrong most often.
3. **The settings page** gets the new switches.

## Steps

1. `git pull` on `docs/docs-for-beta-4`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each example request was compared with a Rust test that sends the same, named in Handoff.
- Handoff has what the parts after this one can link to.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No page says that a program can change a diagram by itself.
- Tick this part in README Status and rewrite README Handoff.
