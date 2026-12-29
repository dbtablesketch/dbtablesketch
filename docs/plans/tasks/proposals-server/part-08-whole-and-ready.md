# Part 8: The whole way, and ready

## Goal

A program reads a schema, proposes three changes, and a person applies them.

## Read first

1. This plan's README and part 7's Handoff.
2. AP-07.6, AP-01.3, AP-01.4, AP-09.1 and AP-11.3 in `docs/plans/acceptance/06-ai-api.md`.
3. The Handoffs of parts 1 to 7 (`git log -p docs/plans/tasks/proposals-server/README.md`).
4. The files the Code section names.

## Known facts

- AP-07.6 is about ids: the renamed column keeps its own, the new ones are those of the stored proposal.
- The tests that walk `V1_ROUTE_RULES` take the new routes along by themselves (`tests/v1_door.rs`, `v1_rights.rs`, `v1_errors.rs`); look that they really send T5 with a body and T6 with a proposal that is there.
- `scopeHints` in `apps/web/src/lib/i18n/api-token-messages.ts` says what Read and write does: it proposes changes now, but no page shows them yet. Leave the sentence true today and hand its next form to `proposals-panel`.
- `docs/plans/03-feature-scope.md` says what is ticked after which task.

## Code

Files: `crates/dbtablesketch-server/tests/v1_proposal_example.rs` (new), `crates/dbtablesketch-server/tests/v1_*.rs`, `crates/dbtablesketch-server/openapi/v1.json`, `docs/plans/09-core-interface.md`, `docs/plans/06-data-model.md`, `docs/plans/10-architecture.md`, `CHANGELOG.md` when a user would notice something.

1. **The example** as AP-07.6 has it, and the same patch in the description of the route, sent as it stands by a test.
2. **What waited**: AP-01.3, AP-01.4, AP-09.1, AP-10.1 and AP-11.3 over every row of T1 to T6.
3. **Sizes and times**: the image, and how long sending and applying take on 2,000 tables, in Handoff.
4. **The docs** as it was built. Handoff has, criterion by criterion, which test proves it; for `proposals-panel` the routes, the live message, how `first_changes` and `digest` go into `patch.review`; for `mcp-server` how to send a proposal with `sent_through` `mcp`; for `assistant-server` a proposal in its test data (AI-06.2).

## Steps

1. `git pull` on `feat/proposals-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every criterion of Base has a test that names it, or stands in Handoff as waiting for a named task.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The migration's number is still free on develop.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
