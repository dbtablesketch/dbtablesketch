# What is tested on which database

Each feature that depends on the database of a diagram, with the test that proves it on each of the
five (DR-08.7, #1596). `scripts/engine-coverage.ts` holds the tables to this, and its test runs on
every pull request:

- A cell names one or more test files that exist, or starts with `no:` and the reason why the
  database or the app has no such thing. A number in parentheses leads to the notes below.
- No cell is empty or says `none yet`: the check refuses both.
- A new feature that depends on the database gets a row, and a new database a column.

The beginnings of the paths: `core/` is `apps/web/src/lib/core/ts-core/`, `app/` is
`apps/web/src/lib/`, `e2e/` is `apps/web/tests/e2e/`, `rust/` is `crates/dbtablesketch-core/` and
`server/` is `crates/dbtablesketch-server/tests/`. The tests whose names end in `-on-databases` or
`-on-database` run in CI's job `sql`, on MySQL 8.4, MariaDB 12.3, PostgreSQL 15 and 19, SQLite 3 and
SQL Server 2022. They use the TypeScript core; `core/export/every-type-cases.test.ts` and the shared
fixtures in `packages/core-protocol/fixtures/` hold the Rust core, which the app has, to the same SQL.

## Columns

| Feature | PostgreSQL | MySQL | MariaDB | SQLite | SQL Server |
| --- | --- | --- | --- | --- | --- |
| Every type on its database (1) | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` |
| The list of types, with other names and sizes | `core/type-catalog/type-catalog.test.ts` | `core/type-catalog/type-catalog.test.ts` | `core/type-catalog/type-catalog.test.ts` | `core/type-catalog/type-catalog.test.ts` | `core/type-catalog/type-catalog.test.ts` |
| Choosing a type in the browser | `e2e/columns.spec.ts` | `e2e/columns.spec.ts` | `e2e/dialect-mariadb.spec.ts` | `e2e/dialect-sqlite.spec.ts` | `e2e/dialect-sqlserver.spec.ts` |
| Every default on its database | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` |
| A default as it is typed | `app/features/tables-panel/column-editing.test.ts` | `app/features/tables-panel/column-editing.test.ts` | `app/features/tables-panel/column-editing.test.ts` | `app/features/tables-panel/column-editing.test.ts` | `app/features/tables-panel/column-editing.test.ts` |
| Enums | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` |
| Auto increment and identity | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` |
| Seed and increment of an identity | no: a diagram has them for SQL Server alone | no: counts from 1 by 1 in a diagram | no: counts from 1 by 1 in a diagram | no: counts from 1 by 1 in a diagram | `core/export/sqlserver-on-database.test.ts` |
| Unsigned numbers | no: has no unsigned types (2) | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | no: has no unsigned types (3) | no: has no unsigned types (4) |
| Arrays | `core/export/every-type-on-databases.test.ts` | no: has no array types (5) | no: has no array types (6) | no: has no array types (3) | no: has no array types (4) |
| Column templates | `app/features/tables-panel/column-templates.test.ts` | `app/features/tables-panel/column-templates.test.ts` | `app/features/tables-panel/column-templates.test.ts` | `app/features/tables-panel/column-templates.test.ts` | `app/features/tables-panel/column-templates.test.ts` |

## Tables, keys and indexes

| Feature | PostgreSQL | MySQL | MariaDB | SQLite | SQL Server |
| --- | --- | --- | --- | --- | --- |
| Schemas | `core/export/sql-on-databases.test.ts` | no: a schema is a database (7) | no: a schema is a database (8) | no: has one schema for each file (9) | `core/export/sql-on-databases.test.ts` |
| Primary, unique and foreign keys | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` |
| Every action of a foreign key | `core/export/way-round-on-databases.test.ts` | `core/export/way-round-on-databases.test.ts` | `core/export/way-round-on-databases.test.ts` | `core/export/way-round-on-databases.test.ts` | `core/export/way-round-on-databases.test.ts` |
| Indexes, unique and in an order | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` |
| Every kind of index (10) | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | no: has one kind of index (11) | `core/export/every-type-on-databases.test.ts` |
| Indexes on an expression | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | no: has none, which the export says (12) | `core/export/every-type-on-databases.test.ts` | no: has none, which the export says (13) |
| Indexes on the start of a text | no: an expression does it | `core/export/every-type-on-databases.test.ts` | `core/export/every-type-on-databases.test.ts` | no: an expression does it | no: a computed column does it |
| Indexes on some of the rows | no: a diagram keeps no condition (14) | no: a diagram keeps no condition (14) | no: a diagram keeps no condition (14) | no: a diagram keeps no condition (14) | no: a diagram keeps no condition (14) |
| Checks | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` |
| Comments | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` |
| Sample data | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` |

## In and out

| Feature | PostgreSQL | MySQL | MariaDB | SQLite | SQL Server |
| --- | --- | --- | --- | --- | --- |
| SQL export with each option | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` |
| SQL import | `core/import/real-dumps.test.ts` | `core/import/real-dumps.test.ts` | `core/import/mariadb-dump.test.ts` | `core/import/sqlite-schema.test.ts` | `core/import/sqlserver-scripts.test.ts` |
| Detection of the database | `core/import/sql/dialect-detection.test.ts` | `core/import/sql/dialect-detection.test.ts` | `core/import/sql/dialect-detection.test.ts` | `core/import/sql/dialect-detection.test.ts` | `core/import/sql/dialect-detection.test.ts` |
| Import into a diagram that has tables | `core/import/links-to-diagram.test.ts` | `core/import/links-to-diagram.test.ts` | `core/import/links-to-diagram.test.ts` | `core/import/links-to-diagram.test.ts` | `core/import/links-to-diagram.test.ts` |
| Out and in again with the database's own tool (17) | `core/export/way-round-on-databases.test.ts` | `core/export/way-round-on-databases.test.ts` | `core/export/way-round-on-databases.test.ts` | `core/export/way-round-on-databases.test.ts` | `core/export/way-round-on-databases.test.ts` |
| Switching to it from each of the others | `core/dialect-conversion/change-dialect.test.ts` | `core/dialect-conversion/change-dialect.test.ts` | `core/dialect-conversion/change-dialect.test.ts` | `core/dialect-conversion/change-dialect-sqlite.test.ts` | `core/dialect-conversion/change-dialect-sqlserver.test.ts` |
| The SQL of a switched diagram on its database (16) | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` |
| Laravel migrations | `core/export/laravel-on-databases.test.ts` | `core/export/laravel-on-databases.test.ts` | `core/export/laravel-on-databases.test.ts` | `core/export/laravel-on-databases.test.ts` | `core/export/laravel-on-databases.test.ts` |
| Laravel Blueprint drafts | `core/export/blueprint-on-databases.test.ts` | `core/export/blueprint-on-databases.test.ts` | `core/export/blueprint-on-databases.test.ts` | `core/export/blueprint-on-databases.test.ts` | `core/export/blueprint-on-databases.test.ts` |
| AdonisJS migrations | `core/export/adonisjs-on-databases.test.ts` | `core/export/adonisjs-on-databases.test.ts` | `core/export/adonisjs-on-databases.test.ts` | `core/export/adonisjs-on-databases.test.ts` | `core/export/adonisjs-on-databases.test.ts` |
| Rails `schema.rb` import | `core/import/rails/rails-import-fixtures.test.ts` | `core/import/rails/rails-import-fixtures.test.ts` | `core/import/rails/rails-import-fixtures.test.ts` | `core/import/rails/rails-import-fixtures.test.ts` | no: the import leaves SQL Server out for a `schema.rb` (15) |
| DBML with `database_type` | `rust/src/dbml/diagnostics_tests.rs` | `rust/src/dbml/diagnostics_tests.rs` | `rust/src/dbml/diagnostics_tests.rs` | `rust/src/dbml/diagnostics_tests.rs` | `rust/src/dbml/diagnostics_tests.rs` |
| The SQL formatter | `app/core/sql-format-fixtures.test.ts` | `app/core/sql-format-fixtures.test.ts` | `app/core/sql-format-fixtures.test.ts` | `app/core/sql-format-fixtures.test.ts` | `app/core/sql-format-fixtures.test.ts` |

## In the editor

| Feature | PostgreSQL | MySQL | MariaDB | SQLite | SQL Server |
| --- | --- | --- | --- | --- | --- |
| Code mode's suggestions | `app/features/code-mode/dbml-completions.test.ts` | `app/features/code-mode/dbml-completions.test.ts` | `app/features/code-mode/dbml-completions.test.ts` | `app/features/code-mode/dbml-completions.test.ts` | `app/features/code-mode/dbml-completions.test.ts` |
| Code mode's errors | `rust/src/dbml/diagnostics_tests.rs` | `rust/src/dbml/diagnostics_tests.rs` | `rust/src/dbml/diagnostics_tests.rs` | `rust/src/dbml/diagnostics_tests.rs` | `rust/src/dbml/diagnostics_tests.rs` |
| The rules of the Issues panel | `core/validation/issue-fixtures.test.ts` | `core/validation/issue-fixtures.test.ts` | `core/validation/issue-fixtures.test.ts` | `core/validation/issue-fixtures.test.ts` | `core/validation/issue-fixtures.test.ts` |
| The same steps in a diagram of each database (18) | `e2e/every-engine.spec.ts` | `e2e/every-engine.spec.ts` | `e2e/every-engine.spec.ts` | `e2e/every-engine.spec.ts` | `e2e/every-engine.spec.ts` |
| Templates | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` | `core/export/sql-on-databases.test.ts` |
| The docs view | `app/features/docs/docs-description.test.ts` | `app/features/docs/docs-description.test.ts` | `app/features/docs/docs-description.test.ts` | `app/features/docs/docs-description.test.ts` | `app/features/docs/docs-description.test.ts` |
| Comparing two diagrams | `core/document-diff-fixtures.test.ts` | `core/document-diff-fixtures.test.ts` | `core/document-diff-fixtures.test.ts` | `core/document-diff-fixtures.test.ts` | `core/document-diff-fixtures.test.ts` |
| Links with a schema or with changes | `app/features/diagram-links/prompt-links.test.ts` | `app/features/diagram-links/prompt-links.test.ts` | `app/features/diagram-links/prompt-links.test.ts` | `app/features/diagram-links/prompt-links.test.ts` | `app/features/diagram-links/prompt-links.test.ts` |
| Prompts for AI | `e2e/tools-ai-prompts.spec.ts` | `e2e/tools-ai-prompts.spec.ts` | `e2e/tools-ai-prompts.spec.ts` | `e2e/tools-ai-prompts.spec.ts` | `e2e/tools-ai-prompts.spec.ts` |
| Take to your AI, and its answer | `e2e/take-to-ai-answer.spec.ts` | `e2e/take-to-ai-answer.spec.ts` | `e2e/take-to-ai-answer.spec.ts` | `e2e/take-to-ai-answer.spec.ts` | `e2e/take-to-ai-answer.spec.ts` |
| Markdown for AI | `core/export/markdown-ai.test.ts` | `core/export/markdown-ai.test.ts` | `core/export/markdown-ai.test.ts` | `core/export/markdown-ai.test.ts` | `core/export/markdown-ai.test.ts` |

## On a server

| Feature | PostgreSQL | MySQL | MariaDB | SQLite | SQL Server |
| --- | --- | --- | --- | --- | --- |
| The API reads a diagram | `server/v1_schema.rs`, `server/v1_schema_markdown.rs` | `server/v1_schema.rs`, `server/v1_schema_markdown.rs` | `server/v1_schema.rs`, `server/v1_schema_markdown.rs` | `server/v1_schema.rs`, `server/v1_schema_markdown.rs` | `server/v1_schema.rs`, `server/v1_schema_markdown.rs` |
| The API makes a diagram from SQL | `server/diagram_making.rs` | `server/diagram_making.rs` | `server/diagram_making.rs` | `server/diagram_making.rs` | `server/diagram_making.rs` |
| The API makes a diagram from DBML (19) | `server/diagram_dialects.rs` | `server/diagram_dialects.rs` | `server/diagram_dialects.rs` | `server/diagram_dialects.rs` | `server/diagram_dialects.rs` |
| MCP gives the types and the rules | `server/mcp_dialect_rules.rs` | `server/mcp_dialect_rules.rs` | `server/mcp_dialect_rules.rs` | `server/mcp_dialect_rules.rs` | `server/mcp_dialect_rules.rs` |
| MCP reads a diagram | `server/mcp_reading.rs` | `server/mcp_reading.rs` | `server/mcp_reading.rs` | `server/mcp_reading.rs` | `server/mcp_reading.rs` |
| A proposal with a type of the database, and with another (20) | `server/diagram_dialects.rs` | `server/diagram_dialects.rs` | `server/diagram_dialects.rs` | `server/diagram_dialects.rs` | `server/diagram_dialects.rs` |
| A version from before a switch is restored | `server/diagram_dialects.rs` | `server/diagram_dialects.rs` | `server/diagram_dialects.rs` | `server/diagram_dialects.rs` | `server/diagram_dialects.rs` |
| The assistant | `apps/web/tests/server/assistant-dialects.spec.ts` | `apps/web/tests/server/assistant-dialects.spec.ts` | `apps/web/tests/server/assistant-dialects.spec.ts` | `apps/web/tests/server/assistant-dialects.spec.ts` | `apps/web/tests/server/assistant-dialects.spec.ts` |

## Notes

1. Every name of the catalog, the other names too, with an array or unsigned where the type can be
   one. The images of the job lack these: `geometry` and `geography` of PostgreSQL are types of the
   PostGIS extension ([PostGIS](https://postgis.net/docs/using_postgis_dbmanagement.html)), `vector`
   of MySQL is new in MySQL 9 ([The VECTOR Type](https://dev.mysql.com/doc/refman/9.0/en/vector.html)),
   and `json` and `vector` of SQL Server are new in SQL Server 2025
   ([json](https://learn.microsoft.com/en-us/sql/t-sql/data-types/json-data-type),
   [vector](https://learn.microsoft.com/en-us/sql/t-sql/data-types/vector-data-type)).
2. [PostgreSQL, Numeric Types](https://www.postgresql.org/docs/current/datatype-numeric.html)
3. [SQLite, Datatypes](https://www.sqlite.org/datatype3.html): a type name is only an affinity.
4. [SQL Server, Data types](https://learn.microsoft.com/en-us/sql/t-sql/data-types/data-types-transact-sql)
5. [MySQL, Data Types](https://dev.mysql.com/doc/refman/8.4/en/data-types.html). An array is written
   as `json`.
6. [MariaDB, Data Types](https://mariadb.com/kb/en/data-types/). An array is written as `json`.
7. [MySQL, CREATE DATABASE](https://dev.mysql.com/doc/refman/8.4/en/create-database.html)
8. [MariaDB, CREATE DATABASE](https://mariadb.com/kb/en/create-database/)
9. [SQLite, ATTACH DATABASE](https://www.sqlite.org/lang_attach.html)
10. PostgreSQL: B-tree, hash, GIN, GiST, SP-GiST and BRIN. MySQL and MariaDB: B-tree, hash, full-text
    and spatial. SQL Server: spatial on `geography`. The export says in a comment why it leaves out a
    spatial index on `geometry`, which needs the bounds of its values, and a full-text index, which
    SQL Server keeps in a catalog of its own
    ([CREATE SPATIAL INDEX](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-spatial-index-transact-sql),
    [CREATE FULLTEXT INDEX](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-fulltext-index-transact-sql)).
11. [SQLite, CREATE INDEX](https://www.sqlite.org/lang_createindex.html)
12. [MariaDB, CREATE INDEX](https://mariadb.com/kb/en/create-index/)
13. [SQL Server, CREATE INDEX](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-index-transact-sql)
14. The import says so for each index: `docs/wiki/editor/import.md`.
15. DB-15.6, `e2e/dialect-sqlserver.spec.ts`.
16. All 20 switches, each with the hard cases of the database it starts from and the five templates,
    with and without sample data. `core/export/every-switch-cases.test.ts` switches each there and
    back, and compares both cores. PostgreSQL has stand-ins for the types of PostGIS there. What the
    new database does not take is left out with a comment in the script:
    - MySQL and MariaDB: `SET DEFAULT`, a counter that no key starts with, an index on JSON, and a
      check on a column that a foreign key changes
      ([MySQL, FOREIGN KEY](https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html),
      [MySQL, CHECK](https://dev.mysql.com/doc/refman/8.4/en/create-table-check-constraints.html),
      [MariaDB, Foreign Keys](https://mariadb.com/kb/en/foreign-keys/)).
    - SQL Server: a second way for a change to reach a table
      ([error 1785](https://learn.microsoft.com/en-us/sql/relational-databases/errors-events/mssqlserver-1785-database-engine-error)),
      and an index on a type of any length.
    - PostgreSQL and SQLite: full-text indexes, and in SQLite spatial ones.
17. The hard cases, the online shop, every action of a foreign key and the five templates: exported,
    run, written as SQL by `pg_dump`, `mysqldump`, `mariadb-dump` or `.schema` of `sqlite3`, imported
    and compared. SQL Server has no such tool, so its catalog is asked what it has, and the import
    reads the app's own script in `core/export/way-round.test.ts`, which compares both cores for all
    five. What a database keeps otherwise is in `core/export/way-round-losses.ts`, each with its
    sentence of `docs/wiki/editor/import.md`.
18. A table drawn by hand with the database's types, a default, a check, a counting key and an enum
    where it has one; an action, an index and a relationship after a reload; a type of another
    database, and its issue; code mode's types and a mistake; a dump into a diagram that has tables;
    the exported SQL; a switch and its undo; and the tools pages. SQLite and SQL Server have no enum
    types, and SQLite takes any type name, so its Issues panel has nothing to say about one
    ([SQLite, Datatypes](https://www.sqlite.org/datatype3.html)).
19. The text names the database, and the diagram's own SQL and DBML make the same diagram again.
20. An agent proposes the column at `/mcp`. One with a type of the database is applied. One with a type
    of another database is not refused, as in the app: its review says that the database lacks the
    type, and the person declines it. SQLite takes any type name, so its review has nothing to say.
