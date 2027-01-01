// What the example pages take from the app's templates. The file is written by
// scripts/write-example-diagrams.ts with the app's own core.
import type { Dialect, RelationshipKind } from "@dbtablesketch/core-protocol";

import exampleDiagramsFile from "./example-diagrams.json" with { type: "json" };
import type { ExampleId } from "./example-ids";

/** The databases each page has the SQL for. */
export const exampleSqlDialects = ["postgresql", "mysql"] as const;

export type ExampleSqlDialect = (typeof exampleSqlDialects)[number];

export type ExampleDiagramFile = {
  id: ExampleId;
  /** The diagram's own name. */
  name: string;
  /** The database the template is for. */
  dialect: Dialect;
  /** The size of both pictures in `public/examples`. */
  picture: { width: number; height: number };
  /** With its schema before the name when it has one: `shop.orders`. */
  tables: { name: string; group: string | null; comment: string }[];
  /** The tables at both ends of each relationship. */
  relationships: { kind: RelationshipKind; from: string; to: string }[];
  /** What SQL export writes, whole. */
  sql: Record<ExampleSqlDialect, string>;
};

export const exampleDiagrams = exampleDiagramsFile as readonly ExampleDiagramFile[];
