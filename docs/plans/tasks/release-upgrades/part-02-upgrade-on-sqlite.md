# Part 2: The upgrade on SQLite

## Goal

The new server opens the data folder of every published release, and nobody has to sign in again.

## Read first

1. This plan's README and part 1's Handoff.
2. DR-08 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`), DR-08.1.
3. `scripts/release/smoke-test-binary.ts` (unpacking, free port, health).
4. `scripts/ci/docker-image-checks.ts` from `runContainerChecks` on (setting up, session, diagram).
5. The files the Code section names.

## Known facts

- A release has `dbtablesketch-<version>-x86_64-unknown-linux-musl.tar.gz` and `SHA256SUMS`. `scripts/release/github-api.ts` reads the API with `GITHUB_TOKEN`; the job needs `contents: read` only. Drafts are not published releases; the list has pages.
- Migrations: beta.1 ended at `0008_diagram_versions`, beta.2 at `0011_snapshots`; now it is 0021 or later. `0012_teams` moved the diagrams into places.
- Both betas have `/api/setup`, `/api/auth/*`, `/api/diagrams` with versions, and `/api/instance/settings`; sharing, snapshots and the playground came with beta.2. Read the routes and bodies of each at its tag: `git show v0.1.0-beta.1:crates/dbtablesketch-server/src/features/<feature>/dto.rs`.
- The new binary comes from the workspace: `cargo nextest` has built the debug one in `target/debug/`. It starts without the app in it and answers only `/` with 503.
- The job does its steps only when Rust changed; the scripts of this task have to count as an input of the Rust jobs.
- `0.1.0-beta.3` is published soon, from a `develop` without this branch. Once it is there, develop's version is `0.1.0-beta.3`, and the test "the workspace's version has its file" fails after develop is merged in, until its file is added from its tag.
- A release that is being published has a GitHub release before its archives are attached: such a release is no fault of the upgrade. Say in the error that its files are not there yet.
- Hold your first push until the jobs on the starting commit have ended, since they are the first run of part 1's tests.
- Begin with the check runs of `95a7262f`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `scripts/release/published-releases.ts`, `scripts/release/release-upgrades.ts` with their tests (new), `.github/workflows/ci.yml` (job `server-postgres`), `scripts/ci/changes.ts`, `scripts/ci/workflow-gates.test.ts`.

1. **The list**: every published release, betas too, newest last, none left out silently: an empty list, a release without its archive or a wrong checksum fails and names it.
2. **What is made** in the old server, over its API: the admin, a second account when the release lets one sign up, instance settings that are not the defaults, one diagram from the release's own file (part 1), a second one saved twice with a named version, and from beta.2 on a share link and a snapshot. A release says by its version what it can do; one that comes later is taken to have everything the last one has.
3. **Read before**: session, list, each document, versions with their documents, settings, shared view and snapshot.
4. **Stop** the old server with SIGTERM and wait for its end; start the new one on the same folder.
5. **Read again** with the same cookie and compare with `missingFields`; then save one diagram, so that writing works too.
6. **A summary line** for each release; the first difference fails with its path and never with a value of a secret.

## Steps

1. `git pull` on `feat/release-upgrades`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CI's log shows both betas upgraded on SQLite.
- Unit tests that name DR-08.1 cover the list, the checksum, the comparison and a difference that has to fail.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The time the job took before and after is in Handoff.
- Tick this part in README Status and rewrite README Handoff.
