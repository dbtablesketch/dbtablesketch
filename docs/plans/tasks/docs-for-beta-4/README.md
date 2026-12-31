# docs-for-beta-4 The docs of milestone 0.5.0 (#281)

The docs describe what works today (owner, 2026-12-25), and are brought up to date after each milestone. Since `0.1.0-beta.3` programs and AI agents can read a server's diagrams, make new ones and propose changes, an assistant answers beside the diagram, and the pages say nothing of it. The beta of 0.5.0 follows this task.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue docs-for-beta-4 part N from docs/plans/tasks/docs-for-beta-4/README.md.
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
| Worktree | `worktrees/docs-for-beta-4` | 2026-12-31 |
| Branch | `docs/docs-for-beta-4` from `origin/develop` at `843c0005`; each part pulls it first | 2026-12-31 |
| Commits | `<type>:[#281] summary` | 2026-12-31 |
| Pull request | #1498 (draft; part 4 marks it ready) | 2026-12-31 |
| CI | every part | 2026-12-31 |
| Issues | #281; part sub-issues #1494 to #1497 (label `part`) | 2026-12-31 |
| Criteria | none is ticked here; WS-03.4 (every feature in the docs) is ticked at 1.0.0 (tests name them; the adviser ticks them at the fold) | 2026-12-31 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (tests, commits, CI, end report line).
- Commit only to `docs/docs-for-beta-4`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#281] merge develop into docs/docs-for-beta-4"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: run no test, no lint, no type check and no build on it (owner, 2026-12-31): no `bun run check`, `eslint`, `svelte-check`, `cargo check`, `clippy`, `cargo fmt --check`, `cargo test`, `vitest`, `bun test` or Playwright. Write the tests, commit, push, and CI runs all of these; `prettier --write` on the changed files is fine. This goes before every line of this plan that asks for local checks. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/docs-for-beta-4/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Only docs and their tests change. A fault found in the app goes into Handoff with the steps that show it; the adviser files it.
- Every sentence is checked against the code or a test of today, never against a plan or the changelog alone. The words of buttons and menus are those of `apps/web/src/lib/i18n/`.
- What the docs do not say: a future feature, `planned`, another diagram product, the GitHub Pages copy as a way to host. A program for AI is named only where the app names it (the kinds of provider, the four programs of Connect an agent).
- The two ways to run the app are Browser and Self-Hosted, and a page says which one it is about, once, at its beginning, with who may do a thing (owner, admin, member, guest, the server's admin).
- Plain words, short sentences, steps as numbered lists; no screenshots; links to the app as `https://shibbir.me/dbtablesketch/app/`. No link to `/download/`.
- The routes and tools stand on the website at `/api/` and `/mcp/`, made from a release's files: the docs explain and link, and repeat no list of them. Those two pages are there only from the next release on, so look at how a link to them passes the site's crawl.
- A page that moves or goes leaves no link behind: look at who links it (`git grep` in `docs/wiki`, `website`, `apps/web/src`, `crates` and `README.md`).
- A new page is in its folder's `meta.json`, and its order fits `website/lib/docs/docs-page-order.test.ts`.
- No key, token or secret in an example looks like a real one.
- Parts 1 to 3 commit and do not push: each push runs the whole of CI, whose runners the beta's last feature needs. Part 4 pushes everything once and reads the checks. This goes before every line about pushing and about reading the check runs of the part before.
- Another session works on `feat/assistant-findings` (#1490). Leave its worktree alone.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-programs-and-agents.md` | opus | #1494 | `ai-and-programs/api-tokens.md` and `connect-an-agent.md`: tokens and their scopes, a first request, making a diagram, MCP for an agent |
| 2 | `part-02-proposals-and-your-ai.md` | opus | #1495 | `ai-and-programs/proposals.md` and `your-own-ai.md`: deciding about a proposal; Take to your AI, AI prompts, an agent in the browser, the review of changes |
| 3 | `part-03-the-assistant.md` | opus | #1496 | `ai-and-programs/assistant.md` and `self-hosting/assistant.md`: asking, findings and suggestions; the provider, limits and privacy |
| 4 | `part-04-editor-and-the-whole.md` | opus | #1497 | Profile photo, presenting, indexes and the start page in their pages, the server files gone, every page read once, and the pull request ready |

## Status

- [x] Plan drafted 2026-12-31.
- [x] Part 1 API tokens, the REST API and agents (2026-12-31; committed, not pushed, so no test has run)
- [x] Part 2 Proposals, your own AI, and an agent in the browser (2026-12-31; committed, not pushed, so no test has run)
- [ ] Part 3 The assistant, for people and for the admin
- [ ] Part 4 The rest, and one reading of the whole

## Decisions

- D1 (2026-12-31, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `docs/docs-for-beta-4`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-31, adviser): a new folder `ai-and-programs/`, between `working-together` and `self-hosting`, has your own AI, the assistant, proposals, API tokens with the REST API, and connecting an agent. Reason: people look for these by what they want to connect, and the app has one AI button for them.
- D3 (2026-12-31, adviser): setting the assistant up is a page of its own in `self-hosting/`, and what a person sees of it stands in `ai-and-programs/`. Reason: the admin and the person who asks are two readers, as with email.
- D4 (2026-12-31, adviser): `self-hosting/binaries.md` goes until 1.0.0. Reason: a new release has no server files (D33), and the docs say what works today.
- D5 (2026-12-31, part 1): the docs name the pages `/api/` and `/mcp/` in words ("**REST API**, in the menu of these docs"), without a link. Reason: a build without the release's files has no such page, so a link fails the crawl (WS-10.1) and `reference-absent.spec.ts`, which reads every docs page and `llms-full.txt` for it. The docs' sidebar has the link by itself once the page is there. For the same reason no title or description of a docs page says "REST API" or "MCP": `/llms.txt` lists them, and WS-08.3 checks it for those words.
- D6 (2026-12-31, part 2): the review of changes is explained once, in `your-own-ai.md#the-review`, and what only a proposal has (Edited since, a change that does not fit, the version from before) on `proposals.md`. Reason: the review is in both ways to run the app, proposals only in Self-Hosted.
- D7 (2026-12-31, part 2): who may read, send, delete and decide about proposals has four rows in the table of `working-together/access.md`, a page the part did not name. Reason: that table is the one place for levels (D4 of docs-for-beta-3), and `proposals.md` links it.

## Handoff

- Done: parts 1 and 2. Part 2 made `ai-and-programs/your-own-ai.md` (the AI button, Take to your AI, the review, an agent in the browser and its switch) and `proposals.md`, both in `meta.json` in the order your own AI, proposals, API tokens, agents. `api-tokens.md` has Propose a change and four more error codes, `connect-an-agent.md` links proposals. `access.md` has the four rows of D7 and says that proposals move along; `versions.md` names the version before a proposal; `live-editing.md` (Undo) names the review; `links-and-tools.md`, `import.md` and `export.md` lead to Take to your AI. AI prompts stays in `links-and-tools.md` and is linked. `keyboard-shortcuts.md` had Alt+K already.
- Which test shows what `proposals.md` says (Rust: `crates/dbtablesketch-server/tests/`, browser: `apps/web/tests/server/`):
  - read: anyone with the diagram, `proposal_rights.rs` (`pr_07_1_*`); the tab, its number and rows, `proposals-panel.spec.ts` (PR-02.1, PR-02.2, PR-02.5); the link, `proposal-link.spec.ts` (PR-02.3);
  - send, with Can comment: `v1_proposals.rs` (`ap_07_2_*`), at most 100 open `pr_01_4_*`;
  - look: `proposal-review.spec.ts` (PR-03.1 to PR-03.6, PR-05.2);
  - apply, with Can edit: `pr_07_1_*`, `proposal-review.spec.ts` (PR-07.4); one's own, and only in the review, `apply-proposal.spec.ts` (PR-07.3); undo and Reopen proposal there (PR-04.4), what the others read (PR-04.3); the version, `proposal_applying.rs` (`vh_07_1_*`) and `proposal-version.spec.ts`; without a live connection, `apply-proposal-without-live.spec.ts` (PR-04.8);
  - decline and reopen, with Can edit: `pr_07_1_*`, `proposals_api.rs` (`pr_04_5_*`, `pr_04_6_*`, `pr_06_2_*`), `proposals-preview.spec.ts` (PR-04.5);
  - delete, with Can edit or one's own with Can comment: `pr_07_1_*`, `proposals_api.rs` (`pr_06_3_*`), `proposals-preview.spec.ts` (PR-07.4);
  - 30 days: `proposal_store.rs` (`pr_06_1_*`); two at once: `proposal_moment.rs` (`pr_04_7_*`); a sender who leaves: `proposals_of_accounts.rs` (`pr_07_5_*`); moving: `diagram_moves.rs` (`pr_01_5_*`); copies, files and public links: `proposals_in_public.rs`.
- `your-own-ai.md`: `take-to-ai*.spec.ts` and `change-review*.spec.ts` in `apps/web/tests/e2e/`, `ai-menu.spec.ts`, and `agent-*.spec.ts` in both folders (MC-08).
- The request in `api-tokens.md` (Propose a change) is the first operation of the example in `openapi/v1.json`, a new date column, with another table and other names; `v1_proposal_example.rs` (`ap_07_6_the_example_of_the_description_*`) sends that example. The page's own text is sent by no test. Reading it later: `v1_proposal_reading.rs` (`ap_07_4_*`).
- Not run: any test, lint or type check (rules). Ran: prettier on the changed files (it passes over `docs/wiki/*.md`) and `bun scripts/ci/links.ts`, which passed. Nothing is pushed. From part 1, also not run yet: `website/lib/docs/connect-an-agent-page.test.ts`.
- To link: `your-own-ai.md#the-review`, `#apply-or-close`, `#when-you-cannot-apply`, `#take-to-your-ai`, `#an-agent-in-your-browser`; `proposals.md#go-back`; and from part 1 `api-tokens.md#make-a-token`, `#what-a-token-opens`, `#when-a-token-stops-working`, `#limits`, `connect-an-agent.md#connect-it`, `#what-an-agent-can-do`, `accounts-and-settings.md#programs-and-agents`, `https-and-proxy.md#programs-and-agents`.
- For part 3: link the review instead of explaining it again, and say only what the assistant does differently (Undo all). `your-own-ai.md` says that two entries of the AI button are for an AI of your own and does not name Ask the assistant: link `assistant.md` there. `meta.json` gets `assistant` after `your-own-ai` (D2).
- For part 4: `self-hosting/audit-log.md` does not list API tokens (made and revoked: personal ones in the server's log, a team's in the team's), `self-hosting/email.md` lacks the email about a new token, the roles table of `working-together/teams.md` lacks seeing and revoking the team's tokens, and `index.md` does not name the new folder.
- WebMCP, looked at on 2026-12-31: the repository variable `ORIGIN_TRIAL_TOKEN` is not set and the live app has no trial token, so the page says that Chrome needs it turned on in `chrome://flags`. Once the owner has set the variable, that is no longer so on the website, and `your-own-ai.md` has to say it.
- Seen in the app, for the adviser: the texts on `/settings/tokens` (`description`, `scopeHints.read`), on a team's tokens and at API for programs in the instance settings still say that a program can list diagrams and read "what each of them is". A token with Read also reads the whole schema. Part 2 found nothing new.
- Checked by the adviser on the commit 48972ee0 (part 2), read whole; who may do what was compared with `features/proposals/service.rs`: nothing was found.
- Left: parts 3 and 4.
- Decisions: D1 to D7, D6 and D7 new.
- Files: of part 2 `docs/wiki/ai-and-programs/` (all five), `docs/wiki/editor/` (`export.md`, `import.md`, `links-and-tools.md`, `versions.md`), `docs/wiki/working-together/` (`access.md`, `live-editing.md`).
- Open questions: none.
