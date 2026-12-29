# Part 1: A file of each release

## Goal

A diagram saved with any published release opens with everything in it.

## Read first

1. This plan's README.
2. DR-08 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`), DR-08.3.
3. `packages/file-format/fixtures/README.md`.
4. Workflows in `docs/plans/08-releases.md`, Prepare release.
5. The files the Code section names.

## Known facts

- A third beta (0.1.0-beta.3, milestone 0.4.0) is likely to be published while this task runs, before Prepare release copies the file. When it is there (`gh release list`), its file is added from its tag like the other two, by whichever part is running then.
- The releases are v0.1.0-beta.1 (format version 6) and v0.1.0-beta.2 (format version 8); the current format version is 8. `git show v0.1.0-beta.1:packages/file-format/fixtures/valid/every-field.dbts.json` gives the first one's file (`git fetch --tags` first).
- Both readers open files: `packages/file-format/src/read.ts` and the Rust core's `file_format::read_document`; `crates/dbtablesketch-core/tests/file_format_upgrades.rs` and `packages/file-format/src/file-format.test.ts` are the patterns, and `fixtures/` is walked by tests that may expect only the four folders.
- `release-prepare.yml` commits with `git commit --all`, which leaves out a new file: it needs `git add` of that path. Its dry run shows `git diff --stat`, which does not show a new file either.
- `scripts/version.ts bump` writes the new version; the file is copied after it, from the working tree.
- Prettier skips `packages/file-format/fixtures/`, and a change there runs the Rust jobs already.

## Code

Files: `packages/file-format/fixtures/releases/0.1.0-beta.1.dbts.json` and `0.1.0-beta.2.dbts.json` (new), `packages/file-format/fixtures/README.md`, `packages/file-format/src/release-files.test.ts` (new), `crates/dbtablesketch-core/tests/file_format_releases.rs` (new), `scripts/release/release-files.ts` with its test (new), `.github/workflows/release-prepare.yml`, `scripts/release/release-workflows.test.ts`, `docs/plans/08-releases.md`.

1. **The two files** from the tags, byte for byte.
2. **`missingFields(before, after)`** in a module that parts 2 and 3 use as well: walks the old JSON, matches list entries by `id` (without one by position), and gives the path of every value that is gone or different. The list of changes made on purpose (`autosave_seconds: null` before version 6) is an argument.
3. **Both readers**: every file in `releases/` opens without a warning, `missingFields` finds nothing, and written again it reads the same. The Rust test compares by its own small walk.
4. **The file of the workspace's version exists**, tested without the network; `release-files.ts missing <versions>` names the releases without one, for part 2's list from GitHub.
5. **Prepare release** copies the file for the new version (`release-files.ts add <version>`), shows it in the dry run and commits it.

## Steps

1. `git pull` on `feat/release-upgrades`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Tests in both languages name DR-08.3 and read every file of `fixtures/releases/`.
- A workflow test finds the copy and the `git add` in `release-prepare.yml`.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The files are equal to the ones at the tags (`git show` and `cmp`).
- Tick this part in README Status and rewrite README Handoff.
