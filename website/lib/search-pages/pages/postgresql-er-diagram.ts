import type { SearchPage } from "../search-pages";

export const postgresqlErDiagram: SearchPage = {
  id: "postgresql-er-diagram",
  path: "/postgresql-er-diagram/",
  name: "PostgreSQL ER diagram",
  title: "PostgreSQL ER Diagram Tool, Free Online",
  description:
    "Generate an ER diagram from pg_dump, or draw a PostgreSQL schema and export its SQL. Schemas, enum types, uuid, jsonb and arrays come along. Free.",
  heading: "PostgreSQL ER diagram tool",
  intro:
    "See a Postgres database as a diagram, with the parts other databases do not have: several schemas, enum types with a name, jsonb columns and arrays. Start from a dump, or draw the tables and take the SQL with you.",
  ownStart: { label: "Paste your PostgreSQL schema", appPage: "tools/sql-to-diagram" },
  example: {
    title: "A help desk over two schemas",
    description:
      "Teams and their members are in the schema accounts, and tickets in support. The foreign key from tickets to members crosses from one to the other. The status has an enum type of its own.",
    format: "ddl",
    dialect: "postgresql",
    fileName: "helpdesk.sql",
    text: `CREATE TYPE support.ticket_status
  AS ENUM ('open', 'waiting', 'solved');

CREATE TABLE accounts.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  settings jsonb NOT NULL DEFAULT '{}'
);

CREATE TABLE accounts.members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL
    REFERENCES accounts.teams (id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE
);

CREATE TABLE support.tickets (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_id uuid NOT NULL
    REFERENCES accounts.members (id),
  status support.ticket_status NOT NULL DEFAULT 'open',
  labels text[] NOT NULL DEFAULT '{}',
  opened_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX tickets_unsolved
  ON support.tickets (opened_at)
  WHERE status <> 'solved';`,
    tables: [
      {
        name: "accounts.teams",
        color: "teal",
        left: 10,
        top: 30,
        width: 190,
        columns: [
          { name: "id", type: "uuid", key: "primary" },
          { name: "name", type: "text" },
          { name: "settings", type: "jsonb" },
        ],
      },
      {
        name: "accounts.members",
        color: "blue",
        left: 10,
        top: 220,
        width: 190,
        columns: [
          { name: "id", type: "uuid", key: "primary" },
          { name: "team_id", type: "uuid", key: "foreign" },
          { name: "email", type: "text" },
        ],
      },
      {
        name: "support.tickets",
        color: "violet",
        left: 290,
        top: 90,
        width: 220,
        columns: [
          { name: "id", type: "bigint", key: "primary" },
          { name: "member_id", type: "uuid", key: "foreign" },
          { name: "status", type: "ticket_status" },
          { name: "labels", type: "text[]" },
          { name: "opened_at", type: "timestamptz" },
        ],
      },
    ],
    relationships: [
      { from: "accounts.members.team_id", to: "accounts.teams.id" },
      { from: "support.tickets.member_id", to: "accounts.members.id" },
    ],
    importLog: [
      "Index tickets_unsolved only covers rows where status <> 'solved'; it was imported for every row",
    ],
  },
  steps: {
    title: "Generate the diagram with pg_dump",
    description:
      "pg_dump comes with PostgreSQL. The option --schema-only leaves every row where it is.",
    steps: [
      {
        title: "Dump the structure",
        description:
          "Add the host and the user you normally connect with. Dumps from Supabase, Neon and Amazon RDS are read like any other.",
        commands: ["pg_dump -h localhost -U postgres --schema-only shop > shop.sql"],
      },
      {
        title: "Bring it in",
        description:
          "Paste the file's text, or open a diagram and drop the file on it. Lines that only set the database up, such as SET, GRANT and CREATE EXTENSION, are passed over.",
      },
      {
        title: "Change it, take the SQL",
        description:
          "Add tables and columns on the canvas. File > Export > SQL writes the whole schema for PostgreSQL, in one transaction if you turn that on.",
      },
    ],
  },
  limits: {
    title: "What is kept of a PostgreSQL schema",
    description:
      "Most of a dump is tables, and those come in whole. Some things only PostgreSQL has are simplified or have no place in a diagram.",
    keptTitle: "Kept",
    kept: [
      "Schemas, and foreign keys from one schema to another",
      "Enum types with their names, shared by every column that uses them",
      "uuid, jsonb, timestamptz and arrays such as text[], with defaults like gen_random_uuid()",
      "Identity columns, and the method of an index, such as gin",
    ],
    leftOutTitle: "Simplified or left out",
    leftOut: [
      "A partial index becomes an index for every row, and a unique one is no longer unique",
      "The INCLUDE columns of an index are dropped",
      "A generated column becomes a plain one",
      "Domains, composite types, materialized views and row level security are skipped",
    ],
  },
  questionsTitle: "Questions about PostgreSQL diagrams",
  questions: [
    {
      id: "partitioned-tables",
      question: "Why does each partition show as a table?",
      answer:
        "pg_dump writes a partition as a table, so the diagram has one for each. Delete those you do not want to see: the main table stays.",
      docsPath: "/docs/editor/import/",
      docsLabel: "How partitioned tables are read",
    },
    {
      id: "supabase-auth-users",
      question: "Why is my key to auth.users missing on Supabase?",
      answer:
        "A dump of your own schema does not have the table auth.users. The column comes in without a relationship, and the import log names the table. To see the line, add that table by hand and link the two.",
      docsPath: "/docs/editor/import/",
      docsLabel: "Dumps of hosted databases",
    },
    {
      id: "postgresql-to-mysql",
      question: "Can I move a PostgreSQL schema to MySQL?",
      answer:
        "Yes. Click PostgreSQL in the status bar and pick MySQL. A uuid becomes char(36), an enum type becomes values on its column, and schemas are hidden. The Issues panel lists each type that has no exact match.",
      docsPath: "/docs/editor/databases/",
      docsLabel: "What changes when you switch",
    },
  ],
  docsPages: [
    { docsPath: "/docs/editor/columns/", label: "Arrays, enums and defaults" },
    { docsPath: "/docs/editor/indexes/", label: "Keys and indexes" },
  ],
  related: ["mysql-er-diagram", "dbml-editor"],
  relatedExample: "project-tracker",
};
