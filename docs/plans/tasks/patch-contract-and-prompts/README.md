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
- [ ] Part 2 One truth, one version
- [ ] Part 3 The prompts
- [ ] Part 4 The page
- [ ] Part 5 The file for agents, and ready

## Decisions

- D1 (2026-12-28, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/patch-contract-and-prompts`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-28, adviser): the contract comes from the Rust types by `schemars` (MIT) behind a cargo feature that no build of the server or of WebAssembly turns on, with the doc comments as descriptions, unless part 1 finds that it cannot say what serde takes. Reason: `ts-rs` makes the TypeScript types the same way, and a file by hand would need a second truth for 50 operations.
- D3 (2026-12-28, adviser): when the contract is longer than 48,000 characters, it gets shorter by shared `$defs`, no line breaks and shorter descriptions, in this order, and no operation is left out. Reason: MC-07.6 wants it to fit into one answer.
- D4 (2026-12-28, adviser): the source of the rules and examples is a module without imports from the app or the website, in `packages/core-protocol/`. Reason: both use that package's workspace, and neither may import the other.
- D5 (2026-12-28, adviser): a patch with another `version` is refused before its operations are read. Reason: a later version may have operations that this app would report as mistakes.
- D6 (2026-12-29, part 1): the contract refuses every unknown field (`additionalProperties: false`), as the operations' types do. The core refuses one inside `set` and inside a new object, but ignores one beside `op` and in a position, a move, a bend, a route or a record's cell; part 2 makes `patch.apply` refuse those too. Reason: AL-03.3 wants an unknown field to fail both, and an ignored typing mistake would lose what the writer meant.

## Handoff

- Done: part 1. `packages/core-protocol/schema-patch-contract.json` is made from the operations' Rust types: `bun scripts/ci/schema-patch-contract.ts --write` writes it, and the CI step "The patch contract matches its Rust source (AL-03.1)" runs the script without `--write`. It holds a patch for a new diagram at its root (47 operations) and `$defs/proposal` (42), each with `version` (1, optional) and `ops`.
- Length: 46,921 characters of the 48,000. The bare schema was 73,455 with line breaks and 44,890 without; now each definition has a line of its own, and `op` and `kind` have descriptions too. 1,079 are left, so a longer description needs a shorter one elsewhere (D3).
- Names for part 2: the refused operations are `$defs/RefusedOperation` (3) and `$defs/RefusedInProposal` (5 more) as an `enum`, from `REFUSED_OPERATIONS` (`editing/link_patch.rs`, which `patch.apply` uses) and `REFUSED_IN_PROPOSALS` (`patch_contract.rs`). Each operation is a definition under its own name, `$defs/table.add`. The package exports the file as `@dbtablesketch/core-protocol/schema-patch-contract.json`. `ajv` compiles it with `strict: true, allowUnionTypes: true`.
- Size: `core.wasm` before `wasm-bindgen` has 1,714,901 bytes before and after this part, and `schemars` is in neither the server's nor the WebAssembly modules' dependencies.
- Checked by the adviser on Status, D6, Handoff and the list of changed files; the diff is read while part 2 runs, and what is found goes into its tab. Its tests had not run yet
- Left: parts 2 to 5.
- For part 2, where the core and the contract still differ:
  - The core takes unknown fields in the places D6 names; the contract does not.
  - The core takes a `schema.add` without `comment` and an `enum.add` without `schema_id`, `values` or `comment`; the contract asks for them, as the types `Schema` and `Enum` do. Types of their own (as `NewTable`) would fix it; the generated protocol types change with them.
  - A schema cannot say everything the core checks: ids that exist, `horizontal_ys` one fewer than `vertical_xs`, no `height` for a table, a hex color or a note color in `objects.recolor` by the kind of object.
- Decisions: D1 to D6.
- Files: `crates/dbtablesketch-core/src/patch_contract.rs`, its example `examples/patch_contract.rs` and the feature `patch-contract`; the marks in `operations/operation_types.rs` and `model/`; `scripts/ci/schema-patch-contract.ts` with its test; `packages/core-protocol/src/schema-patch-contract.test.ts`; `ci.yml`, `changes.ts`, `workflow-gates.test.ts`; `docs/plans/09-core-interface.md`.
- CI on the commit before this part (`44cda393`) passed. CI on this part's commit is still open. Not run yet: the tests of this part (`schema-patch-contract.test.ts` in both places, `workflow-gates.test.ts`). Part 2 reads those check runs first.
- Open questions: a proposal's `table.add` may still carry `records`, though D30 says that a proposal cannot change sample rows; AL-03.2 names only the operations. The task that builds proposals decides.
