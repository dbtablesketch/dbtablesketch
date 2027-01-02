# Roadmap sync

Keeps GitHub in line with the plan docs: labels, milestones, one issue per planned feature, and the [project board](https://github.com/orgs/dbtablesketch/projects/1) of the organization.

- Feature issues come from `docs/plans/02-feature-inventory.md` and `docs/plans/05-code-mode.md` (every `- XX-NN ...` item); each feature's phase comes from `docs/plans/03-feature-scope.md`, and the phase decides the release milestone.
- Labels, milestones, areas and the non-feature issues (planning, spikes, upkeep) are in `config.ts`.
- The board's texts, fields, views, status update and the tasks that are not in the plan docs are in `board.ts`. Change them there and run the sync, not on GitHub: what differs is put back. `sync-board.ts` does that.
- `roadmap-issue-numbers.json` maps each feature ID to its issue number, so running the sync again only updates what changed.
- `roadmap-project.json` holds the board's number, id and address. Without it the sync makes a new board.

```bash
bun scripts/roadmap/plan.ts            # count the roadmap issues per milestone
bun scripts/roadmap/plan.ts --check    # fail on duplicate IDs, IDs without an area, unplanned features (CI)
bun scripts/roadmap/sync.ts --dry-run  # print what would change on GitHub
bun scripts/roadmap/sync.ts            # sync labels, milestones, issues and the project board
bun scripts/roadmap/sync.ts --board    # only the board, in a minute; no issue is changed
```

To change a feature, edit the plan docs and run the sync; never edit a roadmap issue's text on GitHub, since the next sync replaces it. Features removed from the plan are listed at the end of a run, to close or re-plan by hand.

Board fields: each run reads the board once and sets only the Area, Target and Status values that differ from the plan, so a value changed by hand on a roadmap field is put back. A field missing an option (a new area or milestone) gets it added; the existing options keep their ids, so no item loses its value.

Board Status follows the feature's status in the table in `docs/plans/acceptance/README.md` (`boardStatusForAcceptance` in `config.ts`):

| Acceptance status | Board Status |
| --- | --- |
| Not started (or no row) | Todo |
| In progress | In Progress |
| Accepted | Done (the board then closes the issue) |
| Dropped | left as it is, and not added to the board |

Task issues (planning, spikes, upkeep) have no acceptance status: they get Todo when first added, keep whatever Status they are given by hand, and are Done once their issue is closed. `plan.ts --check` fails on an acceptance status the table above does not know.

## The board

- It has the features and tasks of the plan, every other open issue, and every issue with the label `bug` or `enhancement`, open or closed. Area, Target and Status of an issue that is not from the plan are filled once and are a person's to change afterwards.
- It never has an issue with the label `part`. GitHub gives each new board a workflow that adds the sub-issues of its items, which are the parts, so the sync deletes that workflow, and it removes a part that somebody added.
- Reported is the day a bug or request was opened. GitHub's own Created field cannot be used in a view through its API (2027-01-02), and "Bugs and requests" shows the newest first.
- A view that was changed on GitHub, or is changed in `board.ts`, is made again together with the views after it, since the order of the tabs is the order in which they were made.
- A new text of the status update in `board.ts` is posted as a new update; the earlier ones stay.
- A rate limit of GitHub stops the sync at once. Run it again some minutes later: it goes on where it stopped.
- New bugs and requests come in by themselves: the owner turned on "Auto-add to project" in the board's Workflows (2027-01-02), which GitHub's API cannot do. Its filter is `is:issue is:open label:bug,enhancement`. The next sync fills their Area and Reported, and adds the other open issues.

Closed issues whose feature is not Accepted (for example closed by a pull request's closing keyword) are listed at the end of a run, to reopen by hand; the sync never opens or closes an issue itself.

Tests: `plan.test.ts` covers parsing, the status mapping and the checks; `sync.test.ts` runs the sync against `fake-gh.ts`, an in-memory stand-in for `gh`, and proves a second run changes nothing (`bun run test`).
