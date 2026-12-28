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
