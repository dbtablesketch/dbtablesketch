# Part 3: The server on each system

## Goal

Who downloads the server for their system gets one that works, not only one that was built.

## Read first

1. This plan's README and part 2's Handoff.
2. `.github/workflows/release.yml` and `docker.yml`.
3. `apps/web/playwright.server.config.ts`.
4. `docs/plans/08-releases.md`, Before 1.0.0.
5. The files the Code section names.

## Known facts

- `release.yml` builds five targets: Linux and macOS on Intel and ARM, and Windows. The Docker image is for `linux/amd64` and `linux/arm64`, which is what Docker Desktop on a Mac and on Windows runs.
- No beta has server files (owner, 2026-12-29), so nobody has used one yet.

## Code

- In `platforms.yml`: build or take the file for the system, unpack it as the download page says, check its SHA-256 with that system's own command, start it with an empty data folder, and run the server's specs against it (all on one shard set for each system; the biggest ones first if the time is short).
- On Windows look at paths with spaces and backslashes, file locks of SQLite while backing up, stopping the server, and the config file's place.
- The image on arm64 gets the same specs as the one on amd64, if a runner for it is free.
- The commands in `docs/wiki/self-hosting/` are run as they stand there, on the system they are for. `binaries.md` is gone until 1.0.0 (#1498): write it back, tested, if it is not back yet.

## Steps

1. `git pull` on `feat/every-platform`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The server's specs pass with the file for Windows, macOS and Linux
- Every command of the download page ran on its system
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
