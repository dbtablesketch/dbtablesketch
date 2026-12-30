# Part 10: Real clients, and ready

## Goal

Programs we did not write connect and work.

## Read first

1. This plan's README and part 9's Handoff.
2. MC-01.3 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. D31 in `docs/plans/04-decisions.md`, its sources on npm: look at the newest versions.
4. `docs/plans/08-releases.md`, Required checks.
5. The files the Code section names.

## Known facts

- `@modelcontextprotocol/client` speaks the newest revision, `@modelcontextprotocol/sdk` 2025-11-25, `@modelcontextprotocol/conformance` is the suite. Their licenses fit; `scripts/ci/licenses.ts` looks. They are run with Bun, and pinned.
- `server e2e` in CI has the built server and a database already: the clients go there, so no new required check is needed. A new job would want `sync-required-checks.ts` and develop in every open branch.
- The suite wants a server with test tools of its own (`test_simple_text` and others) for many scenarios. What is left out stands in a file with one reason each, and a scenario that is new in a later version fails until it is looked at.
- It is the first time that somebody else's reading of the protocol meets ours: leave time for what it finds.
- #1400 (`assistant-panel`) will probably merge into `develop` while this part runs. Merge `develop` in once it has, before the last run of the checks, so that both are tested together: the changelog, the landing page's comparison, `ci.yml` and `docs/plans/11-ui-architecture.md` are where they can meet.
- The optional arguments have a list of types (`["string", "null"]`), which some programs may not take: see what both clients and the suite say to it, and write the answer into Handoff.
- The packages of the clients and the suite are development dependencies with an exact version, and nothing of them goes into the app, the server or the image.
- This is the last part: wait for every check on the head commit, and only then run `gh pr ready`. Leave no turn open for the adviser in between.
- Begin with the check runs of `9927d0f4`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/tests/server/mcp-clients.spec.ts` or a script in `scripts/ci/` (what fits the job), `scripts/ci/mcp-conformance-left-out.json`, `package.json`, `.github/workflows/ci.yml` (the step), `docs/plans/09-core-interface.md`, `docs/plans/10-architecture.md`, `docs/plans/04-decisions.md` (the two (verify) of D31), `docs/plans/08-releases.md`, `CHANGELOG.md`.

1. **Both clients**: list the tools, read a schema, create a diagram, send a proposal, against the built server with a token.
2. **The suite** with the file of what is left out; a name in it that the suite does not have fails.
3. **The docs** as it was built, and the changelog's line.
4. **Handoff**, criterion by criterion which test proves it; for `mcp-setup-and-reference` the file `tools.json`, the address, what each program sends, and the release asset; for `proposals-panel` MC-04.3's browser half.

## Steps

1. `git pull` on `feat/mcp-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- MC-01.3 runs in CI and is named there; every criterion of Base has a test that names it, or stands in Handoff as waiting for a named task.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The size of the image is in Handoff beside part 1's.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
