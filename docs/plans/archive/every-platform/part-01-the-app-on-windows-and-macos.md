# Part 1: The app on Windows and macOS

## Goal

What people do in the app works with the keys, files and fonts of their own system.

## Read first

1. This plan's README.
2. `.github/workflows/ci.yml`, the jobs `e2e` and `rust-desktop`.
3. `apps/web/playwright.config.ts`.
4. `apps/web/src/lib/commands/shortcuts.ts`.
5. `docs/plans/08-releases.md`, Before 1.0.0.
6. The files the Code section names.

## Known facts

- `navigator.platform` and the modifier keys are read in about 20 files of `apps/web/src` (shortcuts, selecting, panning, the canvas's keys). On a Mac the key is Cmd; tests that press Control there fail for that reason alone: Playwright's `ControlOrMeta` is made for it.
- Pull requests run no Mac job (owner, 2026-12-24), and GitHub may be short of Macs. So these runs are started by hand and for a stable release, never on each push.
- `workflow_dispatch` only works once the file is on the default branch. Until then the workflow also starts on a push to `feat/every-platform`; the last part takes that out.
- The pixel comparisons (`design-parity-*`) compare two pages in the same browser, so they may run anywhere, but they are slow: leave them on Linux.

## Code

- `.github/workflows/platforms.yml`: the project `app` on `windows-latest` and `macos-latest`, in as many shards as on Linux or fewer if Macs are short, the built app shared from one Linux job; it follows `scripts/ci/workflow-gates.ts` and ends with a gate `platforms passed`, and a report of what failed on which system.
- Windows also in Edge (`channel: "msedge"`), which is its own browser for linked files and for installing the app: the specs of files and of the offline app are enough.
- DR-08.8 in `acceptance/08-distribution-website.md`, unticked, with its count in `acceptance/README.md`.
- Read each failure: a fault of the app is mended in the app, a habit of the test in the test. Write into Handoff which was which.

## Steps

1. `git pull` on `feat/every-platform`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The app's specs pass on Windows and on macOS in one run
- No test is skipped on a system without a reason beside it
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
