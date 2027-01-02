# Part 3: The release refuses

## Goal

A stable release cannot be cut by mistake.

## Read first

1. This plan's README and part 2's Handoff.
2. DR-08 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. `docs/plans/08-releases.md`, Before 1.0.0.
4. `scripts/release/release-decisions.ts`.
5. Part 2's Handoff.
6. The files the Code section names.

## Known facts

- `release-prepare.yml` runs `release.ts readiness` before it knows the version; the kind of release is in the input `bump`. Only `stable` is refused for features, and a dry run is refused in the same way (DR-04.4's rule: a dry run shows whether a real one would be).
- The status of each feature is in the table of `docs/plans/acceptance/README.md`, with its phase; `parseReadmeStatus` in `scripts/acceptance.ts` reads it. "Phase 0 to Phase 4b" is every phase before Phase 5: compare how the phases are written there (1b, 4b).
- DR-08 and WS-03 are features themselves and are accepted by a fold after the last beta. So the refusal names them until then, which is right.
- `publish stable` runs when CI has ended on `main`, with that run's id at hand (`github.event.workflow_run.id`). The jobs of a run have `labels`, the runner's names, in the REST API: `gh api repos/{owner}/{repo}/actions/runs/<id>/jobs`. The workflow needs `actions: read` for it (D4).
- A push to `main` without a change of Rust would leave both jobs with nothing to do. The merge of `develop` for 1.0.0 has changes; for a later stable without any the refusal would hold for ever. So on `main` the two jobs always run their tests.
- `binaryReleasePlan` and `releaseAssetProblems` in `release-assets.ts` decide what a release has: for the channel `stable` every target is needed, and `release verify` looks at what was published.
- When no Mac is free the job waits up to a day and then fails: the release is started again by running the failed job once more, which has to work without a new commit.
- In place of the line above that the runs come before this part's own work: do this part's work first, it needs none of them. Look at both runs right before you end. What has failed by then is mended here; what is still open stays in Handoff for the next part.
- **Commit, and do not push** while run 53106711026 is open, since a push cancels it.
- Do not wait or watch for CI.

## Code

Files: `scripts/release/release-decisions.ts`, `release.ts`, `github-api.ts`, `release-assets.ts` with their tests, `.github/workflows/release-prepare.yml`, `stable-publish.yml`, `release.yml`, `ci.yml`, `scripts/release/release-workflows.test.ts`, `docs/plans/08-releases.md`.

1. **`findUnfinishedFeatures(status)`** and its step in Prepare release for `stable`, with each feature's ID, name and status in the message.
2. **`findUntestedSystems(jobs)`** and its step in Publish stable, in the dry run too.
3. **`release.yml`** refuses a stable without the files of every target, before anything is attached.
4. **The way of the release** in `08-releases.md`, step by step as it will be done: last beta, fold, Prepare release, Promote, `main` as the default branch, Publish, and what to run again after which failure.

## Steps

1. `git pull` on `feat/stable-release`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DR-08.4 and DR-08.5 have tests that name them, each with a case that is refused and one that is not.
- A dry run of Prepare release with `stable` from `develop` is the adviser's after the merge: Handoff has the command and what it should print.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A beta is refused for none of it.
- Tick this part in README Status and rewrite README Handoff.
