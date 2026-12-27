# Part 2: The other templates

## Goal

All five templates are good examples of a schema, and tests keep them right.

## Read first

1. This plan's README and part 1's Handoff.
2. TP-01 in `docs/plans/acceptance/07-platform.md` (`grep -n`; part 1 writes it).
3. The files the Code section names.

## Known facts

- The design preview's sample is also an online shop, with other content: `packages/core-protocol/fixtures/online-shop/` holds it for each dialect. It may be the start for the template, which is then a file of its own.
- The exports' tests run SQL on databases in CI: `apps/web/src/lib/core/ts-core/export/` and `scripts/ci/` show how a new case joins.
- Issues are read with the core's `validate`; `docs/plans/acceptance/03-import-export.md` (EX-12) lists the warnings.
- Look at each template's drawing (`out/<name>.svg` as a picture) before the commit: no line through a table, groups apart, the main tables in the middle, about as wide as a screen rather than one long row.
- Sample data belongs in Online shop at least; it has to fit its own keys and checks, since the SQL runs with it.
- Every template's own object ids stay the same in each diagram made from it; only the diagram's id is new, as with a copied file.
- No tests on the laptop, the SQL on a database included: CI runs both.
- Begin with the check runs of the branch's newest commit (the handover after `8aeb000d`; its push cancels the run of the one before).

## Code

Files: `apps/web/src/lib/features/templates/files/` (`online-shop.dbts.json`, `project-tracker.dbts.json`, `booking.dbts.json`, `school.dbts.json`), `diagram-templates.ts`, `diagram-templates.test.ts`, the CI case that runs the SQL.

1. **Online shop**: 15 to 18 tables in groups, with everything TP-01.4 lists. Each of the three warnings is one a person learns from (a foreign key without an index, a table without a primary key), and a note says they are there on purpose.
2. **Team project tracker**: projects, members with a table between, tasks with subtasks, labels, comments. About 10 tables.
3. **Booking**: places, rooms, guests, bookings with a check on the dates, payments with an enum. About 9 tables.
4. **School** on MySQL: students, teachers, courses, enrolments with a primary key of two columns, grades. About 10 tables.
5. **The tests** go over the list, so a later template is tested without a new test: the reader, the places, the counts in the list, no error in Issues, and the SQL on the database.

## Steps

1. `git pull` on `feat/start-page-templates`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- TP-01.4 and TP-01.5 have tests that name them.
- Sizes of the five files, gzip, are in Handoff.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every text in the templates is plain English without spelling mistakes.
- Tick this part in README Status and rewrite README Handoff.
