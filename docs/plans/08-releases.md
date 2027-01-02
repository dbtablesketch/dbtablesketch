# 08 - Branches, versions and release channels

Status: draft (2026-11-29)

Copied from our SendMock project
(`https://github.com/shibbirweb/sendmock/blob/develop/docs/plan/16-website-and-releases.md`
Part 2, its workflows under `.github/workflows/` and `scripts/version.ts`),
adapted to DBTableSketch. Releases are cut by workflows, never by hand.

## Branches

| Branch | Role |
| --- | --- |
| `develop` | Beta line. All pull requests target it. Default branch until the first stable release |
| `main` | Stable line. Only receives merges from `develop` when a stable release is promoted. Default branch after the first stable release |
| `release/vX.Y.Z[-beta.N]` | Short-lived branches opened by the release workflows |
| `feat/*`, `fix/*`, `docs/*`, `chore/*` | Normal work, merged into `develop` by pull request |

Branch protection on `develop` and `main`: pull requests only, every check
must pass.

## Required checks

As in SendMock:
- Every job reports on every pull request: path filtering happens in a first
  `changes` job, and unaffected jobs run as fast no-ops instead of being
  skipped (a skipped required check would block merging forever)
- Each workflow ends with a `passed` gate job that fails unless every other
  job succeeded or was skipped
- Every check is marked required in a repository ruleset, and the ruleset's
  code scanning rule requires CodeQL results (a pull request that adds a
  code scanning alert cannot merge)
- Pull requests are merged with a merge commit, never squashed or rebased,
  so the branch's commit history is kept (decided 2026-11-29). Every commit
  lands on `develop`, so a CI job checks that the title and every commit
  message follow the commit format; the merge commit takes the pull
  request title. `develop` into `main` is a merge commit too
  (`12-phase-0.md`, W10)
- A test keeps workflows following these rules
- The official MCP clients and the conformance suite are pinned development
  dependencies of `apps/web` and run in the `server e2e` jobs (MC-01.3). A new
  version of the suite fails there for each scenario the server does not pass,
  until it is fixed or stands with its reason in
  `scripts/ci/mcp-conformance-left-out.json`

## Versioning

- SemVer: betas `X.Y.Z-beta.N`, stables `X.Y.Z`
- Source of truth: the workspace `Cargo.toml` `[workspace.package] version`.
  `scripts/version.ts` (Bun) keeps every copy in sync (crates, `Cargo.lock`,
  `apps/web/package.json`, `website/package.json`, `packages/ui`, Docker
  labels); CI fails when they disagree
- The version is worked out, never typed: a person only picks the kind of
  release in the Prepare release workflow

### Bump choices

| `bump` | From stable `0.3.1` | From beta `0.4.0-beta.2` |
| --- | --- | --- |
| `beta` | next version the commits call for: `0.3.2-beta.1` (only `fix:`), `0.4.0-beta.1` (any `feat:`), `1.0.0-beta.1` (`feat!:` / `fix!:`) | `0.4.0-beta.3` |
| `patch` | `0.3.2-beta.1` | refused |
| `minor` | `0.4.0-beta.1` | refused |
| `major` | `1.0.0-beta.1` | `1.0.0-beta.1` |
| `stable` | refused (no beta to finish) | `0.4.0`, only when the beta is published and nothing untried landed on top |

Edge cases:
- No `v*` tag yet: the current version counts as stable `0.0.0`, so the
  first beta, made with `minor`, is `0.1.0-beta.1`
- `beta` is refused in both columns when no `feat:` or `fix:` commit (or
  their `!` forms) landed since the last tag: there is nothing for users to
  try. `docs:`, `test:`, `chore:`, `ci:` and `refactor:` commits never call
  for a release

Every stable goes through at least one beta. Release scripts read every `v*`
tag, not only tags reachable from the current branch.

## Changelog

[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format, written by
hand:
- Every user-visible change adds a line under `## [Unreleased]` in
  `CHANGELOG.md` in the same pull request, under `### Added`, `### Changed`,
  `### Fixed`, `### Removed` (plus `### Breaking changes` and
  `### Upgrade notes` when needed), written for users
- Docs, tests, chores, CI and refactors add nothing
- A beta's release notes are the `[Unreleased]` section as it is; Prepare
  release refuses a beta while it is empty
- A stable dates the section (`## [x.y.z] - YYYY-MM-DD`) and adds a new empty
  `[Unreleased]` above it
- Release notes come only from `CHANGELOG.md`: the GitHub release body, the
  release pull request and the website's `/changelog/` page
- Nobody edits a version number, a dated section or a release's notes by
  hand

```bash
bun scripts/version.ts show
bun scripts/version.ts check
bun scripts/version.ts next beta
bun scripts/version.ts bump minor
bun scripts/version.ts changelog
bun scripts/version.ts notes
bun scripts/version.ts notes 0.4.0
```

## Workflows

| Workflow | Trigger | Does |
| --- | --- | --- |
| `ci.yml` | push to `develop` / `main`, pull requests | Rust (fmt, clippy, tests on Linux, and on Windows and macOS on `main` only), WASM build and size budget, app and website (lint, typecheck, unit, Playwright, build), version check, docs check, acceptance check |
| `release-prepare.yml` (Prepare release) | manual on `develop`: `bump`, `dry_run` (default `true`, prints the version and notes only) | Refuses while CI on `develop` is not green, a code scanning alert is open or a release is in progress, and `stable` while a feature of Phase 0 to Phase 4b is neither Accepted nor Dropped (DR-08.4); works out the version, writes it everywhere, dates the changelog for a stable, adds the diagram file of the release (`packages/file-format/fixtures/releases/`, DR-08.3); opens `chore:[REL-N] release X.Y.Z[-beta.N]` from `release/vX.Y.Z[-beta.N]` with the notes as description, or, when they are longer than the 65,536 characters a description may have, with a line that says where they are (2026-12-26); where the notes name an AI service the description alone says "a hosted AI service", and the dry run too stops when the `pr` check would refuse the title or the description (2027-01-02); it refuses notes past the 125,000 characters of a release. An optional `RELEASE_TOKEN` secret lets CI start on that pull request; without it the workflow asks to close and reopen it once |
| `beta-publish.yml` (Publish beta) | CI finished on `develop`; by hand is a dry run | Unpublished beta version on `develop`, CI passed on a push, no open code scanning alert: GitHub pre-release with `[Unreleased]` as body, checked word for word; then calls `release.yml`, which attaches the server archives, `SHA256SUMS` and `release-manifest.json` and calls `docker.yml` for the image (DR-05.7) |
| `stable-promote.yml` (Promote stable) | CI finished on `develop`; by hand is a dry run | Untagged stable version on `develop`: opens the `develop` to `main` pull request (merge commit, never squash) |
| `stable-publish.yml` (Publish stable) | CI, Platforms or Platforms server finished on `main`; by hand is a dry run | Untagged stable on `main`, CI passed on a push, no open code scanning alert, the Rust tests passed on a macOS and on a Windows runner in that CI run (DR-08.5), Platforms and Platforms server passed on that commit (DR-08.10): GitHub release marked latest with its dated changelog section; then calls `release.yml`, which attaches the server archives, `SHA256SUMS` and `release-manifest.json` and calls `docker.yml` for the image (DR-05.7) |
| `release.yml` | called by the publish workflows, or by hand to rebuild; a dry run on pull requests that change it | Builds server binaries for every target (Linux `x86_64` and `aarch64` musl, macOS `aarch64` and `x86_64`, Windows `x86_64`; not for a beta, which comes as the Docker image alone; a run by hand for its tag adds them; a stable without all of them is refused, DR-08.5), `openapi-v1.json` and `mcp-tools.json` (the server's own descriptions of its API and tools, in every release, WS-08.1), `SHA256SUMS`, `release-manifest.json`, build provenance attestations and Docker images; runs the binary tests on every platform before anything is published; the version must match the tag; then starts `website.yml` so `/download/` and the reference pages show the release (DR-05, WS-07, WS-08). No code signing before the extra channels are decided |
| `docker.yml` | push to `develop`, pull requests, release | Builds and tests the image every time; publishes tags only from a release |
| `docker-hub.yml` (Docker Hub) | Publish beta or Publish stable finished; by hand | Copies to Docker Hub each tag of the newest beta and the newest stable image that it lacks or has differently, without building; does nothing while `DOCKERHUB_USERNAME` or `DOCKERHUB_TOKEN` is not set. A failure holds no release back, and the next run makes up for it (D42) |
| `website.yml` | see `07-site.md` | Builds every docs version (each with its `/app/`) and deploys GitHub Pages |
| `platforms.yml` (Platforms) | push to `main`; by hand | The app's browser tests on Windows and macOS, on one build made on Linux, and in Edge on Windows the tests of files and of the installed app; the same tests in Firefox on Linux and in WebKit, the engine of Safari, on macOS (DR-08.8). Never on a pull request, since GitHub may be short of Macs. A stable release needs it (DR-08.10) |
| `platforms-server.yml` (Platforms server) | push to `main`; by hand | Builds the server's file for every target as `release.yml` does, runs the docs' commands with each on its own system, and the server's browser tests against those for Linux, Windows and macOS on ARM; tests the image for ARM (DR-08.9). Never on a pull request. A stable release needs it (DR-08.10) |

Only a push to this repository publishes: Publish beta, Promote stable and
Publish stable ask for it in their first step, before they check anything out
(DR-04.5).

Repository settings: allow GitHub Actions to create and approve pull
requests; Pages source GitHub Actions; container registry permissions.

## What each channel publishes

| Channel | Beta (from `develop`) | Stable (from `main`) |
| --- | --- | --- |
| GitHub Releases | pre-release `vX.Y.Z-beta.N` with its notes and manifest; no server files before 1.0.0 (D33) | release `vX.Y.Z` marked latest |
| Docker (`ghcr.io/dbtablesketch/dbtablesketch`, copied to `docker.io/shibbirweb/dbtablesketch`) | `beta`, `X.Y.Z-beta.N` | `latest`, `X`, `X.Y`, `X.Y.Z` |
| Website and static mode app | `/next/` (and `/next/app/`) | `/` (and `/app/`); previous minor moves to `/vX.Y/` |
| More channels (Homebrew, Scoop, `.deb`, `.rpm`) | later, decided before 1.0 | later |

Static mode on `/app/` is the stable app; `/next/app/` is the beta app. Before the
first stable tag there is no `/next/`, and the root is built from `develop`
(`07-site.md`, Versioned builds).

## In-app version and update check

- Both modes show the running version and channel (`stable`, `beta`,
  `edge`, `dev`) in Help > About, linking to the matching changelog entry
  and docs version (`/` or `/next/`)
- Static mode is always the version deployed with its site, so it needs no
  update check
- Server mode update check, as in SendMock: modes `off` (default, never
  calls out), `manual` (a Check for updates button) and `daily`; one
  unauthenticated request to the GitHub Releases API, cached 24 hours;
  stable installs are offered stables, beta installs the newer of beta and
  stable; shows the version, date, release notes and the upgrade command for
  the install method (Docker pull or binary download); "Could not check for
  updates" when GitHub cannot be reached, no retry loop

## Commit and pull request conventions

Conventional prefixes drive the version bump and changelog review: `feat:`,
`fix:`, `feat!:` / `fix!:` for breaking changes, `docs:`, `test:`, `chore:`,
`ci:`, `refactor:`, each with its ticket (`feat:[#12] add table groups`).
Release commits are `chore:[REL-N] release X.Y.Z[-beta.N]`. Pull request test
plans are plain bullet lists. Full rules are in `AGENTS.md`.

## Taking the service worker back

The app on the website has a service worker that answers every start from the
files it kept (PG-18). If a published one is broken, it stays in people's
browsers until they get another, so there is a build whose worker deletes the
app's kept files and removes itself (`PUBLIC_OFFLINE_APP=false`, PG-18.8). It
needs no commit and no release:

1. In the repository's settings, under Secrets and variables > Actions >
   Variables, set `OFFLINE_APP` to `false`. Any other value but `true` stops the
   build, so a typo publishes nothing.
2. Run `website.yml` by hand on `develop`. It builds the stable app (from its
   tag) and the beta without the worker, and deploys both.
3. A browser that has the worker gets the new one at its next start. That start
   may still show the old app, or fail as before; the one after it comes from the
   network, or for up to ten minutes from the browser's own cache, which may
   still have the old page (GitHub Pages allows it that long). Diagrams and settings are not touched.
4. Once the fix is published at the root and at `/next/`, delete the variable and
   run `website.yml` again. Visitors get the worker again when a page is idle. A
   browser that did not come by in between goes from the broken worker to the
   fixed one, once every tab of the app is closed.

The price: a tab that was open loses the files it had not loaded yet, so its
first export, for example, may fail until it is reloaded. Nobody can start the
app without a network meanwhile. So this is for a worker that keeps people from
the app, and any other mistake is fixed by a release.

## Before 1.0.0

What the first stable release needs (D33). Everything in the first list is a
check that runs by itself and holds the release back; the second list needs a
person and holds nothing back.

Checked in CI
- Every feature of Phase 0 to Phase 4b is Accepted or Dropped, else Prepare
  release refuses `stable` (DR-08.4), and each has been in at least one beta
  (Definition of Done, 9)
- Every check on `develop` and on `main` passes, and no code scanning alert is
  open (DR-04.4)
- The Rust tests pass on Windows and macOS, and the binaries for Linux, macOS
  and Windows are built and tested (DR-08.5). Until then the server comes with
  Docker alone (owner, 2026-12-29). When GitHub has no Mac free, the release waits
- A server of every published release upgrades with all its data, on SQLite and
  PostgreSQL (DR-08.1), and files saved by each one open (DR-08.3); Prepare
  release writes the file of the version it makes
- A backup is made and restored with the commands of the docs, and the way back
  to the release before is followed, with the published image and the one built
  (DR-08.2, `scripts/ci/backup-page.ts` in the job `docker image`)
- The user docs cover every feature (WS-03.4)
- The site has the stable release at `/` and the beta at `/next/` (WS-04)
- The design preview is in no build but `bun run dev` (DR-08.6)
- Every feature that depends on the database is tested on each of the five engines (owner,
  2027-01-02, #1596), and the app and the server on Linux, macOS and Windows (owner, 2027-01-02, #1603):
  Publish stable refuses a commit on which Platforms and Platforms server have not both passed (DR-08.10)

Only a person can check these. The release does not wait for them, and what was
not looked at is said in the adviser's report of the release
- The owner, with a key of their own: `scripts/assistant/try-real-provider.ts`
  and a look at its answers (D32). If nobody does, the assistant ships as it is,
  off until an admin sets it up, and the look is made up for later
- Installing the app on a real Windows, macOS and Linux desktop and opening a
  `.dbts.json` with a double-click (PG-18): the tests stand in for the system

Order: the last beta of milestone 1.0.0, Prepare release with `stable`, then
Promote and Publish stable, all by the adviser (owner, 2026-12-24); then `main`
becomes the default branch. The steps are in The way of a stable release, below. No install channels besides Docker and the binaries
(owner, 2026-12-24). Dependabot's security updates (#513) are the owner's
afterwards.

### The way of a stable release

Each step ends with what shows that it worked.

1. **The last beta.** `gh workflow run release-prepare.yml --ref develop -f bump=beta -f dry_run=true`,
   read the log, the same with `dry_run=false`, then merge the release pull
   request once its checks pass. Without the `RELEASE_TOKEN` secret it is closed
   and reopened once, so that CI starts. Publish beta follows by itself: the
   pre-release has its manifest and its image
   **For 1.0.0 it is `bump=major` in place of `beta`**, which makes `1.0.0-beta.1`. `stable` only
   takes the beta part away: from `0.1.0-beta.N` it would release 0.1.0
2. **The fold.** The features that were in that beta become Accepted in
   `docs/plans/acceptance/README.md`, on a `docs/*` branch merged into
   `develop`. `bun scripts/release/release.ts finished-features` says what is left
   **Shorter, when everything but the beta is done:** the same commit goes onto the beta's own branch
   `release/vX.Y.Z-beta.N` before its checks start, so one CI run on `develop` does for both. The
   table is then some hours ahead of the release. Prepare release refuses `stable` until the beta
   has its tag, and `scripts/roadmap/sync.ts` waits for it too
3. **Prepare release.** `gh workflow run release-prepare.yml --ref develop -f bump=stable -f dry_run=true`,
   once CI on `develop` has passed. It refuses with the list of unfinished
   features, or prints the version, the notes and the pull request. Then with
   `dry_run=false`, and its pull request is merged like the beta's
4. **Promote.** Once CI has passed on `develop`, Promote stable opens
   `chore:[REL-N] promote X.Y.Z to main` by itself (close and reopen it once
   without the secret). Before it is merged, both platform workflows are tried on `develop`, so
   that a fault is found while nothing waits for it: `gh workflow run platforms.yml --ref develop`
   and the same with `platforms-server.yml`. They do not count for the release, which needs them on
   its own commit. It is merged with a merge commit
5. **Publish.** The merge starts three workflows on `main`: CI, there with the Rust
   tests on macOS and Windows, Platforms and Platforms server. Each starts Publish stable when it
   ends. The first two times it refuses, in red, and names what is still missing: that is
   no fault, and nobody has to do anything. After the last one it finds all three
   passed, looks at the runners of the two Rust jobs, creates the release and calls
   `release.yml` for the files and the images. Until then it takes about one to two hours
   when Macs are free (verify: no full run of both has ended yet; GitHub gives five Macs at
   a time, and both workflows and CI share them), and as long as it takes when none is. Done when `release verify` has passed and the website's Download page
   shows the version. Docker Hub follows by itself (D42). After the first stable
   release its page's commands change from `beta` to `latest`, and the owner pastes it again
6. **The default branch.** `main` becomes the default branch, in the
   repository's settings. Not earlier: `scripts/ci/repo-settings.ts` holds CI to
   `develop` as the default (DR-01.1), so the CI run that Publish stable waits
   for would fail. A pull request into `develop` changes that rule and DR-01.1
   to `main`; its check passes only after the switch, and CI on other pull
   requests fails until it is merged and they have it

What to do after a failure:

| What failed | What to do |
| --- | --- |
| No Mac was free for `rust (macos-latest)` on `main`, or a known flake there | `gh run rerun <CI run> --failed`. When it ends, Publish stable starts again by itself, with no new commit |
| No Mac was free for a job of Platforms or Platforms server on `main`, or a known flake there | While the run is queued, nothing: it goes on when a Mac is free. Once it has ended, `gh run rerun <run> --failed` within a day, as long as what it built is kept, and later the whole run, `gh run rerun <run>`. When it ends, Publish stable starts again by itself, with no new commit |
| Publish stable says that Platforms or Platforms server has not run on the commit | `gh workflow run platforms.yml --ref main`, or `platforms-server.yml`, as long as the release's commit is the newest on `main` |
| A test really fails on one system or in one browser | As in the next row. The run's summary lists what failed on each system |
| A Rust test really fails on macOS or Windows | A fix into `develop`. The version still has no tag, so Promote stable opens the next pull request into `main` |
| Publish stable refuses, and nothing is published yet | Mend what it names, then `gh run rerun <Publish stable run>` |
| A job of `release.yml` fails or finds no Mac, after the release was created | `gh run rerun <Publish stable run> --failed`, within seven days, as long as the built app is kept. Not the whole run: it finds the tag, says that it is published and builds nothing. Until it has passed, the release page is there without its files |
| Files of a release have to be built again later | `gh workflow run release.yml -f tag=vX.Y.Z`. It replaces the files and leaves the images alone |

## The move to the organization

The repository moves from `shibbirweb/dbtablesketch` to
`dbtablesketch/dbtablesketch` (D43), once: before the last beta and before 1.0.0, so that this beta tries every release workflow at the new address.
Each step ends with what shows that it worked. What GitHub's docs do not say, and nobody
can try before, is marked (verify).

What GitHub moves: issues, pull requests, stars, releases with their files, the ruleset,
variables, secrets, labels. Links and git addresses lead on to the new place, as long as
nobody makes a repository or a fork at the old one, so **never make
`shibbirweb/dbtablesketch` again**. What it does not move: the images on ghcr.io, the
project board, and the proof that the domain is ours.

### Before

1. **The newest beta is out**, with its image, and Docker Hub has it. If its version is
   not `0.1.0-beta.4`, change `lastVersionBeforeMove` in
   `scripts/release/docker-tags.ts` and that version in the changelog's upgrade notes
   and in `docs/wiki/self-hosting/backup-and-upgrade.md`. Shows it:
   `docker buildx imagetools inspect ghcr.io/shibbirweb/dbtablesketch:<version>`
2. **The organization lets workflows work** (owner). Organization > Settings > Actions >
   General: all actions allowed; Workflow permissions on "Read and write"; "Allow GitHub
   Actions to create and approve pull requests" on. A new organization has the last one
   off, and its setting wins over the repository's: Prepare release could open no pull
   request. Settings > Packages: public packages may be created. Shows it: the three
   settings, looked at again after a reload
3. **The domain's record for the organization** (owner). Organization > Settings >
   Pages > Add a domain, `dbtablesketch.com`, and its TXT record
   `_github-pages-challenge-dbtablesketch` into the DNS. Do not click Verify yet: the
   domain is verified for the account `shibbirweb`, and only repositories of the account
   or organization it is verified for can use it. Leave the old record as it is. Shows it:
   `dig +short TXT _github-pages-challenge-dbtablesketch.dbtablesketch.com`
4. **Nothing runs.** No merge and no push from here to the end of the move. Shows it:
   `gh run list -R shibbirweb/dbtablesketch --status in_progress` and `--status queued`
   list nothing
5. **The settings as they are**, read into files:
   `bash ~/prefetch/dbtablesketch/repository-move/save-settings.sh shibbirweb/dbtablesketch ~/prefetch/dbtablesketch/repository-move/before`.
   A first reading is from 2027-01-02. Shows it: `before/` has the ruleset, the variables
   with their values, the secrets by name, Pages, Actions, the environment
   `github-pages` with its branch `develop`, labels, milestones, topics, the board, the
   releases and who is assigned to what

### The owner's clicks

6. **Transfer.** Repository > Settings > Danger Zone > Transfer: choose the organization
   `dbtablesketch`, keep the name, type it, confirm. Shows it:
   `gh api repos/dbtablesketch/dbtablesketch --jq .full_name`
7. **The domain, at once after it.** Account `shibbirweb` > Settings > Pages: delete the
   verified domain `dbtablesketch.com`. Then organization > Settings > Pages > Verify.
   Not before the transfer: verifying takes the domain away from sites of other accounts.
   The website may be gone for these minutes (verify). Then repository > Settings > Pages:
   the custom domain is `dbtablesketch.com` and Enforce HTTPS is on; enter it again if
   not. In the DNS, `www` becomes a CNAME to `dbtablesketch.github.io`. Shows it:
   `curl -sI https://dbtablesketch.com/` and the same with `www`

### After

8. **Compare.** The same script with `dbtablesketch/dbtablesketch` and a folder `after`,
   then `diff -r before after`. Only the owner and the full name may differ. What is
   missing is set again by hand from `before/`; the ruleset with
   `bun scripts/ci/repo-settings.ts --apply` and `sync-required-checks.ts`. Assignees who
   are not in the organization are cleared, the owner's stay
9. **The address on the laptop.** In the main folder, since the worktrees share it:
   `git remote set-url origin` with the new address in the form the old one has. Shows
   it: `git remote -v` and `git fetch`.
   `gh api repos/dbtablesketch/dbtablesketch --jq .permissions.admin` says `true`; if
   not, the organization holds back the login of `gh` (Settings > Third-party Access)
10. **This branch.** `chore/repository-move` takes `develop` in, is pushed and merged once
    every check passes. Its checks fail before the move, since they read the repository at
    its new address. Other branches take `develop` in afterwards. No release before this
    merge: the workflows would push the image to the old address, where they have no
    rights any more
11. **A beta right after the merge.** From the merge on, the docs name an image address
    that has no image yet, and nothing else tries the release workflows before 1.0.0. So
    Prepare release with `beta`, as in The way of a stable release, step 1. It needs a
    `feat:` or `fix:` commit since the last beta
12. **The image's rights.** The first release makes the package, and GitHub makes new
    packages private. If so, the steps that read the image without a login fail: Verify
    the Docker image's attestation, and Docker Hub. Organization > Packages >
    `dbtablesketch` > Package settings (owner): Change visibility to public, and under
    Manage Actions access the repository has the role Write. Then run the failed jobs
    again with `gh run rerun <run> --failed`. Shows it, in a shell without a login:
    `docker logout ghcr.io && docker pull ghcr.io/dbtablesketch/dbtablesketch:beta`
13. **The old images are still public.** Shows it:
    `docker pull ghcr.io/shibbirweb/dbtablesketch:0.1.0-beta.1`. If not, account
    `shibbirweb` > Packages > `dbtablesketch`: visibility public. Nobody deletes that
    package: the upgrade tests and everybody's way back need it
14. **The board.** The organization has a board of its own, `github.com/orgs/dbtablesketch/projects/1`
    (#1619), since a repository lists only boards of its own owner. The old one,
    `github.com/users/shibbirweb/projects/8`, is closed and leads to it.
    `bun scripts/roadmap/sync.ts` with a dry run first: every issue's text changes once,
    for the links to the plan. Shows it: a second dry run with nothing to change
15. **What is pasted by hand** (owner): `.github/docker-hub-overview.md` into Docker Hub's
    page, and the repository's address where it stands elsewhere, such as a profile.
    `PROGRESS.md` names the new address (adviser)
16. **The secret `REPOSITORY_SETTINGS_TOKEN`** is read by no workflow any more, so it can be
    deleted (owner), and whether it would still work does not matter. `RELEASE_TOKEN` does
    not exist. If somebody makes it, its resource owner has to be the organization

The first run of each workflow at the new place:

| Workflow | When | Shows that it works |
| --- | --- | --- |
| `ci.yml`, CodeQL | the push of this branch | every required check reports, and the DR-01 tests read the settings at the new address |
| `docker.yml` | the same push, as a dry run | the backup page's commands ran from the beta at the old address |
| `website.yml` | the merge into `develop` | it deploys, and the live tests pass on `dbtablesketch.com` |
| `release-prepare.yml` | step 11, `dry_run=true` first | the second run opens the pull request (step 2) |
| `beta-publish.yml`, `release.yml` | that pull request's merge | the manifest names the new address, and the attestation is verified with the new repository |
| `docker-hub.yml` | after Publish beta | `beta` has the same digest at both registries |
| `stable-promote.yml`, `stable-publish.yml` | by hand, as a dry run | the log ends without an error |

### What people with an older version see

- **The update check.** Servers up to `0.1.0-beta.4` ask
  `api.github.com/repos/shibbirweb/dbtablesketch/releases`. After a move GitHub answers
  301, and the server's client follows no redirect: every answer but 200 is a failure.
  Updates says "Could not check for updates", nothing else breaks, and no newer version is
  offered until somebody upgrades by hand. Releases that are out cannot be changed. A last
  beta that follows the redirect would spare its own users that
- **Links.** The server stores no address and compares none: the link to a release comes
  from GitHub's answer, so links to the old address work too, through the redirect
- **Attestations.** Those of the old releases name the old repository. `gh` compares the
  name, so they are checked with `--repo shibbirweb/dbtablesketch`, if at all (verify)
- **The old site addresses.** GitHub does not redirect Pages:
  `shibbirweb.github.io/dbtablesketch/` and `shibbir.me/dbtablesketch/`, which lead to
  `dbtablesketch.com` today, end with the move (verify)

Sources (read 2027-01-02, docs.github.com): Transferring a repository; About permissions
for GitHub Packages; Configuring a package's access control and visibility; Verifying your
custom domain for GitHub Pages; Disabling or limiting GitHub Actions for your organization;
Adding your project to a repository. The 301 was seen on the API address of another
repository that had moved.

## Roadmap placement

- Phase 0 (repository setup, before the UI work): `develop` and `main`,
  branch protection and rulesets, `ci.yml`, `CHANGELOG.md`,
  `scripts/version.ts`, `website.yml` with a website skeleton and `/app/`,
  acceptance check script
- End of Phase 1: first beta `0.1.0-beta.1` (static mode editor) through the
  beta channel, made with Prepare release `bump: minor`
- Phase 1b: release workflows for the server binary and Docker image;
  update check
- Phases 2 to 4: a beta per phase or more often
- A beta after each milestone, `0.1.0-beta.1` first, run by the adviser
  after a dry run (owner, 2026-12-24)
- Before 1.0 (the whole list: Before 1.0.0, above): macOS passes, its Rust tests and both binaries (owner,
  2026-12-24); no extra install channels for 1.0.0 (owner, 2026-12-24);
  first stable `1.0.0` promoted
  to `main`, which then becomes the default branch
- The design preview is in no published build (DR-08.6): a build has it only
  with `PUBLIC_DESIGN_PREVIEW=true`, which `ci.yml` and the Playwright configs
  set for the builds whose tests open it. `website.yml`, `release.yml` and the
  image checks look for its code in what they publish
  (`scripts/design-preview-flag.ts`); it stays in `bun run dev`
