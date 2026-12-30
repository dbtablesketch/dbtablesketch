# profile-photo A photo for the avatar (#1448)

Task A13 of the building order (`docs/plans/03-feature-scope.md`, Building order of Phase 4 and Phase 4b), milestone 0.5.0, on a server alone. After it a person has their photo where their initials stand today.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue profile-photo part N from docs/plans/tasks/profile-photo/README.md.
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
| Worktree | `worktrees/profile-photo` | 2026-12-31 |
| Branch | `feat/profile-photo` from `docs/profile-photo-plan` (local, on top of #1444) at `a3323983` | 2026-12-31 |
| Commits | `<type>:[#1448] summary` | 2026-12-31 |
| Pull request | none yet, see Local only below | 2026-12-31 |
| CI | every part | 2026-12-31 |
| Issues | #1448 (AC-07); part sub-issues #1449 to #1452 (label `part`) | 2026-12-31 |
| Criteria | AC-07.1 to AC-07.8 (tests name them; the adviser ticks them at the fold) | 2026-12-31 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/profile-photo`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#1448] merge develop into feat/profile-photo"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time. Run no tests on it (owner, 2026-12-27): no `cargo test`, `vitest`, `bun test` or Playwright; write them, push, and CI runs them. `cargo check`, `clippy` (without `--all-targets`, CI lints the tests; once near the end of the part, never beside another check), `cargo fmt --check` and `bun run check` stay. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/profile-photo/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- The original file never leaves the browser: not in a request, not in browser storage, not in a log.
- The server never decodes a picture and gets no library for it.
- It runs beside the tasks of lane B, which change the editor: keep the changes in `diagram-editor.svelte` to none if that is possible.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.
- **Local only for now** (owner, 2026-12-31): GitHub gives the account no runners, so nothing is pushed, no pull request is opened and no workflow is started until the adviser writes here that it is over. This goes before every other line about pushing, pulling, pull requests and CI in this plan and its parts. A part commits locally, runs the local checks, ticks itself in Status, names in Handoff each test that has not run, and ends.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-in-the-design-preview.md` | opus | #1449 | The avatar with a photo, and the section of the account page (the look of AC-07.1, AC-07.2, AC-07.6) |
| 2 | `part-02-kept-on-the-server.md` | opus | #1450 | The routes, the store and the limits (AC-07.4, AC-07.5, AC-07.7) |
| 3 | `part-03-wherever-the-name-is.md` | opus | #1451 | `avatar_id` beside each name, live too, and nowhere in public (the server's half of AC-07.6 and AC-07.8) |
| 4 | `part-04-in-the-app-and-ready.md` | opus | #1452 | The photo set in the settings and shown everywhere, and the pull request ready (AC-07.1 to AC-07.3, AC-07.6, AC-07.8) |

## Status

- [x] Plan drafted 2026-12-31.
- [x] Part 1 In the design preview (2026-12-31, committed locally; its tests have not run)
- [x] Part 2 Kept on the server (2026-12-31, committed locally; its tests have not run)
- [x] Part 3 Wherever the name is (2026-12-31, committed locally; its tests have not run)
- [ ] Part 4 In the app, and ready

## Decisions

- D1 (2026-12-31, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/profile-photo`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-31, adviser): one component draws a person's avatar everywhere, with the photo over the initials. Reason: AC-07.6 names seven places, and a photo that fails has to leave the initials in each.
- D3 (2026-12-31, adviser): every answer and message that tells a person's name to somebody signed in gets `avatar_id` beside it, null without a photo. Reason: D40; a list of its own would be another request for each page.
- D4 (2026-12-31, part 1): the places of AC-07.6 that had a name and no initials (messages, a team's members, Manage access, the Users page) get an avatar before the name, initials for who has no photo. The name moves right by the avatar's width and no row gets higher on a wide screen. Groups, invitations and the list of discussions get none. Reason: AC-07.6 names these places, and only the account menu and the people in a diagram had initials.
- D5 (2026-12-31, part 1): the preview's people keep their names (Ada, Bea and others), since many tests read them; the new account page preview has Shibbir.
- D6 (2026-12-31, part 2): an admin removes a photo with `DELETE /api/instance/users/{user_id}/avatar`, not `/api/users/...` as part 2 says. Reason: every other request about somebody's account is below `/instance/users`, whose table of rules checks the role and the audit event.
- D7 (2026-12-31, part 2): setting and removing one's own photo share a limit of 30 an hour for each account, in memory (429 `too_many_avatar_changes`); a refused file does not count. Reason: AC-07.4 asks for a limit and names no number, and the app's other limits are for one purpose each.
- D8 (2026-12-31, part 2): the JPEG has to end with its end marker, so one that is cut short or has something behind the picture is refused.
- D9 (2026-12-31, part 3): `avatar_id` stands beside a name where the app shows an avatar (AC-07.6), and not where the name is only part of a sentence or a plain list: `user_name` of a live batch, discussion or proposal event, a version's author, the audit log, a token's owner, an invitation, and the new owners of a team. This narrows D3. Reason: nothing would show it there, and the messages and threads inside a discussion event carry it already.
- D10 (2026-12-31, part 3): a photo that is set or removed tells `AccessChange::OfPerson`, as a new role does, so the connections ask again for what the others are told. Reason: that way exists, reaches every diagram the person has open, and costs one question for each connection.

## Handoff

- Done: parts 1 to 3, committed locally on `feat/profile-photo`, not pushed. Part 3: `avatar_id`, null without a photo, in the `user` of the session, sign-in and account answers, a team's members, Manage access, the Users page, everybody a discussion or a proposal names (the 409 `proposal_closed` too), and `joined` and `presence` of the live connection. It comes from a `LEFT JOIN` in the statement that reads the name, so no page has a query more. The app's clients make `photoAddress` of it, so photos already show wherever part 1 put a `PersonAvatar` that reads it.
- To look at from part 1: `/design-preview/profile-photo/` with `none`, `photo`, `refused` and `not-loaded`; `/d/online-shop?show=people` and `?show=sharing-team`; `/design-preview/teams/owner`; `/design-preview/users/few`; `/d/online-shop?show=discussions` in a server build.
- Checks of part 3: `cargo check` with every test file of the server, `cargo clippy` (without the tests) and `cargo fmt --check` pass; `prettier` and `eslint` pass on what changed. The web typecheck has the same 5 errors as before, all missing WASM modules. The changed statements were prepared on an empty SQLite database with every migration; on PostgreSQL none has been.
- Tests that have not run, in CI or here. Part 3: `tests/avatars_beside_names.rs` (AC-07.6) and `tests/avatars_not_in_public.rs` (AC-07.8), both new; the Rust tests whose expected answers got `avatar_id` (`diagram_access_list`, `discussion_mentions`, `discussion_reading`, `discussion_status`, `discussion_threads`, `live_access`, `live_presence`, `proposal_applying`, `proposal_moment`, `proposals_api`, `proposals_of_accounts`, `team_roles`, `user_list`); the shared examples (`live.test.ts` and `live/messages.rs`); `person-photo.test.ts` (new) and the client and presence tests. Part 2: `tests/avatars.rs`, the unit tests in `features/avatars/jpeg_size.rs` and `avatar_id.rs`, `guards`, `audit_events_of_settings`, `embed_tokens`, `v1_rights` and `describe-audit-event.test.ts`. Part 1: `small-photo.test.ts`, `profile-photo-preview.spec.ts`, the AC-07.6 test in `tests/server/discussions-preview.spec.ts`. And every existing suite on all three parts, parity too. Look first at the turned picture (`imageOrientation` together with `resizeWidth`) and the presence, users, team and Manage access tests.
- Not measured: the size of the Docker image, which needs a release build. No crate was added.
- Checked by the adviser on the commit `f1adcb4b` read against AC-07.4, AC-07.5 and AC-07.7, nothing found; no test of it has run.
- For the adviser: RT-02.6 in `05-sharing-teams.md` now says that a photo's id is told too. Its tick was left as it was; its Rust test reads the new field and has not run.
- Left: part 4.
- For part 4: `AuthUser` has `avatar_id`, and `photoOf(avatarId)` in `apps/web/src/lib/server-api/person-photo.ts` makes `{ photoAddress }` of it, or `{}`. `AccountMenu` takes `photoAddress` and nobody gives it one yet. `ProfilePhotoSection` (`name`, `photoAddress`, `onSave(photo)`, `onRemove()`, which reject with an error whose message is shown) goes above Profile in `account-page.svelte`; the preview puts it above the page itself, so take it out there. `PUT /api/account/avatar` answers the new `avatar_id`. Refusals: 415 `unsupported_media_type`, 413 `body_too_large`, 422 `invalid_fields` (field `image`), 429 `too_many_avatar_changes`. The Users page has no action to remove a photo yet. A discussion that is open keeps the photo of its last answer until it is read again, while the avatars in the top bar change within 5 seconds. On a second server on the same database a new photo shows once the person joins again. The changelog line is still to be written.
- Proposals: the panel is not on this branch. Once it is, `ProposalParticipant` in `features/proposals/proposal.ts` needs `photoAddress`, `server-api/proposals-client.ts` has to read `avatar_id` of `sent_by` and `closed_by` with `photoOf`, and `proposal-sender.svelte` and `proposal-head.svelte` show the names. A program's proposal has the photo of the person whose token sent it in `sent_by`; the part file says that such a proposal shows no photo, so part 4 shows none for the sender.
- Decisions: D1 to D10.
- Files: of part 1 `apps/web/src/lib/components/person-avatar.svelte`, `features/accounts/small-photo.ts`, `profile-photo-section.svelte`, `load-profile-photo-preview.ts`, `features/design-preview/preview-photos.ts`, `preview-profile-photo.svelte`, `i18n/profile-photo-messages.ts`, `tests/e2e/profile-photo-fixtures/`. Of part 2 `crates/dbtablesketch-server/src/features/avatars/`, `src/infrastructure/db/*/avatars.rs`, `tests/avatars.rs`. Of part 3 the `dto.rs` and the `*_sql.rs` of each feature above, `src/features/live/`, `packages/core-protocol/src/live.ts`, `server-api/person-photo.ts`; what is told where is in `docs/plans/09-core-interface.md`, A photo for the avatar.
- Open questions: none.
