# Part 3: Ready

## Goal

The pull request can merge.

## Read first

1. This plan's README and part 2's Handoff.
2. Part 2's Handoff.
3. `docs/plans/04-decisions.md`, D35.
4. The files the Code section names.

## Known facts

- `docs/wiki/ai-and-programs/your-own-ai.md` says that Chrome needs WebMCP turned on in `chrome://flags`. That stays true until 162 is out, and `stable-release` is changing the wiki: name it in Handoff, do not change it.
- The origin trial's token is for the old names alone; the new ones need none from 162 on (D35, The trial).
- The commits after `ef995d82` are only local, and the run on it has not begun. This part is small: do it, then push everything once, at its end, and cancel the runs on `ef995d82`. Then read CI on the head commit; `gh pr ready` only once every check has passed. Wait for it with one quiet loop in the background, not with turns.

## Code

Files: `docs/plans/04-decisions.md` (D35 alone).

1. **D35, One adapter**: what the adapter knows since this task, which names win, the hints that were chosen, and that the old names go once Chrome's trial of them has ended (166).
2. **Size**: the first load and all JavaScript before and after, from the `js` job, in Handoff.
3. **The description** of the pull request from what was built and tested.

## Steps

1. `git pull` on `fix/browser-tools-162`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run no check on the laptop, CI does (README, Rules); `prettier --write` on the changed files.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- D35 no longer says that the adapter still needs the new names.
- Handoff names the one line of the wiki that changes when Chrome 162 is out.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
