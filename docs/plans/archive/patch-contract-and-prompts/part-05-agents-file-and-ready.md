# Part 5: The file for agents, and ready

## Goal

An agent that finds the site knows how to hand somebody a diagram.

## Read first

1. This plan's README and part 4's Handoff.
2. AL-02 in `docs/plans/acceptance/06-ai-api.md` (`grep -n`).
3. WS-05.1 and WS-10.1 in `docs/plans/acceptance/08-distribution-website.md`.
4. The files the Code section names.

## Known facts

- `website/lib/llms/` writes `/llms.txt`; every link in it is checked.
- AL-02.3's link from `/llms.txt` to `/agents.md` is ticked later, since it also names the reference pages; put the link in now when WS-05.1's test allows it.
- For part 5, first of all: develop conflicts with this branch, so CI starts no run (three checks only). Merge it (`git merge origin/develop -m "chore:[#204] merge develop into feat/patch-contract-and-prompts"`). The one conflict is the long comment of `performance-budgets.json`: develop changed a folder's name in it (`tasks/` to `archive/` of `discussion-badges`), this branch added its sentence about 1,160,000; keep both. Push that at once, so the tests of part 4 run while you work, and hold the next push until they have ended.
- From reading part 4: between Review and Import somebody else can add the first object to an empty shared diagram. `patch.apply` then refuses with "patch.apply needs a diagram without objects", which nobody understands. Look again in `apply` of `editor-import-source.ts`: with objects there by then, take the reading that is kept (`applyImport`) as for a diagram that had some. With a unit test.
- On a server, one test with two browsers: a patch imported into an open, shared, empty diagram arrives at the other one with its tables, note and group, and one undo takes it back at both. `patch.apply` was only used on drafts before.
- `CV-25.4` and `CM-03.6` miss by a hair on slow runners: run `performance` again (`gh run rerun <run> --failed`), once the other jobs of that run have ended. Never widen them.
- `discussions-live-and-mails` (#1278) or this branch merges first, whichever is green first.
- Begin with the check runs of `94795f8e`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `website/app/agents.md/route.ts` (new), `website/lib/agents/` (new, with a test), `website/lib/llms/`, `website/tests/`, `CHANGELOG.md`, `docs/plans/11-ui-architecture.md`.

1. **`/agents.md`** from part 3's source: each kind of link with an example, 64,000 characters, the contract's address, the five dialects; at most 10,000 characters, no shell command, no token.
2. **Tests**: each example opens with the app's own reader; the addresses in it are the site's and the repository's alone.
3. **The changelog** has a line for the page and one for the file and the contract.
4. **The whole way** in one test: copy the prompt, follow it with the encoder of part 3, open the link, save.

## Steps

1. `git pull` on `feat/patch-contract-and-prompts`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- AL-02.1 and AL-02.4 have tests that name them.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every criterion of Base has a test that names it, or stands in Handoff as open.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
