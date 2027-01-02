# Part 4: Held for the release, and ready

## Goal

No stable release goes out that was not tested on all three systems.

## Read first

1. This plan's README and part 3's Handoff.
2. `.github/workflows/stable-publish.yml` and `scripts/release/release-decisions.ts`, how DR-08.5 looks for the Mac and Windows jobs.
3. The files the Code section names.

## Known facts

- Publish stable already refuses a commit on which the Rust tests did not run on macOS and Windows and pass (DR-08.5).

## Code

- `platforms.yml` starts on a push to `main` and by hand; the trigger for this branch goes. Publish stable looks for its gate on the commit as it does for DR-08.5, with the same words when a Mac is not free, and a way to go on after a run again.
- `08-releases.md`: the step, how long it takes, and what to do when it fails.
- A line in the docs of which systems and browsers are tested, where somebody would look for it.
- The pull request's description: what was found and mended, by system and browser.

## Steps

1. `git pull` on `feat/every-platform`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- A test shows that Publish stable refuses without the runs
- One full run on the head commit has passed on all systems
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
