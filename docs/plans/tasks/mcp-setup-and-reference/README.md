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
- [x] Part 4 The two pages (2026-12-30; its CI is read by part 5)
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
- D10 (2026-12-30, part 4): `/api/` stays beside the docs search index `/api/search`. The export writes the page as `out/api/index.html` and the index as the file `out/api/search`, so no file and folder share a name; `remove-reference-pages.ts` takes away all of `out/api/` but `search`. Reason: neither address has to change.
- D11 (2026-12-30, part 4): the setup texts moved to `packages/core-protocol/src/agent-setup/agent-setup-texts.ts` (`@dbtablesketch/core-protocol/agent-setup-texts`), with the two hints about Codex and Grok Build. Reason: D2 wants one source, and the website depends on this package already.
- D12 (2026-12-30, part 4): besides backticks and blank lines, a page reads the `**Name.**` a paragraph of a description begins with, as that paragraph's name in bold. This goes beyond the part file, which wanted backticks alone. Reason: the server's own description names its paragraphs so, and the stars would stand in the text. Everything else, HTML and Markdown links too, stays text.
- D13 (2026-12-30, part 4): two more fixture builds of the site, `with-reference` (both files) and `with-one-reference` (the tools alone, one with HTML in its description). The existing two have neither file. Reason: WS-08.2 compares built pages, and WS-08.3 wants neither, one and both.

## Handoff

- Done: parts 1 to 4. Part 4: `/api/` shows every route with its scope, parameters, request, answers, error codes and a `curl` example, then the objects they name; `/mcp/` shows how to connect, the four setup texts and every tool. Both come from `loadReferenceTexts()` alone, and `remove-reference-pages.ts` runs at the end of the website's build and removes a page without its file.
- Local checks of part 4: prettier, eslint and the type checks of the website, the packages and the scripts pass. The app's type check has 5 errors, all about the WebAssembly modules that are not built in this worktree; CI builds them. A build with both files made both pages, every description paragraph of both files (243 and 31) was found in them, and they had no form or field. Looked at in light and dark at 1280 px and in dark at 390 px: nothing is wider than the page. No Rust changed.
- Not run yet: `description-parts.test.tsx`, `api-reference.test.ts`, `tools-reference.test.ts`, `remove-reference-pages.test.ts`, the changed `build-fixture-sites.test.ts`, the e2e specs `reference-pages`, `reference-one-file` and `reference-absent`, and the app's tests that import the setup texts from their new place (`agent-setup-texts.test.ts`, `agent-setup-texts.spec.ts`). The builds with neither or one file were not made here either.
- CI of part 3 (`65b71676`): its website build and the `js` job passed, so its tests ran and nothing had to be fixed. Its other jobs were still running, none had failed, when part 4's push ended that run. CI on part 4's commit is still open.
- Checked by the adviser on the commit, read line by line (the pages, the reading of both files, their removal); its tests were still open in CI
- Left: part 5.
- For part 5: read the check runs of part 4's commit first. Nothing links to the pages yet, and `sitemap.ts`, `/llms.txt`, `/agents.md` and the navigation do not know them: ask `loadReferenceTexts()` for each file apart. The headings have ids (a route's `operationId`, a tool's name, `object-<name>`, `setup-<program>`) and a list of links leads to them, but no heading has a link to itself (WS-08.7). axe has not run on either page. The link check for them belongs on the `with-reference` build. `CHANGELOG.md` has no line about the pages yet.
- For part 5: the website's e2e run makes two more builds, so its start may take up to 600 seconds now (420 before); look at how long the job takes. `/api/` is 1.5 MB of HTML, 104 kB gzipped, mostly the headers that each answer repeats.
- Decisions: D10 to D13 (part 4).
- Files: `website/app/(reference)/`, `website/components/reference/`, `website/lib/reference/`, `website/scripts/remove-reference-pages.ts`, `website/scripts/build-fixture-sites.ts`, `website/scripts/fixtures/html-in-description.ts`, `website/playwright.config.ts`, `packages/core-protocol/src/agent-setup/agent-setup-texts.ts`.
- Open questions: none.
- Fixed from part 4's run (`d9f85509`), read when part 5 began: CodeQL refused the regular expression in `mcpAddressOf`, which is slow on many slashes; a loop is in its place. Two tests of `reference-pages.spec.ts` (WS-08.4) counted Next's own `HEAD` requests to the site as sent; reading requests to the site itself are allowed. That run was still going, with no other failure, when part 5 was pushed.
