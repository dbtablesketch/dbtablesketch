# Part 2: Windows and macOS again

## Goal

What broke on Windows and macOS since 2026-12-29 is found and mended before anything is promoted.

## Read first

1. This plan's README and part 1's Handoff.
2. DR-08 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. `docs/plans/08-releases.md`, Before 1.0.0.
4. D33 in `docs/plans/04-decisions.md`, The files for Linux, macOS and Windows come last.
5. The files the Code section names.

## Known facts

- The job `rust-desktop` in `ci.yml` runs the tests on both systems on `main` alone, and says elsewhere that there is nothing to do. For this branch its condition takes the branch's name as well, in one place, and the last part takes that out again.
- Seen once on Windows: a stack overflow in `every_invalid_fixture_has_its_messages`, whose main thread has 1 MB there.
- `gh workflow run release.yml` builds all five files by hand; read its first lines for the inputs and what it does without a tag. A dry run uploads nothing. `-f tag=v<beta>` builds for a beta that is out: that attaches files to a release and is not wanted here.
- Since 2026-12-29 the server got API tokens, the assistant's provider client, proposals, MCP and more: paths, line ends in fixtures, clocks and ports are what usually differs.
- GitHub often has no free Mac for a long time. The tests on Windows do not wait for it: work on what is there, and write in Handoff what has not run yet.
- `smoke-test-binary.ts` starts each file on its own system and asks a few routes. It should ask one of `/v1` and `/mcp` as well by now.
- One build on the laptop needs `cargo clean` afterwards, and nothing here can be tried on it but macOS's `cargo check`.
- This part may start the jobs it needs by themselves. Most of CI waits in a long queue: put the condition for this branch in first and push that, then look for a way to run the two systems' tests alone while you mend (a workflow run by hand with only those jobs, or a dry run of `release.yml`), and do not push again for each small thing.
- `macos` runners may take long: go on with Windows, and when only macOS is left, end the part and name what has not run.
- Begin with the check runs of `5dd9e2a5`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `.github/workflows/ci.yml`, `scripts/ci/workflow-gates.test.ts`, `scripts/release/smoke-test-binary.ts` with its test, whatever fails.

1. **Both jobs on this branch**, and their failures mended one by one, each in a commit of its own.
2. **A dry run of `release.yml`** from this branch with all five files, the smoke tests on each system, and the sizes in Handoff.
3. **What a person sees first**: a macOS file that is not signed is held back by the system. `docs/wiki/self-hosting/binaries.md` (part 6) has to say what to do, so write down the exact message and the way around it that Apple documents, with the source.

## Steps

1. `git pull` on `feat/stable-release`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- One CI run on the branch has both jobs passed on their own systems; its number is in Handoff.
- One dry run of `release.yml` has five files that passed their smoke test; its number is in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No test is left out on a system without its reason beside it.
- Tick this part in README Status and rewrite README Handoff.
