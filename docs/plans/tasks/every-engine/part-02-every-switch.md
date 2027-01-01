# Part 2: Every switch from one engine to another

## Goal

Somebody who switches a diagram gets SQL that runs.

## Read first

1. This plan's README and part 1's Handoff.
2. `crates/dbtablesketch-core/src/dialect_conversion/` and its TypeScript twin in `apps/web/src/lib/core/ts-core/dialect-conversion/`.
3. The pull request of #1594.
4. The files the Code section names.

## Known facts

- #1594 mends three things of the switch from PostgreSQL to MySQL on the branch `fix/mysql-conversion`; merge that branch in first if it is not in develop yet.
- Some fixtures of the job `sql` are switched before they run (`isSwitched`), but not every pair.
- Each fixture needs about a second on a server; keep the whole job near its time of today and share one database server among the tests, each with a database of its own.

## Code

- For each engine the job `sql` runs on: take the hard case fixture and each template of the four other engines and of its own, switch it, export it with and without sample data, run it.
- Switch there and back again: what had an exact match is as before, and what had none is in the Issues panel's list.
- Mend what fails in both cores, each with a small unit test. What the target cannot have is left out with a comment and a warning in the export, never silently.

## Steps

1. `git pull` on `feat/every-engine`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- 20 pairs are run in CI, each with the hard cases and the five templates
- A thing left out is named in the export's warnings
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
