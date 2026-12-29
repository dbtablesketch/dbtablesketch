// Writes the example of the landing page's Works with section: one table as each database has it,
// converted and exported by the app's own core, so the page shows exactly what the app writes.
// lib/landing/dialect-examples.test.ts fails once the app writes something else; run this again then.
//
//     bun scripts/write-dialect-examples.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Diagram, Dialect } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";

import { CoreClient } from "../../apps/web/src/lib/core/core-client";
import { columnTypeText } from "../../apps/web/src/lib/core/ts-core/column-type-text";
import { createTypescriptCore } from "../../apps/web/src/lib/core/ts-core/index";
import type { DialectExample } from "../lib/landing/dialect-examples";
import { supportedDatabases } from "../lib/landing/product-facts";

export const dialectExamplesFilePath = join(
  import.meta.dir,
  "..",
  "lib",
  "landing",
  "dialect-examples.json",
);

/** A small table whose types differ from one database to the next. */
const drawnTable = `
CREATE TYPE order_status AS ENUM ('new', 'paid', 'shipped');
CREATE TABLE orders (
  id bigserial PRIMARY KEY,
  public_id uuid NOT NULL UNIQUE,
  status order_status NOT NULL DEFAULT 'new',
  is_gift boolean NOT NULL DEFAULT false,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
`;

/** The statements alone, without the comments at the top and SQL Server's settings around them. */
function statementsOf(sql: string): string {
  const start = sql.indexOf("CREATE ");
  const end = sql.lastIndexOf(");") + 2;
  return sql.slice(start, end);
}

/** The table converted to one database, as the canvas shows it and as SQL export writes it. */
async function dialectExample(dialect: Dialect): Promise<DialectExample> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  try {
    await client.request("open", {
      bytes: new TextEncoder().encode(drawnTable).buffer as ArrayBuffer,
      name: "Shop",
    });
    await client.request("apply", {
      label: "Change dialect",
      merge_key: null,
      ops: [{ op: "dialect.change", dialect }],
    });
    const exported = await client.request("export", { format: "sql", scope: "all", options: {} });
    const saved = await client.request("serialize", { format: "dbtablesketch" });
    const { schema } = JSON.parse(new TextDecoder().decode(saved.bytes)) as Diagram;
    const enumNames = new Map(schema.enums.map((namedEnum) => [namedEnum.id, namedEnum.name]));
    return {
      id: dialect,
      columns: schema.tables[0]!.columns.map((column) => ({
        name: column.name,
        type: columnTypeText(column.type, enumNames),
      })),
      sql: statementsOf(new TextDecoder().decode(exported.bytes)),
    };
  } finally {
    client.close();
  }
}

/** The example of every database the page names, in the page's order. */
export async function buildDialectExamples(): Promise<DialectExample[]> {
  return Promise.all(supportedDatabases.map((database) => dialectExample(database.id as Dialect)));
}

if (import.meta.main) {
  writeFileSync(
    dialectExamplesFilePath,
    `${JSON.stringify(await buildDialectExamples(), null, 2)}\n`,
  );
  console.log("Wrote lib/landing/dialect-examples.json.");
}
