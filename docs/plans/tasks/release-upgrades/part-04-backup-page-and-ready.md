# Part 4: The backup page's commands, and ready

## Goal

Whoever follows the page word for word gets their server back.

## Read first

1. This plan's README and part 3's Handoff.
2. DR-08 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`), DR-08.2.
3. `docs/wiki/self-hosting/backup-and-upgrade.md`.
4. With Compose in `docs/wiki/self-hosting/database.md`, Start it in `docs/wiki/self-hosting/docker.md`.
5. The files the Code section names.

## Known facts

- The commands name `dbtablesketch` for the container, `dbtablesketch-data` for the volume and `ghcr.io/shibbirweb/dbtablesketch:beta` for the image, and they write into the current folder. The job has built `dbtablesketch:check`.
- `docker compose pull` and `docker pull` fetch the published beta. So the old server is that one, pulled by the page's command; afterwards the built image gets the same tag, and `up -d` or `docker run` takes it. After a release both may be the same version: then going back is from the build to the release of the same version, and the refusal of part 3 does not come.
- Whether the image can be pulled without logging in: (verify) first. The job must not log in (`docker-workflow.test.ts`).
- The Compose file stands in the docs as a `yaml` block. Port 8080 is used by the smoke spec's container in the same job: run after it was removed, or before it starts.
- A page that changes only in `docs/wiki/` does not run the image job today; `dockerPatterns` leaves docs out on purpose, so only the pages read here are added.
- First of all the log of `server tests (PostgreSQL 15)` on the starting commit: two `ok` lines for each beta. Wait for that job before your first push.
- `0.1.0-beta.3` is being made today, once `develop` is green. When GitHub has it (`gh release view v0.1.0-beta.3`), add its diagram file from its tag, and merge develop, whose version is the beta's then. The image `ghcr.io/shibbirweb/dbtablesketch:beta` changes with it.
- This is the last part: it waits for every check on the head commit and then runs `gh pr ready`.
- Begin with the check runs of `19ad8884`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `scripts/ci/backup-page.ts` with its test (new), `.github/workflows/docker.yml` (job `image`), `scripts/ci/changes.ts`, `scripts/ci/docker-workflow.test.ts`, `docs/plans/08-releases.md`, `CHANGELOG.md` only when a person notices something.

1. **Reading the page**: the `sh` blocks by their headings (SQLite in Docker, PostgreSQL, Restore it, Upgrade). A heading or block that is gone fails and names it, so the page cannot change without the check.
2. **SQLite**: start as `docker.md` says, make an admin, diagrams, a version and settings, back up, change one diagram and delete another, restore, and compare with `missingFields`: the server is as it was, and the deleted one is back.
3. **PostgreSQL with Compose**: the same with the file of `database.md`.
4. **Going back**: back up the published release, upgrade to the build, restore, start the published one again, and everything of before the upgrade is there.
5. **Clean up** containers, volumes and the folder, also after a failure.
6. **A wrong command** on the page is corrected on the page, with a line in the changelog.

## Steps

1. `git pull` on `feat/release-upgrades`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- CI's log shows both restores and the way back, with the commands as the page has them.
- Tests name DR-08.2 and fail when a block is missing.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The time `docker image` took before and after is in Handoff.
- No image was pushed and no registry logged in to.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
