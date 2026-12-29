# Part 3: The upgrade on PostgreSQL

## Goal

Both databases upgrade alike, and going back by mistake breaks nothing.

## Read first

1. This plan's README and part 2's Handoff.
2. DR-08 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`), DR-08.1.
3. Upgrade and Going back in `docs/wiki/self-hosting/backup-and-upgrade.md`.
4. The files the Code section names.

## Known facts

- The job has PostgreSQL 15 at `localhost:5432` with a password made for the run; each release gets an empty database of its own, dropped afterwards. `DBTABLESKETCH_DATABASE_URL` chooses it.
- The binaries of the betas are static and speak PostgreSQL (SV-07); whether each really takes the address: try it in CI.
- An older binary refuses a newer database with `was migrated by a newer version` (`crates/dbtablesketch-server/src/infrastructure/db/mod.rs`) and changes nothing.
- PostgreSQL's `jsonb` would order keys anew: the comparison goes by name, never by text.
- First of all the log of `server tests (PostgreSQL 15)` on the starting commit: both `ok` lines, and the time of the job. Wait for that job before your first push, since your push cancels it.
- For a few minutes while a beta is being published its files are not on GitHub, and the step fails on every branch. `0.1.0-beta.3` comes today: when only that is the reason, run the job again later.
- When `0.1.0-beta.3` is out before this part ends, add its diagram file from its tag here. Its upgrade then runs too.
- Begin with the check runs of `decc3432`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `scripts/release/release-upgrades.ts` with its test, `.github/workflows/ci.yml` (job `server-postgres`).

1. **The database as an argument**: a data folder or a URL; everything else is the code of part 2.
2. **Each release on both**, one after the other, with the database in the summary line.
3. **Back by mistake**: after the upgrade the old binary is started once more on the new data. It has to end with an error that says why, and the new server then still reads everything.
4. **The files of all releases**: `release-files.ts missing` with the list from GitHub, so a published release without a file fails here (DR-08.3).
5. **A release in the making**: on the release pull request the workspace has the new version and GitHub not yet; that must pass.

## Steps

1. `git pull` on `feat/release-upgrades`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CI's log shows both betas upgraded on both databases, and the refusal of each old binary.
- Tests name DR-08.1 for PostgreSQL and DR-08.3 for the list.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No connection address with its password is in the log.
- Tick this part in README Status and rewrite README Handoff.
