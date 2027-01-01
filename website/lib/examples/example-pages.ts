// The example pages (#1586): one for each template of the app's start page, with what it is for
// and why it is built as it is. Only the sentences are written here; the tables, the SQL and the
// pictures come from the template's own file (example-diagrams.ts). examples.test.ts checks that
// every line of SQL a sentence stands on is in what the app exports.
import type { SearchPageId } from "../search-pages/search-pages";
import { type ExampleDiagramFile, exampleDiagrams } from "./example-diagrams";
import { type ExampleId, exampleIds } from "./example-ids";
import { blogExample } from "./pages/blog";
import { bookingExample } from "./pages/booking";
import { onlineShopExample } from "./pages/online-shop";
import { projectTrackerExample } from "./pages/project-tracker";
import { schoolExample } from "./pages/school";

/** A decision in the design and why it was taken. */
export type DesignDecision = {
  title: string;
  reason: string;
  /** The SQL that does it, word for word as the app exports it for the template's own database. */
  sql: string[];
};

export type ExamplePage = {
  id: ExampleId;
  /** For search results; with the site's name behind it at most 60 characters. */
  title: string;
  /** At most 155 characters. */
  description: string;
  heading: string;
  /** What the database is for, in two sentences. */
  intro: string;
  /** The line on the page with all examples. */
  summary: string;
  /** What a table is for, where the template has no comment that says it to a reader. */
  tableLines: Record<string, string>;
  decisions: [DesignDecision, DesignDecision, DesignDecision];
  /** What somebody who takes the SQL should know of it. */
  sqlNotes: string[];
  /** The search page that goes on from this one. */
  relatedSearchPage: SearchPageId;
};

/** The page that lists the examples. */
export const examplesOverview = {
  path: "/examples/",
  name: "Examples",
  title: "Database Schema Examples with ER Diagrams",
  description:
    "Five finished database designs: a shop, a blog, a project tracker, bookings and a school. Each with its ER diagram, its SQL and the reasons behind it.",
  heading: "Database schema examples",
  intro:
    "Five finished designs to read, copy or start from. Each page shows the diagram, says what every table is for and why it is built that way, and has the SQL for PostgreSQL and MySQL.",
} as const;

const examplePagesById: Record<ExampleId, ExamplePage> = {
  "online-shop": onlineShopExample,
  blog: blogExample,
  "project-tracker": projectTrackerExample,
  booking: bookingExample,
  school: schoolExample,
};

/** Every example page, in the order of the start page's templates. */
export const examplePages: readonly ExamplePage[] = exampleIds.map((id) => examplePagesById[id]);

export function examplePath(id: ExampleId): `/examples/${ExampleId}/` {
  return `/examples/${id}/`;
}

export function exampleDiagramOf(id: ExampleId): ExampleDiagramFile {
  const diagram = exampleDiagrams.find((candidate) => candidate.id === id);
  if (diagram === undefined) {
    throw new Error(`There is no example ${id}. Run scripts/write-example-diagrams.ts.`);
  }
  return diagram;
}

export type DescribedTable = {
  name: string;
  line: string;
  /** The other tables its foreign keys point to, each once; a many-to-many line has no key. */
  pointsTo: string[];
};

/** A table group with its tables; the tables without a group come last, under no name. */
export type DescribedGroup = { name: string | null; tables: DescribedTable[] };

/** The example's tables by group, each with its line. */
export function describedGroups({ id, tableLines }: ExamplePage): DescribedGroup[] {
  const { tables, relationships } = exampleDiagramOf(id);
  const groupNames = [...new Set(tables.map(({ group }) => group))].sort(
    (first, second) => Number(first === null) - Number(second === null),
  );
  return groupNames.map((groupName) => ({
    name: groupName,
    tables: tables
      .filter(({ group }) => group === groupName)
      .map(({ name, comment }) => ({
        name,
        line: tableLines[name] ?? comment,
        pointsTo: [
          ...new Set(
            relationships
              .filter(
                ({ kind, from, to }) => kind !== "many_to_many" && from === name && to !== name,
              )
              .map(({ to }) => to),
          ),
        ],
      })),
  }));
}

/** What the picture shows, for those who do not see it. */
export function pictureText(page: ExamplePage): string {
  const { name, tables } = exampleDiagramOf(page.id);
  const groups = describedGroups(page).map((group) => {
    const tableNames = group.tables.map((table) => table.name).join(", ");
    return group.name === null
      ? `without a group ${tableNames}`
      : `${group.name} with ${tableNames}`;
  });
  return `ER diagram of the ${name} database with ${tables.length} tables: ${groups.join("; ")}.`;
}
