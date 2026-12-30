# stable-and-beta-site The stable release at the root, the beta at /next/ (#282)

Task A8 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 1.0.0. After it a merge into `develop` no longer changes the app and the docs people use once there is a stable release. Until the first stable tag the live site stays as it is.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue stable-and-beta-site part N from docs/plans/tasks/stable-and-beta-site/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/stable-and-beta-site` | 2026-12-30 |
| Branch | `feat/stable-and-beta-site` from `origin/develop` at `d17948d5`; each part pulls it first | 2026-12-30 |
| Commits | `<type>:[#282] summary` | 2026-12-30 |
| Pull request | #1437 (draft; part 5 marks it ready) | 2026-12-30 |
| CI | every part | 2026-12-30 |
| Issues | #282 (WS-04); part sub-issues #1432 to #1436 (label `part`) | 2026-12-30 |
| Criteria | WS-04.1 to WS-04.4 (tests name them; the adviser ticks them at the fold) | 2026-12-30 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/stable-and-beta-site`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#282] merge develop into feat/stable-and-beta-site"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/stable-and-beta-site/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- This task merges only once 0.5.0 is released (`docs/plans/03-feature-scope.md`): the last part marks the pull request ready and the adviser waits with the merge.
- Without a stable tag the built site is the one of today, file for file where a build repeats itself: this is what the live site gets at the merge.
- The landing, download and changelog pages are as the owner decided them (#1383, merged): change nothing of their look.
- `proposals-panel` (#1431) runs beside this task in the editor: leave `features/proposals/`, `features/change-review/` and `features/shell/` alone but for a stored name in them, and change such a line only.
- No test makes a tag, a release or a branch in this repository. A fixture repository is made in a temporary folder.
- What a tag has is built from the tag and never patched. When an old tag cannot be built, the build fails and names it; the site that is up stays up.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-which-versions.md` | opus | #1432 | One tested function from tags to builds, and the setting that names where content comes from (WS-04.1, first half) |
| 2 | `part-02-the-stable-app.md` | opus | #1433 | The app built from the tag's own worktree, and the beta's own storage (WS-04.2, first half) |
| 3 | `part-03-two-sites-in-one.md` | opus | #1434 | Root and `/next/` built from a fixture repository, with the Beta banner and `/next/download/` (WS-04.1, WS-04.2) |
| 4 | `part-04-docs-switch-and-help.md` | opus | #1435 | The docs' switch, each search on its own, Help to the right docs (WS-04.3) |
| 5 | `part-05-links-robots-and-ready.md` | opus | #1436 | Deep links in both apps, sitemap, `noindex`, the link check over both, the workflow (WS-04.4) |

## Status

- [x] Plan drafted 2026-12-30.
- [x] Part 1 Which versions the site has (2026-12-30)
- [x] Part 2 The app of a tag (2026-12-30)
- [x] Part 3 Two sites in one folder (2026-12-30)
- [x] Part 4 From one to the other, and from the app (2026-12-30)
- [ ] Part 5 Deep links, robots, the live check, and ready

## Decisions

- D1 (2026-12-30, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/stable-and-beta-site`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-30, adviser): the website's code is always today's, and one setting names the checkout its content comes from (docs, changelog, contract). Only the app is built inside of a worktree of the tag. Reason: `07-site.md` wanted today's `website/` copied over the tag, but the website imports from `scripts/` and `packages/`, which would then be the tag's; part 1 changes the text there.
- D3 (2026-12-30, adviser): the app at `/next/app/` keeps its diagrams and settings under names of its own. Reason: both apps are on one origin and share IndexedDB and localStorage. A beta that raises `browserDatabaseVersion` would leave the stable app unable to open its own database, and a beta's `format_version` would make a person's diagrams read-only in the stable app. Whoever used `/app/` as a beta before 1.0.0 finds everything there still; a diagram goes from one app to the other as a file.
- D4 (2026-12-30, adviser): `/api/` and `/mcp/` are built for the root alone, from the shown stable release, as WS-04.1 says.
- D5 (2026-12-30, part 2): the beta has every stored name to itself, the last copy (`dbtablesketch.clipboard`), light or dark (`mode-watcher-mode`) and the folder window's id among them. Reason: a beta's copy may be in a newer `format_version`, and a copy still goes from one app to the other through the system clipboard, as from one computer to another.
- D6 (2026-12-30, part 2): CI builds the tag's app in a step of its own before Playwright, whose web server has ten minutes for everything it builds. The cache key also has a hash of the origin trial's token, which is in the built page: a deploy takes only a build with its own token, a pull request (it has none) also the one `develop` built.
- D7 (2026-12-30, part 3): what only the fixture's `develop` has in the app is a template on the start page, not a type of a column. Reason: the types come from the core, so another one needs a second build of the WebAssembly modules for each run, and the template goes the same way from the commit to the built app. WS-04.2 says "table type": the adviser rewords it at the fold or asks for the type.
- D8 (2026-12-30, part 3): while no beta is newer than the stable release, `/next/download/` shows the stable one, with the page's own words that no beta is newer. Reason: the last beta before a stable release is older than it, and nobody should install it.
- D9 (2026-12-30, part 4): the switch leads to `/docs/` of the other version when that one lacks the page, while the banner leads to the stable site's landing page. Reason: a reader who uses the switch wants docs. A build that is neither stable nor beta (`dev`, built by oneself) has the docs its version's beta would have.

## Handoff

- Done: parts 1 to 4. Part 4:
  - `siteAddressFor` (`apps/web/src/lib/site-address.ts`) is the one function of
    version, channel, mode, base path and origin. `app-info.ts` has `siteAddress` (with
    a slash at the end) and `docsUrl` from it, for Help, About, the command and the
    preview. A static app under `<site>/app` has the site it is on; a server, and a
    static app anywhere else, the published one: its root for a stable release and every
    version up to 1.0.0, `/next/` for the betas after it.
  - `DocsVersionSwitch` (`website/components/docs-version-switch.tsx`) is at the top of
    the docs' sidebar and of the phone's menu, only where `siteChannel()` is set. It
    keeps the page and the `#` part of the address (`website/lib/docs-version.ts`).
  - Each search already read the index under its build's own base path: only tests came.
  - Tests: `versioned-docs.spec.ts` (project `versioned-site`), `docs-one-version.spec.ts`
    (no switch without a stable tag; on the fixture build `without-release`, since the
    site itself has two versions from the first stable tag on), `site-address.test.ts`,
    `docs-version.test.ts`. What both versioned specs share is in
    `versioned-site-pages.ts`. `help-about.spec.ts` now expects the docs of the app's own
    origin.
- Looked at in the dev server: the switch in light and dark at 1280 px and in the menu
  at 390 px, and that its click keeps `#zoom`.
- Local checks: format, lint and the type checks pass, but for the five errors about
  `core/wasm-modules/`, which is not built in this worktree.
- CI of `4560f5c9` (part 3): `website build` passed with every test of
  `versioned-site.spec.ts`, and nothing had failed, but the e2e shards, the server e2e and
  some Rust jobs had not ended when this part was pushed, which cancels them.
- Time of `website build`: 9 min 1 s in part 3's run (7 to 8 minutes before), 4 min 55 s of
  it the step that builds and tests the site (3 min 40 s before). Within the 4 minutes more
  that are allowed; part 5 reads it once more with this part's tests.
- Not run yet: every test of this part. CI on the commit is still open.
- #1422 was not merged when this part was pushed: part 5 merges `origin/develop` once it is.
- Not ours (adviser, 2026-12-30): when `server e2e (5/5)` fails on AI-03.4 "a text of
  128,000 tokens is drawn while it comes" (`assistant-long-answers.spec.ts`), the test's
  own waiting starves the page and #1422 mends it. Do not change that test and do not wait
  for it. Every other failure is this task's to look at.
- For part 5:
  - No part has added a line to `CHANGELOG.md`: decide on one for the whole task (the
    stable release at the root, the beta at `/next/`, the switch, Help).
  - `serve-pages-site.ts` already answers a missing page under `/next/` with the root's
    `404.html`. The example link in `/agents.md` names a file at `develop` in both versions.
  - A test of a site with one version belongs to a fixture build, not to `site.spec.ts`,
    which also runs on the live site after 1.0.0.
- For `docs-in-the-palette` and `files-with-the-diagram`: take `siteAddress`. For EX-14.3 it
  gives a server the site whose `app/` is meant.
- Still true from parts 1 to 3: no real tag has been built, so what one costs without
  the cache is not measured; a tag's app is built with the runner's Bun, not the one the
  tag names; a new stored name goes through `storageName` and into the list of
  `storage-names.test.ts`; "Edit on GitHub" in the stable docs leads to the page at
  `develop`, where a page that was removed since is missing.
- For the adviser: D7 is accepted, so WS-04.2 is reworded at the fold.
- Checked by the adviser on the commit, Status, Handoff and code of part 4 (`54f31567`), 2026-12-30: nothing to change; its CI was still open.
- Left: part 5.
- Decisions: D9.
- Files: the ones above, `website/app/docs/layout.tsx`, `website/lib/stable-page.ts`,
  `website/playwright.config.ts`, `docs/plans/07-site.md`.
- Open questions: none.
