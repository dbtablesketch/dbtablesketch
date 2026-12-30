# What the assistant suggests

One scripted answer in each dialect (AI-03.1): a clinic with tables, columns,
keys, relationships, a status with a few values, a group and two sticky notes
with open questions, for an empty diagram.

- `ops` is what the model sends, with ids of its own that begin with `new_`
- `schema` is the `schema` of the document once a person applied it, with the
  same ids in place of those the server gives

A status is a named enum in PostgreSQL, the type `enum` in MySQL and MariaDB,
and a text with a check in SQL Server and SQLite, as the assistant is told.

`crates/dbtablesketch-server/tests/assistant_suggestions.rs` and
`apps/web/tests/server/assistant-dialects.spec.ts` read them.
