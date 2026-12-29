# Part 4: Mentions on the server

## Goal

A mention names an account and tells nobody more than they may know.

## Read first

1. This plan's README and part 3's Handoff.
2. DS-09 and DS-03.6 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. D27 in `docs/plans/04-decisions.md`, Mentions and Unread.
4. Discussions in `docs/plans/06-data-model.md`.
5. The files the Code section names.

## Known facts

- `discussion_mentions` (`message_id`, `user_id`) does not exist: the next free migration for both databases, 0022 on 2026-12-29. The unread rule is `is_unread` in `crates/dbtablesketch-server/src/infrastructure/db/discussion_sql.rs`, with `read_before` and `last_read_number`.
- Everybody whose level is not none comes from teams, groups, grants and the owner: `crates/dbtablesketch-server/src/features/access/` has one place for levels; a list of people may exist for Manage access (`diagram_access_list.rs` tests it). Suspended accounts are not offered.
- `tellingOfChanges` tells nothing of a changed text, since it was no news to anybody; a mention added by a change is news from now on.
- The list of threads cuts the beginning of the first message at a length: it must not cut an id in two, and it needs the names too.
- `PUBLIC_ROUTES`, the table of rights and the audit's list each need a line for a new route or fail their tests.
- The mention of DS-07.1 goes into `discuss_library` of `tests/common/discussion_steps.rs`, which counts its events.
- For part 4, from the adviser: `a96b491a` is the first commit whose Rust jobs can pass, so its run gives the numbers of `live_batch_speed` that part 1's Done when asks for. Hold your first push until rust (ubuntu-latest), server tests (PostgreSQL 15), server e2e and docker image have ended on it; read each by its own line, and write the numbers and the image's size here.
- The other branch at work (`patch-contract-and-prompts`) has no migration, so 0022 is free.
- Begin with the check runs of `a96b491a`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/migrations/` (both), `crates/dbtablesketch-server/src/features/discussions/` (`mentions.rs` new, `message_text.rs`, `service.rs`, `repository.rs`, `dto.rs`, `routes.rs`, `handlers.rs`), `crates/dbtablesketch-server/src/infrastructure/db/`, `crates/dbtablesketch-server/tests/discussion_mentions.rs` (new), `tests/discussion_marks.rs`, `tests/discussions_in_public.rs`, `docs/plans/06-data-model.md`, `docs/plans/09-core-interface.md`.

1. **`mentioned_ids(text)`**: every `@{id}` with the form of an account id, each once, at most 50 for a message; anything else is text.
2. **`GET .../discussions/people`** from comment on, as DS-09.2 has it, by name, without the person themself.
3. **A write** judges its new mentions in its transaction by the same rule, and refuses with one body for all three cases.
4. **`mentions`** in every message, thread and event; an account that is gone is not among them.
5. **Unread**: a mention stored before the first opening counts until it is read; Mark all as read clears it too.
6. **Tests**: owner, member, guest and a guest who may see only writers; a person who lost access; the message changed later; a deleted account; DS-07.1 with a mention.

## Steps

1. `git pull` on `feat/discussions-live-and-mails`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- `tests/discussion_mentions.rs` names DS-09.2 and DS-09.3, and the tests of DS-03.6 and DS-07.1 have mentions; all pass on both databases.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The three refusals of DS-09.3 are equal byte for byte and take the same queries.
- Tick this part in README Status and rewrite README Handoff.
