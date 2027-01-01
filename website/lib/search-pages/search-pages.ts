// One page for one thing people search for (#1586), each with something of its own to show: an
// example that opens in the app, its diagram, the steps and the limits. Pages that differ only in a
// name harm the whole site, so a page is worth it only with an example and limits of its own.
// Each claim is the docs' own (docs/wiki), and search-pages.test.ts reads each example with the
// app's core. Nothing here is about a server, which a build without a release does not have.
import type { Dialect } from "@dbtablesketch/core-protocol";

import type { SchemaColumn } from "../../components/landing/schema-table-card";
import type { TableColor } from "../../components/landing/table-tint";
import type { ExampleId } from "../examples/example-ids";
import type { LandingQuestion } from "../landing/questions";
import { aiErDiagram } from "./pages/ai-er-diagram";
import { dbmlEditor } from "./pages/dbml-editor";
import { laravelMigrationGenerator } from "./pages/laravel-migration-generator";
import { mysqlErDiagram } from "./pages/mysql-er-diagram";
import { postgresqlErDiagram } from "./pages/postgresql-er-diagram";
import { sqlToErDiagram } from "./pages/sql-to-er-diagram";

/** A table of an example and its place on the board (`exampleBoard`). */
export type ExampleTable = {
  /** With its schema before it when it has one: `sales.orders`. */
  name: string;
  color: TableColor;
  left: number;
  top: number;
  width: number;
  columns: SchemaColumn[];
};

/** A table group of an example: its tables stand inside its region on the board. */
export type ExampleGroup = {
  name: string;
  color: TableColor;
  left: number;
  top: number;
  width: number;
  height: number;
  tableNames: string[];
};

/** A sticky note of an example and its place on the board. */
export type ExampleNote = { text: string; left: number; top: number; width: number };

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
  groups?: ExampleGroup[];
  notes?: ExampleNote[];
  /** What the app's import log says of the text, word for word, which the page says too. */
  importLog?: string[];
};

/** A text a page has beside its example: what goes into it, or what the app makes of it. */
export type SearchPageText = {
  id: "prompt" | "migration";
  place: "before-example" | "after-example";
  /** The line of SQL over the heading, as on every section. */
  query: string;
  title: string;
  description: string;
  /** The name over the text. */
  fileName: string;
  format: "plain" | "php";
  text: string;
  /** What the copy button does, for those who do not see the text beside it. */
  copyLabel: string;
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
  exampleText?: SearchPageText;
  steps: { title: string; description: string; steps: SearchPageStep[] };
  limits: SearchPageLimits;
  questionsTitle: string;
  questions: LandingQuestion[];
  docsPages: { docsPath: string; label: string }[];
  /** Other search pages that go on from this one. */
  related: SearchPageId[];
  /** The finished design that fits it, at `/examples/<id>/`. */
  relatedExample: ExampleId;
};

export type SearchPageId =
  | "sql-to-er-diagram"
  | "dbml-editor"
  | "postgresql-er-diagram"
  | "mysql-er-diagram"
  | "ai-er-diagram"
  | "laravel-migration-generator";

/** Every search page, in the footer's order. */
export const searchPages: readonly SearchPage[] = [
  sqlToErDiagram,
  dbmlEditor,
  postgresqlErDiagram,
  mysqlErDiagram,
  aiErDiagram,
  laravelMigrationGenerator,
];

export function searchPageById(id: SearchPageId): SearchPage {
  const searchPage = searchPages.find((candidate) => candidate.id === id);
  if (searchPage === undefined) {
    throw new Error(`There is no search page ${id}.`);
  }
  return searchPage;
}
