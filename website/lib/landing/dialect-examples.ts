// One table as each database has it, for the landing page's Works with section. The file is written
// by scripts/write-dialect-examples.ts with the app's own core.
import dialectExamplesFile from "./dialect-examples.json" with { type: "json" };

export type DialectExample = {
  /** The database's id in product-facts.ts. */
  id: string;
  /** The table's columns with the types the canvas shows. */
  columns: { name: string; type: string }[];
  /** The statements SQL export writes for it. */
  sql: string;
};

export const dialectExamples: readonly DialectExample[] = dialectExamplesFile;
