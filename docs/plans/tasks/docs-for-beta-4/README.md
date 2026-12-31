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
- [x] Part 3 The assistant, for people and for the admin (2026-12-31; committed, not pushed, so no test has run)
- [ ] Part 4 The rest, and one reading of the whole

## Decisions

- D1 (2026-12-31, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `docs/docs-for-beta-4`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-31, adviser): a new folder `ai-and-programs/`, between `working-together` and `self-hosting`, has your own AI, the assistant, proposals, API tokens with the REST API, and connecting an agent. Reason: people look for these by what they want to connect, and the app has one AI button for them.
- D3 (2026-12-31, adviser): setting the assistant up is a page of its own in `self-hosting/`, and what a person sees of it stands in `ai-and-programs/`. Reason: the admin and the person who asks are two readers, as with email.
- D4 (2026-12-31, adviser): `self-hosting/binaries.md` goes until 1.0.0. Reason: a new release has no server files (D33), and the docs say what works today.
- D5 (2026-12-31, part 1): the docs name the pages `/api/` and `/mcp/` in words ("**REST API**, in the menu of these docs"), without a link. Reason: a build without the release's files has no such page, so a link fails the crawl (WS-10.1) and `reference-absent.spec.ts`, which reads every docs page and `llms-full.txt` for it. The docs' sidebar has the link by itself once the page is there. For the same reason no title or description of a docs page says "REST API" or "MCP": `/llms.txt` lists them, and WS-08.3 checks it for those words.
- D6 (2026-12-31, part 2): the review of changes is explained once, in `your-own-ai.md#the-review`, and what only a proposal has (Edited since, a change that does not fit, the version from before) on `proposals.md`. Reason: the review is in both ways to run the app, proposals only in Self-Hosted.
- D7 (2026-12-31, part 2): who may read, send, delete and decide about proposals has four rows in the table of `working-together/access.md`, a page the part did not name. Reason: that table is the one place for levels (D4 of docs-for-beta-3), and `proposals.md` links it.
- D8 (2026-12-31, part 3): `configuration.md` lists the `DBTABLESKETCH_ASSISTANT_*` variables, and `configuration-page.test.ts` no longer leaves them out. Reason: that exception was there until the app has an assistant to turn on.

## Handoff

- **The owner paused the work on 2026-12-31, after this part.** Part 4 starts only when the adviser says so. Nothing of parts 1 to 3 is pushed.
- Done: parts 1 to 3. Part 3 made `self-hosting/assistant.md` (what is sent, the kinds of provider, a model of one's own, the fields, the key, the test and its steps, from outside, limits, the last failure and 30 days, off) and `ai-and-programs/assistant.md` (asking, quick actions, where messages go, a suggestion, findings, Arrange tables, where the chat is kept, failures), both in `meta.json`. Changed: `configuration.md` (seven variables, D8), `accounts-and-settings.md` (the section), `email.md` (the secret key), `access.md` (a row for asking), `your-own-ai.md` (the AI button, and These would be lost in the review).
- **The docs need `feat/assistant-findings` (#1490) in `develop` before this branch merges.** It had not merged; the pages were written from its commit `df04caaa`. Only there are: the quick actions, findings and their badges, Apply on a card, Review selected, Arrange tables, These would be lost, the issues at a suggestion, and the names and issues sent with a review. If it changes before it merges, compare `assistant.md` with `answer-card-messages.ts`, `assistant-command-messages.ts` and `change-loss-messages.ts`.
- Every field of the Assistant section was compared by hand with `assistant-section.svelte` and `assistant-settings-messages.ts`, and the variables with `config.rs`. The steps of the test are those of `test_request.rs`, the limits those of `answering.rs`, `open_answers.rs`, `question.rs` and `usage.rs`. Two sentences are general knowledge and not in the code: that `localhost` in Docker is the container itself, and that many servers for a local model read only a few thousand tokens unless allowed more.
- Not run: any test, lint or type check (rules). Ran: prettier on the two `meta.json` and the changed test (it passes over `docs/wiki/*.md`), and `bun scripts/ci/links.ts`. To run in CI for the first time: `website/lib/docs/connect-an-agent-page.test.ts` (part 1) and the changed `website/lib/docs/configuration-page.test.ts` (part 3).
- To link: `ai-and-programs/assistant.md#where-your-messages-go`, `#findings-of-a-review`, `#arrange-tables`, `#where-the-chat-is-kept`; `self-hosting/assistant.md#what-is-sent`, `#send-a-test-request`, `#limits`; from the parts before `your-own-ai.md#the-review`, `#take-to-your-ai`, `#an-agent-in-your-browser`, `proposals.md#go-back`, `api-tokens.md#make-a-token`, `#limits`, `connect-an-agent.md#connect-it`, `accounts-and-settings.md#programs-and-agents`.
- For part 4: `self-hosting/audit-log.md` does not list API tokens (made and revoked: personal ones in the server's log, a team's in the team's), `self-hosting/email.md` lacks the email about a new token, the roles table of `working-together/teams.md` lacks seeing and revoking the team's tokens, and `index.md` does not name the new folder. `canvas.md`, Lay out everything again, could link Arrange tables. `docs/wiki/meta.json` has `ai-and-programs` since part 1.
- WebMCP, looked at on 2026-12-31 by part 2: the repository variable `ORIGIN_TRIAL_TOKEN` is not set and the live app has no trial token, so `your-own-ai.md` says that Chrome needs it turned on in `chrome://flags`. Once the owner has set the variable, that is no longer so on the website, and the page has to say it.
- Seen in the app, for the adviser:
  - from part 1: the texts on `/settings/tokens` (`description`, `scopeHints.read`), on a team's tokens and at API for programs in the instance settings still say that a program can list diagrams and read "what each of them is". A token with Read also reads the whole schema;
  - from part 3: with #1490, a review also sends the counted names and the issues of the diagram (`review_facts.rs`), which neither the consent in the panel (`assistant-messages.ts`, `consent.sent`) nor the description of the Assistant section names. The docs say it.
- Which test shows what `proposals.md`, `your-own-ai.md` and `api-tokens.md` say is in this file at the commit `9e98aaf8`.
- Checked by the adviser on the commit ade83bae (part 3), read whole; the settings were compared with `config.example.toml` and the consent with `assistant-messages.ts`: the pages are right, and two texts of the app are not (part 4).
- Left: part 4.
- Decisions: D1 to D8, D8 new.
- Files: of part 3 `docs/wiki/ai-and-programs/` (`assistant.md`, `your-own-ai.md`, `meta.json`), `docs/wiki/self-hosting/` (`assistant.md`, `accounts-and-settings.md`, `configuration.md`, `email.md`, `meta.json`), `docs/wiki/working-together/access.md`, `website/lib/docs/configuration-page.test.ts`.
- Open questions: none.
