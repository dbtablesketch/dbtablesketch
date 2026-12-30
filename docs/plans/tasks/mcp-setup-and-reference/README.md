# mcp-setup-and-reference Connect an agent, and the reference pages (#221)

Task A7 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0. After it a person copies the settings that connect their agent to this server, a release carries the descriptions of its API and tools, and the website makes `/api/` and `/mcp/` from them.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue mcp-setup-and-reference part N from docs/plans/tasks/mcp-setup-and-reference/README.md.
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
| Worktree | `worktrees/mcp-setup-and-reference` | 2026-12-30 |
| Branch | `feat/mcp-setup-and-reference` from `origin/develop` at `c1893408`; each part pulls it first | 2026-12-30 |
| Commits | `<type>:[#221] summary` | 2026-12-30 |
| Pull request | #1420 (draft; part 5 marks it ready) | 2026-12-30 |
| CI | every part | 2026-12-30 |
| Issues | #221 (MC-05), with #286 (WS-08) and #203 (AL-02); part sub-issues #1415 to #1419 (label `part`) | 2026-12-30 |
| Criteria | MC-05.3 to MC-05.5, WS-08.1 to WS-08.7, AL-02.2 and AL-02.3 (tests name them; the adviser ticks them at the fold) | 2026-12-30 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/mcp-setup-and-reference`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#221] merge develop into feat/mcp-setup-and-reference"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/mcp-setup-and-reference/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The site describes only what the shown release has: until a release carries the files, the live site has no reference page and no word about one. Tests use fixture releases.
- The bytes of `openapi/v1.json` and `mcp/tools.json` are the server's and are changed by nothing on the way to the release and the site.
- No token stands in a text, a fixture that looks real, a picture or an address: the example names the variable `DBTABLESKETCH_TOKEN`.
- How a program reads its settings is read in its documentation on the day (`curl`), with the address and the date in a comment beside the text. Write no field from memory.
- Product names of the four programs stand only in the setup tabs and on `/mcp/`, as names and without a logo.
- The owner's own session may work on `website/` (the landing page): start only when its pull request is merged, and change nothing of the landing page.
- Another task may run beside this one in the editor (the assistant's panel): leave `features/assistant/`, `features/proposals/` and `features/change-review/` alone.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-connect-an-agent.md` | opus | #1415 | The section on `/settings/tokens` with four tabs, in the design preview first (MC-05.3, MC-05.5) |
| 2 | `part-02-texts-that-connect.md` | opus | #1416 | Each text parsed as its program does, and a connection made with what is in it (MC-05.4) |
| 3 | `part-03-files-in-the-release.md` | opus | #1417 | `openapi-v1.json` and `mcp-tools.json` as assets, read by the site's build with their hashes (WS-08.1, WS-08.6's run) |
| 4 | `part-04-the-two-pages.md` | opus | #1418 | `/api/` and `/mcp/` made from the files (WS-08.2, WS-08.4, WS-08.5) |
| 5 | `part-05-linked-and-ready.md` | opus | #1419 | Navigation, docs, sitemap, `/llms.txt`, `/agents.md`, headings with links, axe, the pull request ready (WS-08.3, WS-08.7, AL-02.2, AL-02.3) |

## Status

- [x] Plan drafted 2026-12-30.
- [x] Part 1 Connect an agent (2026-12-30; its CI is read by part 2)
- [x] Part 2 Texts that really connect (2026-12-30; its CI is read by part 3)
- [x] Part 3 The files in a release (2026-12-30; its CI is read by part 4)
- [ ] Part 4 The two pages
- [ ] Part 5 Linked when they are there, and ready

## Decisions

- D1 (2026-12-30, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/mcp-setup-and-reference`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-30, adviser): the setup texts are made by one function in `packages/` or the app that takes the server's address, and the website calls the same with `https://your-server.example`. Reason: WS-08.5 wants one source.
- D3 (2026-12-30, adviser): the two pages are made from data by components of the site and not with a finished reference viewer. Reason: WS-08.4 wants no form that sends a request, WS-08.7 nothing from other sites, and the file is ours and small.
- D4 (2026-12-30, adviser): the pages get their data at build time in one step, `fetch-shown-release`, which has the release's hash list already. Reason: one place decides which release is shown.
- D5 (2026-12-30, part 1): VS Code gets `.mcp.json` with `${DBTABLESKETCH_TOKEN}`, not a password prompt. Reason: its documentation calls `.vscode/mcp.json` with `inputs` deprecated, to be removed in February 2027, and says that its agent refuses a server that needs a prompt. MC-05.3 and D31 are reworded.
- D6 (2026-12-30, part 1): the third tab is Grok Build, as its documentation calls the program now, with a line that it was Cursor; the file is still `.cursor/mcp.json`. MC-05.3, D31 and the feature inventory are reworded.
- D7 (2026-12-30, part 1): `GET` and `PATCH /api/account` also answer `public_url` (null when not set), and without one the page takes the address it was opened at. Reason: no answer of the server told the page `DBTABLESKETCH_PUBLIC_URL`.
- D8 (2026-12-30, part 3): the release's script copies the two files inside its command `manifest`, and `release-manifest.json` does not name them. Reason: a rebuild of an older tag runs that tag's own scripts, which know no other command, and the manifest lists the server's archives, which `/download/` shows.
- D9 (2026-12-30, part 3): the fixture releases with one or both files are made in the tests from `beta-with-manifest.json` and the server's files in the repository. Reason: a copy of 124 kB would grow old, and its hashes would have to be made again by hand.

## Handoff

- Done: parts 1 to 3. Part 3: `release-assets.ts manifest` puts `openapi-v1.json` and `mcp-tools.json` beside the manifest, byte for byte from the tag's checkout, so `sums` lists them, in a beta without server files too; `verify` fails when one is missing or differs from the checkout. `fetch-shown-release.ts` reads both from the shown release, compares each with `SHA256SUMS`, checks its form and writes `website/lib/reference/reference-files.generated.json` (ignored by git); a problem fails the build with a sentence that names the file. A release without them gives nulls and no error: the live 0.1.0-beta.3 does.
- Local checks of part 3: prettier, eslint, the type checks of the scripts and the website pass. A dry run of `manifest`, `sums` and `verify` for 0.5.0-beta.1 showed both files with the server's bytes. No Rust changed.
- Not run yet: the tests of part 3, `reference-files.test.ts`, the WS-08 tests in `release-workflows.test.ts` and `workflow-gates.test.ts`, and `fetch-reference-files.test.ts` of the website.
- CI of parts 1 and 2 (`d804b79c`): every check run passed, read on 2026-12-30, so nothing of them had to be fixed. CI on part 3's commits is still open.
- Checked by the adviser on the commits, read line by line, and the merge of develop; all 68 checks passed on `d804b79c` (parts 1 and 2), those of part 3 were still open
- Left: parts 4 and 5.
- For part 4: read the check runs of part 3's commit first. `loadReferenceTexts()` in `website/lib/reference/load-reference-files.ts` gives `{ version, openApiText, mcpToolsText }`, each text null when the release has no such file; parse it there. Pages import nothing from `scripts/release/reference-files.ts`, which reads files with Bun, except types. `releaseWithReferenceFiles({ "openapi-v1.json": text })` in `website/scripts/fixtures/release-with-reference-files.ts` makes a fixture release with any text, also one with HTML in a description (WS-08.6); write it to a file and name that in `SITE_RELEASES_FIXTURE` to build a site with neither, one or both. The static export makes a page also without data: `remove-download-page.ts` shows how one is taken away again.
- For part 4: `agent-setup-texts.ts` imports nothing, but it is in the app, and the website depends only on `@dbtablesketch/core-protocol`: move it there, or import it by path (D2 allows both). When it moves, `read-agent-setup-text.ts`, its test and the server spec import it from the new place; the reader is for tests only and starts `bun` to read TOML, so the website never imports it.
- Decisions: D8 and D9 (part 3).
- Files: `scripts/release/reference-files.ts`, `scripts/release/release-assets.ts`, `.github/workflows/release.yml`, `scripts/ci/changes.ts` (a change of the two server files now runs the website's workflow), `website/scripts/fetch-shown-release.ts`, `website/lib/reference/load-reference-files.ts`, `website/scripts/fixtures/release-with-reference-files.ts`; of parts 1 and 2, in `apps/web/src/lib/features/api-tokens/`: `connect-an-agent.svelte`, `agent-setup-texts.ts`, `agent-program-choice.ts`, `read-agent-setup-text.ts`.
- Open questions: none. The owner can look at the section in the design preview (MC-05).
