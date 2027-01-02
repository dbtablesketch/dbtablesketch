// What the same steps type and expect in a diagram of each database (DR-08.7), for
// every-engine.spec.ts.
import type { Dialect } from "@dbtablesketch/core-protocol";

export type EngineCase = {
  /** The name the app shows. */
  name: string;
  dialect: Dialect;
  /** The type of a new table's key, and what its counting is called. */
  keyType: string;
  countingLabel: "Auto increment" | "Identity (auto increment)";
  /** A type that this database has and not every other one. */
  ownType: string;
  /** A moment in time, and the function that fills it in. */
  timeType: string;
  timeDefault: string;
  /** How the canvas shows `orders.status` with the values open and paid; null without enums. */
  enumOnCanvas: string | null;
  /** What the exported SQL of the table drawn by hand has. */
  drawnSql: RegExp[];
  /** A type this database lacks, and whether the Issues panel says so. */
  foreignType: string;
  isForeignTypeAnIssue: boolean;
  /** The first letters of `ownType`, which code mode completes. */
  ownTypeStart: string;
  /** What the database's own tool writes, one table of 3 columns with a foreign key to `users`. */
  dump: string;
  /** A switch to another database, and what becomes of `ownType` there. */
  switchTo: string;
  ownTypeThere: string;
  /** A query in the database's own quotes, and the output of the formatter. */
  query: string;
  formattedQuery: string;
};

const mysqlDump = (columnType: string, header: string) => `${header}
DROP TABLE IF EXISTS \`gift_cards\`;
CREATE TABLE \`gift_cards\` (
  \`id\` bigint NOT NULL AUTO_INCREMENT,
  \`user_id\` bigint NOT NULL,
  \`details\` ${columnType} DEFAULT NULL,
  PRIMARY KEY (\`id\`),
  KEY \`gift_cards_user\` (\`user_id\`),
  CONSTRAINT \`gift_cards_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`;

export const engineCases: EngineCase[] = [
  {
    name: "PostgreSQL",
    dialect: "postgresql",
    keyType: "bigint",
    countingLabel: "Identity (auto increment)",
    ownType: "jsonb",
    timeType: "timestamptz",
    timeDefault: "now()",
    enumOnCanvas: "orders_status",
    drawnSql: [
      /CREATE TYPE "?orders_status"? AS ENUM \('open', 'paid'\)/,
      /GENERATED (BY DEFAULT|ALWAYS) AS IDENTITY/,
      /"?details"? jsonb NOT NULL/,
      /"?placed_at"? timestamptz NOT NULL DEFAULT now\(\)/,
      /CHECK \(total > 0\)/,
    ],
    foreignType: "nvarchar(20)",
    isForeignTypeAnIssue: true,
    ownTypeStart: "jso",
    dump: `--
-- PostgreSQL database dump
--

SET statement_timeout = 0;
SELECT pg_catalog.set_config('search_path', '', false);

CREATE TABLE public.gift_cards (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    details jsonb
);

ALTER TABLE ONLY public.gift_cards
    ADD CONSTRAINT gift_cards_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.gift_cards
    ADD CONSTRAINT gift_cards_user FOREIGN KEY (user_id) REFERENCES public.users(id);
`,
    switchTo: "MySQL",
    ownTypeThere: "json",
    query: `select "id" from "users" where "id"=1;`,
    formattedQuery: `select\n  "id"\nfrom\n  "users"\nwhere\n  "id" = 1;\n`,
  },
  {
    name: "MySQL",
    dialect: "mysql",
    keyType: "bigint",
    countingLabel: "Auto increment",
    ownType: "mediumtext",
    timeType: "datetime",
    timeDefault: "CURRENT_TIMESTAMP",
    enumOnCanvas: "enum('open','paid')",
    drawnSql: [
      /`id` bigint NOT NULL AUTO_INCREMENT/,
      /`status` enum\('open', ?'paid'\) NOT NULL/,
      /`details` mediumtext NOT NULL/,
      /`placed_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP/,
      /CHECK \(total > 0\)/,
    ],
    foreignType: "jsonb",
    isForeignTypeAnIssue: true,
    ownTypeStart: "mediumt",
    dump: mysqlDump(
      "json",
      "-- MySQL dump 10.13  Distrib 8.4.3, for Linux (x86_64)\n--\n-- Host: localhost    Database: shop",
    ),
    switchTo: "PostgreSQL",
    ownTypeThere: "text",
    query: "select `id` from `users` where `id`=1;",
    formattedQuery: "select\n  `id`\nfrom\n  `users`\nwhere\n  `id` = 1;\n",
  },
  {
    name: "MariaDB",
    dialect: "mariadb",
    keyType: "bigint",
    countingLabel: "Auto increment",
    ownType: "inet6",
    timeType: "datetime",
    timeDefault: "current_timestamp()",
    enumOnCanvas: "enum('open','paid')",
    drawnSql: [
      /`id` bigint NOT NULL AUTO_INCREMENT/,
      /`status` enum\('open', ?'paid'\) NOT NULL/,
      /`details` inet6 NOT NULL/,
      /`placed_at` datetime NOT NULL DEFAULT current_timestamp\(\)/,
      /CHECK \(total > 0\)/,
    ],
    foreignType: "jsonb",
    isForeignTypeAnIssue: true,
    ownTypeStart: "ine",
    dump: mysqlDump(
      "inet6",
      "-- MariaDB dump 10.20-12.3.4-MariaDB, for debian-linux-gnu (x86_64)\n--\n-- Host: localhost    Database: shop",
    ),
    switchTo: "MySQL",
    ownTypeThere: "varchar(39)",
    query: "select `id` from `users` where `id`=1;",
    formattedQuery: "select\n  `id`\nfrom\n  `users`\nwhere\n  `id` = 1;\n",
  },
  {
    name: "SQLite",
    dialect: "sqlite",
    keyType: "integer",
    countingLabel: "Auto increment",
    ownType: "blob",
    timeType: "integer",
    timeDefault: "unixepoch()",
    enumOnCanvas: null,
    drawnSql: [
      /INTEGER PRIMARY KEY AUTOINCREMENT/,
      /"?details"? blob NOT NULL/i,
      /"?placed_at"? integer NOT NULL DEFAULT \(unixepoch\(\)\)/i,
      /CHECK \(total > 0\)/,
    ],
    foreignType: "jsonb",
    isForeignTypeAnIssue: false,
    ownTypeStart: "blo",
    dump: `CREATE TABLE gift_cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users (id),
  details BLOB
);
CREATE TABLE sqlite_sequence(name,seq);
`,
    switchTo: "PostgreSQL",
    ownTypeThere: "bytea",
    query: `select "id" from "users" where "id"=1;`,
    formattedQuery: `select\n  "id"\nfrom\n  "users"\nwhere\n  "id" = 1;\n`,
  },
  {
    name: "SQL Server",
    dialect: "sqlserver",
    keyType: "bigint",
    countingLabel: "Identity (auto increment)",
    ownType: "uniqueidentifier",
    timeType: "datetime2",
    timeDefault: "sysdatetime()",
    enumOnCanvas: null,
    drawnSql: [
      /\[id\] bigint IDENTITY\(1,1\) NOT NULL/,
      /\[details\] uniqueidentifier NOT NULL/,
      /\[placed_at\] datetime2 NOT NULL .*DEFAULT \(?sysdatetime\(\)\)?/,
      /CHECK \(total > 0\)/,
    ],
    foreignType: "jsonb",
    isForeignTypeAnIssue: true,
    ownTypeStart: "uniq",
    dump: `SET ANSI_NULLS ON
GO
CREATE TABLE [dbo].[gift_cards](
  [id] [bigint] IDENTITY(1,1) NOT NULL,
  [user_id] [bigint] NOT NULL,
  [details] [nvarchar](max) NULL,
  CONSTRAINT [PK_gift_cards] PRIMARY KEY CLUSTERED ([id] ASC)
)
GO
ALTER TABLE [dbo].[gift_cards] WITH CHECK ADD CONSTRAINT [FK_gift_cards_users] FOREIGN KEY([user_id])
REFERENCES [dbo].[users] ([id])
GO
`,
    switchTo: "PostgreSQL",
    ownTypeThere: "uuid",
    query: "select [id] from [users] where [id]=1;",
    formattedQuery: "select\n  [id]\nfrom\n  [users]\nwhere\n  [id] = 1;\n",
  },
];
