# Part 2: Proposals

## Goal

A change can be proposed, looked at on the canvas and applied or declined by a person.

## Read first

1. This plan's README and part 1's Handoff.
2. PR and VH-07 in `docs/plans/02-feature-inventory.md` (`grep -n`).
3. VH-01, VH-04 and VH-05 in `docs/plans/acceptance/02-diagrams-and-storage.md`, RT-01, RT-05 and RT-07 in `docs/plans/acceptance/05-sharing-teams.md`.
4. The schema patch in `docs/plans/09-core-interface.md`, if it is there (`grep -n patch`).
5. The files the Code section names.

## Known facts

- Compare mode shows two versions side by side on the canvas with added, changed and removed objects (VH-05): a proposal's view should be the same thing with other words.
- Restore tags a version first and is one undo step that is all or nothing (RT-05.5); on a server the document changes under a proposal all the time.
- The core's operations are the one way to change a document; a patch has to become operations.
- Restore and undo changed since the inventory: a Restore tags first and names who is editing (RT-07.6), a step that changes the whole diagram goes back whole or not at all (RT-05.5), and the others get one sentence about it. Applying a proposal should be told the same way.
- A person's own tokens can send a proposal (`read_write`); applying one is never open to a token.
- The presence, discussions and mail features of 0.4.0 stand beside this: say whether a new proposal is a kind of notification (AC-06), and keep it small.
- Begin with the check runs of `14a2db16`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `docs/plans/acceptance/06-ai-api.md`, `docs/plans/acceptance/05-sharing-teams.md`, `docs/plans/acceptance/02-diagrams-and-storage.md`, `docs/plans/acceptance/README.md`, `docs/plans/04-decisions.md`, `06-data-model.md`, `09-core-interface.md`.

1. **The patch's format** (AL-03): what it can say, by names or ids, its published JSON Schema, its version, what is refused; the same for the API, MCP, the assistant and links.
2. **A proposal**: who may send, see, apply, decline, reopen and delete one, in the matrix of D24; its states and how long it lives.
3. **Against a newer document**: what still applies, what does not, and what the person sees; decide between refusing and applying what fits.
4. **On the canvas**: the pane, the diff, stepping by keyboard, Undo after apply, everybody else who has the diagram open.
5. **The version before** (VH-07) and its name.

## Steps

1. `git pull` on `docs/phase-4-criteria`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PR-01 to PR-07, VH-07, AP-07 and AL-03 have criteria.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No way leads from a token to an applied proposal without a person with edit.
- Tick this part in README Status and rewrite README Handoff.
