# Part 1: Criteria and the first template

## Goal

The plan says what the owner asked for, and one template can be made into a diagram.

## Read first

1. This plan's README.
2. Section 27 of `docs/plans/02-feature-inventory.md` and the line IM-12.4 in `docs/plans/acceptance/03-import-export.md` (`grep -n`).
3. `docs/plans/acceptance/README.md`: how criteria are written and what Dropped means.
4. The files the Code section names.

## Known facts

- TP-01 to TP-06 and WS-09 have no criteria yet, only lines in the inventory and in Phase 5 of `03-feature-scope.md`; `07-site.md` has a row `/templates/`.
- `apps/web/src/lib/features/diagrams/create-new-diagram.ts` has `createServerDiagramFromFile`, which makes the same document again under a new id with `readDiagramFile`, `writeDiagramFile` and `newObjectId`.
- `every-field.dbts.json` in `packages/file-format/fixtures/valid/` shows every field of the format.
- `scripts/roadmap/sync.ts` runs at the fold, by the adviser, not here.

## Code

Files: `docs/plans/02-feature-inventory.md`, `docs/plans/03-feature-scope.md`, `docs/plans/04-decisions.md`, `docs/plans/07-site.md`, `docs/plans/11-ui-architecture.md`, `docs/plans/acceptance/` (`02-diagrams-and-storage.md`, `03-import-export.md`, `07-platform.md`, `README.md`), a new `apps/web/src/lib/features/templates/` (`diagram-templates.ts`, `create-diagram-from-template.ts`, `files/blog.dbts.json` and their tests).

1. **The plan docs**: TP-01 becomes the five templates in Phase 3 (milestone 0.4.0); TP-03 and TP-05 are merged into it; TP-02, TP-04, TP-06 and WS-09 are Dropped with the owner's reason and date; the lines of Phase 5 and `/templates/` go.
2. **The criteria**, in this sense and worded as the others are:
   - TP-01.1 The start page of static mode, the dashboard and `/draw` have a section Templates with the five as cards: a drawing of the tables, the name, a line on it, the database and the number of tables.
   - TP-01.2 Choosing one makes a new diagram of one's own with the template's name and opens it in the editor, where everything works as in any diagram; choosing it again makes another, and the first stays as it is.
   - TP-01.3 No template opens by itself, on a first visit neither; a diagram from a template that was not changed is not reopened as the last one (PG-08.9).
   - TP-01.4 Online shop has every kind of object: two schemas, groups, notes, enums, table and column comments, colors, defaults, an identity column, a generated id, unique and expression indexes, checks, each kind of relationship, one to the table itself, one with two columns, sample data, a collapsed and a locked table, and three warnings but no error in Issues. A test names each.
   - TP-01.5 Every template passes the file format's reader, no two tables, notes or groups' boxes lie on each other but for members in their group, and its SQL runs on its database in CI.
   - TP-01.6 A template's document is loaded when it is chosen, or before that only once the page is idle (PG-10.2); the first load stays in its budget.
   - TP-01.7 On a server the diagram goes to Personal, or a person in a team is asked where, as DM-06.3 does.
   - IM-12.5 The start page of static mode, the dashboard and `/draw` have a section Tools with a card for each page of `/tools`, and no link to a design preview, in any build.
3. **`diagram-templates.ts`**: the list with id, name, line, dialect, table count and a loader of the document, one dynamic import each. A new template is a new entry.
4. **`create-diagram-from-template.ts`**: reads the document, gives it a new id and today's times, and hands the bytes to a function that saves them, so both modes use it.
5. **Blog**: 8 to 10 tables (users, posts, comments that answer comments, tags, media), two groups, one note, laid out so that no line crosses a table.

## Steps

1. `git pull` on `feat/start-page-templates`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The plan docs agree with each other (`git grep -nE 'TP-0[1-6]|WS-09' docs/plans` shows no old promise), and Vitest tests cover making a diagram from Blog.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No criterion is ticked.
- Tick this part in README Status and rewrite README Handoff.
