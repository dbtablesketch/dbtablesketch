# Part 7: One way to save

## Goal

Today's editor and a live one can never overwrite each other.

## Read first

1. This plan's README and part 6's Handoff.
2. RT-01.7, RT-07.3 to RT-07.5 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. SV-06.4 and SV-06.9 in `docs/plans/acceptance/07-platform.md` (`grep -n`).
4. The files the Code section names.

## Known facts

- `PUT` with `base_revision` is `save` in `features/diagrams/service.rs`; it answers 409 with the stored revision.
- `document.replace` is an operation of the core (`operations/document_operations.rs`), which Restore uses. An import is `import.apply` in the session: a batch of `objects.paste` with its text (`apply_import_as_one_step`).
- Handoff of `own-undo`: the operation's text of an import is not read by a redo, and no test compares it with the typed paste. Whoever sends it to others needs one: that is this part.
- Let the server tests on PostgreSQL and the `rust` job on Ubuntu of `b05b388d` run to their end before your first push: they are the first real run of the connection, the limits and the stopping. Fix what they find in commits of its own, before the Code section.
- Measure a batch once more in CI with `examples/live_batch_speed.rs`, now that its size is added up, and `PUT` on an open and a not open diagram of 2,000 tables; take the step out again. RT-01.9's 20 ms still holds, and a `PUT` of a diagram that is not open costs what it did on `develop`.
- `audit-log` (#1162) is in its last part and will probably be on `develop` before this task ends. It changes `DiagramRepository::delete`, `VersionRepository::delete`, `SharingRepository`, `AuditSource` arguments in both adapters, `INSTANCE_ROUTE_RULES`, `RuledRoute` (a field `audit_kinds`), `main.rs` and `state.rs`. When it is there, merge `develop` in: the connection's line in `ROUTE_RULES` says `WRITES_NO_EVENT`, and deleting a diagram or an account must still tell or close what is open.
- This is the last part: the pull request's description, every check green, `gh pr ready`.
- Begin with the check runs of `b05b388d`. The handover commit after it is only local, so that this run goes on: your first push takes it along and cancels the run. Before that push, read once more what has failed there, and push as rarely as you can.

## Code

Files: `crates/dbtablesketch-server/src/features/diagrams/service.rs`, `crates/dbtablesketch-server/src/features/live/service.rs`, `crates/dbtablesketch-server/tests/live_saving.rs`, `crates/dbtablesketch-core/src/live/` (tests of the whole-document changes), `docs/plans/06-data-model.md`, `09-core-interface.md`.

1. **`PUT` takes its place in the order**: for an open diagram it goes through `LiveDiagram` as one change that replaces the document, with the revision check, and reaches everybody connected; for one that is not open it does what it does today. A document with `dbml_text` can be saved this way (D3 is about batches), and connected people get it whole.
2. **An older `base_revision`** answers SV-06.4's 409, changes nothing and tells nobody.
3. **RT-07.3**: after each of 50 confirmed batches `GET`, the list, and the shared view with its `ETag` have it, and `revision` is one higher.
4. **RT-01.7**: an import, a dialect change and Reset all positions meet another person's change at the same moment, in both orders: applied after it or refused with a reason. An import sent as text gives the same objects as the typed paste.
5. **Tagging** without a `revision` tags what is confirmed (RT-07.5's server half, not ticked here).
6. **The description** of the pull request: what is there, that no editor uses it yet, and the measured numbers.

## Steps

1. `git pull` on `feat/live-server`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- RT-07.3 and RT-07.4 have Rust tests on both databases, and RT-01.7 one for each of the three.
- Every check on the head commit passes, and `gh pr ready` ran.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The editor's tests on the server build pass unchanged.
- No page or question names live editing.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
