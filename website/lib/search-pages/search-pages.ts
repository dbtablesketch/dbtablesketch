// One page for one thing people search for (#1586), each with something of its own to show: an
// example that opens in the app, its diagram, the steps and the limits. Pages that differ only in a
// name harm the whole site, so a page is worth it only with an example and limits of its own.
// Each claim is the docs' own (docs/wiki), and search-pages.test.ts reads each example with the
// app's core. Nothing here is about a server, which a build without a release does not have.
import type { Dialect } from "@dbtablesketch/core-protocol";

import type { SchemaColumn } from "../../components/landing/schema-table-card";
import type { TableColor } from "../../components/landing/table-tint";
import type { LandingQuestion } from "../landing/questions";

/** A table of an example and its place on the board (`exampleBoard`). */
export type ExampleTable = {
  name: string;
  color: TableColor;
  left: number;
  top: number;
  width: number;
  columns: SchemaColumn[];
};

/** A foreign key and the key it points to, each as `table.column`. */
export type ExampleRelationship = { from: string; to: string };

export type SearchPageExample = {
  title: string;
  description: string;
  /** How the text is written, which is also the kind of link that opens it. */
  format: "ddl" | "dbml";
  dialect: Dialect;
  /** The name over the text, as a file: `shop.sql`. */
  fileName: string;
  text: string;
  /** What the app draws for the text. */
  tables: ExampleTable[];
  relationships: ExampleRelationship[];
};

export type SearchPageStep = {
  title: string;
  description: string;
  /** Commands to copy, each on a line of its own. */
  commands?: string[];
};

/** What comes through and what does not: true limits, in the docs' words. */
export type SearchPageLimits = {
  title: string;
  description: string;
  keptTitle: string;
  kept: string[];
  leftOutTitle: string;
  leftOut: string[];
};

export type SearchPage = {
  id: SearchPageId;
  /** Words with hyphens, and a slash at each end. */
  path: `/${string}/`;
  /** The page's name in the footer, the breadcrumb, `/llms.txt` and links from other pages. */
  name: string;
  /** For search results; with the site's name behind it at most 60 characters. */
  title: string;
  /** At most 155 characters. */
  description: string;
  heading: string;
  intro: string;
  /** The way to start with a schema of one's own: a page of the app, such as `tools/sql-to-diagram`. */
  ownStart: { label: string; appPage: string };
  example: SearchPageExample;
  steps: { title: string; description: string; steps: SearchPageStep[] };
  limits: SearchPageLimits;
  questions: LandingQuestion[];
  docsPages: { docsPath: string; label: string }[];
  /** Other search pages that go on from this one. */
  related: SearchPageId[];
};

export type SearchPageId = "sql-to-er-diagram";

const sqlToErDiagram: SearchPage = {
  id: "sql-to-er-diagram",
  path: "/sql-to-er-diagram/",
  name: "SQL to ER diagram",
  title: "SQL to ER Diagram Converter, Free Online",
  description:
    "Turn CREATE TABLE statements or a SQL dump into an ER diagram you can edit. Free, in your browser, for MySQL, PostgreSQL, SQLite, SQL Server and MariaDB.",
  heading: "SQL to ER diagram",
  intro:
    "Paste your CREATE TABLE statements or a whole dump, and get an ER diagram (ERD) with every table, key and relationship. It is a real diagram and not a picture: move the tables, change them, and export it again.",
  ownStart: { label: "Paste your own SQL", appPage: "tools/sql-to-diagram" },
  example: {
    title: "Four tables of a bookshop, as SQL and as a diagram",
    description:
      "Each REFERENCES becomes a line between two tables. An order has many items, and each item is one book, so order_items joins the two.",
    format: "ddl",
    dialect: "postgresql",
    fileName: "bookshop.sql",
    text: `CREATE TABLE customers (
  id bigint PRIMARY KEY,
  email varchar(255) NOT NULL UNIQUE,
  name varchar(120) NOT NULL
);

CREATE TABLE books (
  id bigint PRIMARY KEY,
  title varchar(200) NOT NULL,
  price numeric(8,2) NOT NULL
);

CREATE TABLE orders (
  id bigint PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers (id),
  ordered_on date NOT NULL
);

CREATE TABLE order_items (
  order_id bigint NOT NULL REFERENCES orders (id),
  book_id bigint NOT NULL REFERENCES books (id),
  quantity integer NOT NULL,
  PRIMARY KEY (order_id, book_id)
);`,
    tables: [
      {
        name: "customers",
        color: "blue",
        left: 10,
        top: 30,
        width: 200,
        columns: [
          { name: "id", type: "bigint", key: "primary" },
          { name: "email", type: "varchar(255)" },
          { name: "name", type: "varchar(120)" },
        ],
      },
      {
        name: "orders",
        color: "teal",
        left: 290,
        top: 30,
        width: 200,
        columns: [
          { name: "id", type: "bigint", key: "primary" },
          { name: "customer_id", type: "bigint", key: "foreign" },
          { name: "ordered_on", type: "date" },
        ],
      },
      {
        name: "books",
        color: "blue",
        left: 10,
        top: 230,
        width: 200,
        columns: [
          { name: "id", type: "bigint", key: "primary" },
          { name: "title", type: "varchar(200)" },
          { name: "price", type: "numeric(8,2)" },
        ],
      },
      {
        name: "order_items",
        color: "teal",
        left: 290,
        top: 230,
        width: 200,
        columns: [
          { name: "order_id", type: "bigint", key: "primary" },
          { name: "book_id", type: "bigint", key: "primary" },
          { name: "quantity", type: "integer" },
        ],
      },
    ],
    relationships: [
      { from: "orders.customer_id", to: "customers.id" },
      { from: "order_items.order_id", to: "orders.id" },
      { from: "order_items.book_id", to: "books.id" },
    ],
  },
  steps: {
    title: "From your database to a diagram",
    description: "You need the structure of the database alone, not its rows.",
    steps: [
      {
        title: "Get the SQL",
        description:
          "Take the CREATE TABLE statements you have, or let your database write them. Replace shop with the name of yours.",
        commands: [
          "mysqldump --no-data shop > shop.sql",
          "pg_dump --schema-only shop > shop.sql",
          "sqlite3 shop.db .schema > shop.sql",
        ],
      },
      {
        title: "Paste it",
        description:
          "Open SQL to diagram and paste the text. The database is detected, or you choose it. To upload a file of up to 10 MB, open a diagram and use File > Import.",
      },
      {
        title: "Look, then create",
        description:
          "You see how many tables and relationships were found, and what was skipped. Create diagram opens it on the canvas.",
      },
    ],
  },
  limits: {
    title: "What the diagram has of your SQL",
    description:
      "A statement that cannot be read is skipped, and the rest still comes in. A log lists what was left out or changed.",
    keptTitle: "Comes in",
    kept: [
      "Tables with their columns, types, defaults and comments",
      "Primary keys, unique keys, indexes and checks",
      "Foreign keys, inside a table or added with ALTER TABLE, with their on delete and on update actions",
      "Enums, and the schemas of PostgreSQL and SQL Server",
    ],
    leftOutTitle: "Stays out",
    leftOut: [
      "Views, triggers, functions and procedures",
      "Rows, written as INSERT or COPY",
      "Row level security policies, and types of your own other than enums",
      "The condition of an index for some rows (WHERE): the index covers every row",
    ],
  },
  questions: [
    {
      id: "is-sql-uploaded",
      question: "Is my SQL uploaded anywhere?",
      answer:
        "No. Your browser reads the text and draws the diagram. The example's link holds its SQL after the #, a part of the address that a browser does not send.",
      docsPath: "/docs/editor/links-and-tools/",
      docsLabel: "How links hold a schema",
    },
    {
      id: "missing-foreign-keys",
      question: "Why are there no lines between my tables?",
      answer:
        "Lines come from the foreign keys in the SQL. If a key points to a table that is not in the text, its column comes in without a line, and the log names the missing table. Lines that are missing can be drawn on the canvas.",
      docsPath: "/docs/editor/relationships/",
      docsLabel: "How to draw a relationship",
    },
    {
      id: "diagram-back-to-sql",
      question: "Can I turn the diagram back into SQL?",
      answer:
        "Yes. Export writes a CREATE TABLE statement for each table, with keys, checks, indexes and enums. That SQL creates a new schema. It has no ALTER TABLE for what you changed in one that exists.",
      docsPath: "/docs/editor/export/",
      docsLabel: "What SQL export writes",
    },
  ],
  docsPages: [
    { docsPath: "/docs/editor/import/", label: "Everything import reads" },
    { docsPath: "/docs/editor/databases/", label: "How databases differ" },
  ],
  related: [],
};

/** Every search page, in the footer's order. */
export const searchPages: readonly SearchPage[] = [sqlToErDiagram];

export function searchPageById(id: SearchPageId): SearchPage {
  const searchPage = searchPages.find((candidate) => candidate.id === id);
  if (searchPage === undefined) {
    throw new Error(`There is no search page ${id}.`);
  }
  return searchPage;
}
