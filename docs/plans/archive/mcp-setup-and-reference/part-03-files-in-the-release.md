# Part 3: The files in a release

## Goal

A release says by itself what its API and tools are.

## Read first

1. This plan's README and part 2's Handoff.
2. WS-08.1, WS-08.3 and WS-08.6 in `docs/plans/acceptance/08-distribution-website.md` (`grep -n`).
3. `docs/plans/08-releases.md`, the assets of a release.
4. The files the Code section names.

## Known facts

- `scripts/release/release-files.ts`, `release-assets.ts` and the manifest with its schema say which files a release has; `.github/workflows/release.yml` makes `SHA256SUMS`. Since #1350 the releases before 1.0.0 have no binaries: look at which files are left and that a hash list is still made.
- `website/scripts/fetch-shown-release.ts` picks the release and `website/lib/download/shown-release.ts` reads it; the fixtures are in `website/scripts/fixtures/releases/`.
- The fetched files are generated ones: ignored by git, and made again by each build.
- Without the network a build has to work as it does today for `/download/`.
- Begin with the check runs of `d804b79c`: the tests of parts 1 and 2 run there for the first time. This handover commit is only local, so that the run goes on. **Do not push before that run's `server e2e`, `e2e`, web tests and `rust tests (SQLite)` jobs have ended**: build this part first, look then, fix what failed there in a commit of its own, and push once. The queue of CI is long today. When they have not ended when you are done, wait for them in a background shell.
- `scripts/release/release-files.ts` has nothing to do with a release's assets: it keeps one `.dbts.json` for each version (DR-08.3). The assets, the manifest and `SHA256SUMS` are in `release-assets.ts` and in the job `publish` of `release.yml`; the check of all of them is in `verify`.
- The betas before 1.0.0 come as the Docker image alone (#1350): look at what `publish` does then. The two files have to be in such a release too, with a `SHA256SUMS` for them, and `/download/` must not take them for files of the server.
- The bytes come from the tag's own checkout: `crates/dbtablesketch-server/openapi/v1.json` and `crates/dbtablesketch-server/mcp/tools.json`.
- Begin with the check runs of `d804b79c`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `scripts/release/release-files.ts`, `scripts/release/release-assets.ts`, the manifest's schema and their tests, `.github/workflows/release.yml`, `website/scripts/fetch-shown-release.ts`, `website/lib/reference/load-reference-files.ts` (new), fixture releases with neither, one and both files.

1. **The release** has both files, the bytes of the tag, in the hash list.
2. **The site** reads them, checks the hash and the form, and fails with a sentence that names the file.
3. **A release without them** gives no error and no page.
4. **A published release** starts the website's run as WS-07.6 has it: the workflow test reads the order.

## Steps

1. `git pull` on `feat/mcp-setup-and-reference`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- WS-08.1 has unit tests that name it, with a wrong hash and a file that is something else.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A dry run of the release script shows both files.
- Tick this part in README Status and rewrite README Handoff.
