# Part 6: A link without an account

## Goal

A schema becomes a link that opens in the browser, and nothing of it stays behind.

## Read first

1. This plan's README and part 5's Handoff.
2. MC-02 and AP-10.5, AP-10.6 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. PG-04 in `docs/plans/acceptance/07-platform.md`.
4. D31 in `docs/plans/04-decisions.md`, The tool without sign-in.
5. The files the Code section names.

## Known facts

- `make_diagram` (`crates/dbtablesketch-server/src/features/diagram_making/`) reads each kind on a thread of its own, in the queue of AP-10.6, and stores nothing by itself: the number of tables, the refusal with its line and the bounds come from it.
- What `?driver=` takes, and how the page reads the part after `#`: `apps/web/src/lib/features/tools/` and the routes that open links; the app's `#dbml=` without `driver` reads a text as MySQL and ignores its `database_type` (Handoff of `api-creating`), so the link names the dialect that was found whenever there is one.
- Percent-encoding by hand over UTF-8 bytes: only `A-Z a-z 0-9 - . _ ~` stay. The length counts the whole link.
- Settings of the instance: `api_open` is the pattern from the migration to the page (`archive/api-tokens/`). The page of the settings gets the switch with a sentence on what it opens: that is the one file of `apps/web` this plan touches, and its test is a server test of the browser.
- With `mcp_anonymous` on, a request without `Authorization` comes in as nobody, and one with a wrong token is still 401. Its count is the client's address.
- The log: part 3's test with a marker in each kind of input, and a search through every table of the database.
- `assistant-panel` (#1400) changed the instance settings page too (its section Assistant, `docs/plans/archive/assistant-panel/` on that branch) and merges soon. Keep the change for `mcp_anonymous` small and in the section that has `api_open`, so that the merge is easy. It has no migration, so 0028 is free.
- The step `mcp-codes-met` and the job `acceptance` have not run on this branch yet. Look at them first in the check runs of the starting commit. If the Rust jobs there have not ended when you are ready to push, wait up to ten minutes for them and push then either way: your run has all of these tests again.
- `mcp_anonymous` lets strangers use the server's time: look that a call without a token is held by the queue of the imports and by the limit for an address, and that only this one tool can be reached, whatever name is called.
- Begin with the check runs of `d664345f`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/mcp/tools/visualize_schema.rs`, `crates/dbtablesketch-server/src/features/mcp/schema_link.rs` (new), `crates/dbtablesketch-server/src/features/mcp/routes.rs`, `crates/dbtablesketch-server/src/features/api/token_bearer.rs`, `crates/dbtablesketch-server/src/features/instance/` and its adapters, `crates/dbtablesketch-server/migrations/` when the settings need one, the instance settings of `apps/web/src/lib/features/settings/` with their messages, `crates/dbtablesketch-server/tests/mcp_visualize_schema.rs`, `crates/dbtablesketch-server/tests/mcp_anonymous.rs`, `apps/web/tests/server/mcp-link.spec.ts` (new).

1. **The link** for `ddl`, `dbml` and `patch`, exactly one of them; `link_too_long`, `invalid_schema` with its line.
2. **The characters** of MC-02.2 in a comment, read back.
3. **`mcp_anonymous`**: off, on, with a wrong token; the list then has this one tool, and any other name is unknown.
4. **Without a public address**: the path, and what the admin has to set.
5. **In the browser**: each of the three links opens with the tables, columns and relationships of the input.

## Steps

1. `git pull` on `feat/mcp-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- MC-02.1 to MC-02.6 have tests that name them; MC-06.3 has its half for this tool.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The setting's sentence says that strangers can then use the server's time.
- Tick this part in README Status and rewrite README Handoff.
