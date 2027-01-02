# Part 7: Guests on screen

## Goal

A guest gets from the link to the diagram, and can leave it again.

## Read first

1. This plan's README and part 6's Handoff.
2. TM-06 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `/invite` is `features/teams/invitation-page.svelte` with its steps in `invitation-state.svelte.ts`; it knows teams only. The link of a team's invitation shows in `invitation-link.svelte`, which only Done closes.
- Shared with me is a place of the switcher already (`?shared=true`).
- Nobody has seen part 6's dialog. When its e2e and server e2e jobs have passed, nothing more is needed; when one failed, look at its picture before changing a test.
- An invitation's token stands only after `#` in the link and in the body of `read` and `accept`; it is taken out of the address bar as the team's page does. The link shows once, as in `invitation-link.svelte`; use that component again rather than a second one.
- After Leave the card goes at once and the focus lands on something that is still there; a failed Leave keeps the card and says why. The question names the diagram, not a team.
- The form to invite keeps what was typed when the server refuses. `guest_level` cannot come from it, since it offers view and comment only; the line that a team is the way to edit together stands beside the choice.
- A guest who has the diagram open while they are removed gets the banner of part 2; no new text for it.
- `totalGzipBytes`: `email-sending` has 920,000 for itself too, so whichever merges second adds both. If parts 7 and 8 need more than the 4,333 bytes left, raise it with the numbers in Decisions.
- Begin with the check runs of `58f92f8a`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `apps/web/src/lib/features/sharing/`, `apps/web/src/lib/features/teams/invitation-*`, `apps/web/src/lib/features/dashboard/diagram-card-menu.svelte`, `apps/web/src/lib/features/design-preview/`, `apps/web/tests/server/guests.spec.ts`.

1. **Invite a guest** in Manage access: email, view or comment, then the link to copy, shown once. Guests and pending invitations have their own part of the list, with Change, Remove and Revoke; editing is not offered, with a line that says a team is the way.
2. **`/invite` for a diagram**: its name, who invited, the level; Open the diagram in place of Join. The preview gets these states.
3. **Shared with me**: the card's level, star, Export and Make a copy, and Leave, which asks first; after it the card is gone.
4. **Tests** with an invited person without an account and one with; every request's URL is without the token; axe; 360 px.

## Steps

1. `git pull` on `feat/people-and-guests`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TM-06.4 has its Playwright test; TM-06.1, TM-06.2 and TM-06.5 are shown in one from the invitation to the removal.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A guest's screens name no team.
- Tick this part in README Status and rewrite README Handoff.
