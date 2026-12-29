# patch-contract-and-prompts The patch format and prompts for a chat (#204)

Task A1 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), the first of milestone 0.5.0. One file says what a patch may hold, for links today and for the API, proposals, MCP and the assistant later. A tools page gives prompts with which any chat answers with a link that opens the diagram, and the website has a file that tells agents the same.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue patch-contract-and-prompts part N from docs/plans/tasks/patch-contract-and-prompts/README.md.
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
| Worktree | `worktrees/patch-contract-and-prompts` | 2026-12-28 |
| Branch | `feat/patch-contract-and-prompts` from `origin/develop` at `1c23e487`; each part pulls it first | 2026-12-28 |
| Commits | `<type>:[#204] summary` | 2026-12-28 |
| Pull request | #1285 (draft; part 5 marks it ready) | 2026-12-28 |
| CI | every part | 2026-12-28 |
| Issues | #204 (AL-03), with #202 (AL-01) and #203 (AL-02); part sub-issues #1280 to #1284 (label `part`) | 2026-12-28 |
| Criteria | AL-01.1 to AL-01.6, AL-02.1, AL-02.4 and AL-03.1 to AL-03.5; AL-03.1 waits for `api-reading` and AL-03.4 for `api-creating` with their server halves, AL-02.2 and AL-02.3 are `mcp-setup-and-reference`'s (tests name them; the adviser ticks them at the fold) | 2026-12-28 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/patch-contract-and-prompts`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#204] merge develop into feat/patch-contract-and-prompts"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy`, `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/patch-contract-and-prompts/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The contract is made from the core's own types and never written by hand beside them, so the two cannot differ. What is made is committed, and CI fails when it is not up to date, as with the types in `packages/core-protocol/src/generated/`.
- One source for the link rules, the examples and the driver names: the tools page and `/agents.md` both read it (AL-02.4).
- Neither a prompt, nor the page, nor `/agents.md` names an AI product, the REST API or MCP. The API and MCP do not exist yet, and the site describes only what works today.
- The design preview gets the page first and is built from the same component. Never change what the preview had before.
- No request leaves the page with anything a person typed or chose; the editor loads no file of it.
- Other tasks run beside this one in the canvas, the discussions and the pictures: leave `features/canvas/`, `features/discussions/`, `features/sharing/` and `features/thumbnails/` alone.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-contract.md` | opus | #1280 | `schema-patch-contract.json`, made from the core's types, with its length known (AL-03.1's file, AL-03.2) |
| 2 | `part-02-one-truth.md` | opus | #1281 | Fixtures that pass both or fail both, the patch's version, and the file on the website (AL-03.1, AL-03.3 to AL-03.5) |
| 3 | `part-03-the-prompts.md` | opus | #1282 | Two prompts for each dialect whose rules are enough to write a link that opens (AL-01.2 to AL-01.4) |
| 4 | `part-04-the-page.md` | opus | #1283 | `/tools/ai-prompts` in both builds, first in the design preview (AL-01.1, AL-01.4 to AL-01.6) |
| 5 | `part-05-agents-file-and-ready.md` | opus | #1284 | `/agents.md` on the website, and the pull request ready (AL-02.1, AL-02.4) |

## Status

- [x] Plan drafted 2026-12-28.
- [x] Part 1 The contract (2026-12-29)
- [x] Part 2 One truth, one version (2026-12-29)
- [x] Part 3 The prompts (2026-12-29)
- [ ] Part 4 The page
- [ ] Part 5 The file for agents, and ready

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/patch-contract-and-prompts`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): the contract comes from the Rust types by `schemars` (MIT) behind a cargo feature that no build of the server or of WebAssembly turns on, with the doc comments as descriptions, unless part 1 finds that it cannot say what serde takes. Reason: `ts-rs` makes the TypeScript types the same way, and a file by hand would need a second truth for 50 operations.
- D3 (2026-12-28, adviser): when the contract is longer than 48,000 characters, it gets shorter by shared `$defs`, no line breaks and shorter descriptions, in this order, and no operation is left out. Reason: MC-07.6 wants it to fit into one answer.
- D4 (2026-12-28, adviser): the source of the rules and examples is a module without imports from the app or the website, in `packages/core-protocol/`. Reason: both use that package's workspace, and neither may import the other.
- D5 (2026-12-28, adviser): a patch with another `version` is refused before its operations are read. Reason: a later version may have operations that this app would report as mistakes.
- D6 (2026-12-29, part 1): the contract refuses every unknown field (`additionalProperties: false`), as the operations' types do. The core refuses one inside `set` and inside a new object, but ignores one beside `op` and in a position, a move, a bend, a route or a record's cell; part 2 makes `patch.apply` refuse those too. Reason: AL-03.3 wants an unknown field to fail both, and an ignored typing mistake would lose what the writer meant.
- D7 (2026-12-29, part 2): `patch.apply` holds the fields beside `op` and in the five inner objects in a list of its own (`editing/patch_fields.rs`), which a test compares with the contract. Reason: the types themselves are also those of files and live batches, which go on passing over unknown fields, and reading each operation into its type would add their readers to `core.wasm`.
- D8 (2026-12-29, part 2): the app checks a link's `version`; the core gets only `ops`. Any `version` but the number 1 is another version, a text or `null` too. Reason: D5, and a link's text never reaches the core. `/v1` checks its own (`api-creating`).
- D9 (2026-12-29, part 2): the check for AL-03.5 warns and passes when GitHub does not give the tag, and fails when a stable tag has no patches. Reason: a moved folder would otherwise turn it off unnoticed.
- D10 (2026-12-29, part 3): a chat's link keeps only letters, digits, the hyphen and the period, so also `_ * ~ ! ' ( )` are encoded, which `encodeURIComponent` keeps. Reason: Markdown cuts or changes a link with them, and a rule without exceptions is the shortest to follow.
- D11 (2026-12-29, part 3): the patch prompt says a column with a few values in the dialect's way: `enum.add` on PostgreSQL alone, an `enum` type with values on MySQL and MariaDB, a text with a check on SQLite and SQL Server. Reason: only PostgreSQL has named enums.

## Handoff

- Done: parts 1 to 3. Part 3 is `packages/core-protocol/src/link-prompts/`, without imports from the app or the website:
  - `link-rules.ts`: `encodeLinkText`, `linkStart`, `writeLink`, `newDiagramAddress`, `plainCharacters` (the characters that stay, in words and as a pattern), `driverOfDialect`, `dialectNames`, `longestChatLinkLength` (8,000), `longestLinkLength` (64,000).
  - `examples.ts`: `exampleText(kind, dialect)` and `examplePatch(dialect)`: customers and orders in SQL, and as a patch with a note and a group.
  - `prompt-texts.ts`: `writePrompt(kind, dialect, appAddress)`, `kind` being `ddl` or `patch`; and the explained operations and column fields as data, which tests hold to the contract.
- Two entries of the package: `@dbtablesketch/core-protocol/link-prompts` has everything, `/link-rules` the rules alone. The app's `driver-link.ts` and `longest-link.ts` take their values from `/link-rules`, so there is one source (AL-02.4). The editor must import only `/link-rules`.
- For part 4: `appAddress` is the app's own, ending in `/` (`https://.../app/`); a search or hash in it is dropped. The prompt ends with "WHAT I NEED" and an empty line, where the person writes. For a long answer it says: open `<app address>?driver=...`, "then choose Import and paste it there", with the SQL or the JSON in a code block. **Import does not read a patch yet** (nothing in `import-dialog/` knows one), so part 4 has to add that, or the patch prompt promises what does not work. The page is the only place that may import `/link-prompts`.
- For part 5: the website does not depend on `@dbtablesketch/core-protocol` yet; add it as `workspace:*` and run `bun install`.
- Length: the patch prompt is about 8,300 characters, the SQL prompt 2,600. The patch example's link has about 2,000 to 2,200 characters for two small tables, so in 8,000 fit about eight; the rest is what the code block is for.
- Not in the changelog yet: nobody sees a prompt before part 4's page.
- Not run yet: this part's tests, `link-rules.test.ts`, `examples.test.ts`, `prompt-texts.test.ts` (in `packages/core-protocol/src/link-prompts/`) and `prompt-links.test.ts` (in the app). `open-diagram-link.test.ts` takes `withNumberedIds` from the new `numbered-ids.ts`.
- CI on part 2's commit (`90a920a1`) ran to its end: every check passed, with all tests of parts 1 and 2, but `server e2e` (and `passed`, which follows it). There DS-03.7 in `discussions-badges-many.spec.ts` failed twice: the helper `zoomTo` pressed Zoom out before the step before it had ended. #1278 and #1286 have the same mend; this branch took the identical file in a commit of its own, so they merge without a conflict. TM-08.6 in `single-sign-on-account.spec.ts` was flaky and passed on its second try.
- Sizes there, gzip: `core.wasm` 471,852 bytes of 472,000, so **148 are left**, and the next change to the core needs a smaller core or a higher budget; `live-core.wasm` 552,287 of 600,000; first load 177,528 of 190,000; all JavaScript 1,043,397 of 1,046,000, so **2,603 are left**, while the prompts alone are 4,131 minified: part 4 has to raise the total's budget (`performance-budgets.json`), with its numbers here. Part 3 changed no Rust.
- CI on part 3's commit is still open; part 4 reads it first.
- Decisions: D1 to D11.
- Files: `packages/core-protocol/src/link-prompts/`, `packages/core-protocol/package.json`; `apps/web/src/lib/features/diagram-links/` (`longest-link.ts`, `numbered-ids.ts`, `prompt-links.test.ts`, `open-diagram-link.test.ts`), `apps/web/src/lib/features/diagrams/driver-link.ts`.
- Open questions: a proposal's `table.add` may still carry `records`, though D30 says that a proposal cannot change sample rows; AL-03.2 names only the operations. The task that builds proposals decides.
- Checked by the adviser on the whole diff, Status, D10 and D11, Handoff and CI on part 2's commit, where all tests of parts 1 and 2 passed. Its own new tests had not run yet
- Left: parts 4 and 5.
