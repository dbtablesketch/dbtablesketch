// The steps of the way round (DR-08.7): a diagram's SQL, and what the import makes of SQL. For tests.
import type { Diagram } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";

import { CoreClient } from "../../core-client";
import { documentOf } from "../dialect-conversion/dialect-change-session";
import { createTypescriptCore } from "../index";
import { type TestedDialect } from "./database-under-test";
import { switchDialect } from "./every-switch-cases";
import type { WayRoundCase } from "./way-round-cases";

const newTransport = () => inProcessTransport(createTypescriptCore());

/** The case's diagram in its dialect, and its SQL. */
export async function exportedCase({ slug, dialect, source }: WayRoundCase) {
  const client = new CoreClient(newTransport());
  // A copy, since the core may take over the bytes it is sent.
  await client.request("open", { bytes: source.slice(0), name: slug });
  await switchDialect(client, dialect);
  const diagram = await documentOf(client);
  const exported = await client.request("export", {
    format: "sql",
    scope: "all",
    options: { include_comments: true },
  });
  client.close();
  return { diagram, sql: new TextDecoder().decode(exported.bytes) };
}

/** What the import reads in the SQL as a new diagram of the dialect, and the log of it. */
export async function importedSql(
  sql: string,
  dialect: TestedDialect,
  transport = newTransport(),
): Promise<{ diagram: Diagram; warnings: unknown[]; skipped: { statement: string }[] }> {
  const client = new CoreClient(transport);
  await client.request("new", { name: "Imported", dialect });
  const { import_id, warnings, skipped } = await client.request("import.parse", {
    bytes: new TextEncoder().encode(sql).buffer as ArrayBuffer,
    dialect,
  });
  await client.request("import.apply", { import_id, on_conflict: "keep_both" });
  const diagram = await documentOf(client);
  client.close();
  return { diagram, warnings, skipped };
}

/** The dialect the import finds in the SQL, in a diagram of another one. */
export async function detectedDialect(
  sql: string,
  dialect: TestedDialect,
  transport = newTransport(),
): Promise<TestedDialect> {
  const client = new CoreClient(transport);
  await client.request("new", {
    name: "Other",
    dialect: dialect === "mysql" ? "postgresql" : "mysql",
  });
  const parsed = await client.request("import.parse", {
    bytes: new TextEncoder().encode(sql).buffer as ArrayBuffer,
  });
  client.close();
  return parsed.dialect;
}
