// What each of the 20 switches from one database to another is tried with (DR-08.7): the hard cases
// of the database it starts from and every template of the start page, as a diagram of that database.
import type { Diagram, DialectChangeReport } from "@dbtablesketch/core-protocol";
import { encodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";

import { diagramTemplates } from "#lib/features/templates/diagram-templates.ts";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import type { TestedDialect } from "./database-under-test";
import { everyDialect } from "./every-type-cases";
import { mariadbHardCases } from "./mariadb-hard-cases";
import { sqliteHardCases } from "./sqlite-hard-cases";
import { sqlserverHardCases } from "./sqlserver-hard-cases";
import { mysqlHardCases, postgresqlHardCases } from "./switch-hard-cases";

export type SwitchCase = {
  slug: string;
  from: TestedDialect;
  to: TestedDialect;
  /** An encoded diagram; a template may be in another dialect than `from` and is switched to it first. */
  source: ArrayBuffer;
};

export const hardCases: Record<TestedDialect, readonly Diagram[]> = {
  postgresql: [postgresqlHardCases()],
  mysql: [mysqlHardCases()],
  mariadb: [mariadbHardCases(), { ...mysqlHardCases(), dialect: "mariadb" }],
  sqlite: [sqliteHardCases()],
  sqlserver: [sqlserverHardCases()],
};

const templates = await Promise.all(
  diagramTemplates.map(async ({ id, loadDocument }) => ({
    name: `template_${id.replaceAll("-", "_")}`,
    source: new TextEncoder().encode(await loadDocument()).buffer as ArrayBuffer,
  })),
);

export const switchPairs: readonly { from: TestedDialect; to: TestedDialect }[] =
  everyDialect.flatMap((from) =>
    everyDialect.filter((to) => to !== from).map((to) => ({ from, to })),
  );

export const switchCases: readonly SwitchCase[] = switchPairs.flatMap(({ from, to }) =>
  [
    ...hardCases[from].map((diagram, position) => ({
      name: `hard_cases${position === 0 ? "" : `_${position + 1}`}`,
      source: encodeDocument(diagram),
    })),
    ...templates,
  ].map(({ name, source }) => ({ slug: `${name}_${from}_to_${to}`, from, to, source })),
);

/** Switches the open diagram; null when it is in the dialect already. */
export async function switchDialect(
  client: CoreClient,
  dialect: TestedDialect,
): Promise<DialectChangeReport | null> {
  const applied = await client.request("apply", {
    label: "Change dialect",
    merge_key: null,
    ops: [{ op: "dialect.change", dialect }],
  });
  return applied.dialect_change ?? null;
}

/** A core with the case's diagram open in the dialect the switch starts from. */
export async function openSwitchCase(
  { source, from, slug }: SwitchCase,
  transport = inProcessTransport(createTypescriptCore()),
): Promise<CoreClient> {
  const client = new CoreClient(transport);
  // A copy, since the core may take over the bytes it is sent.
  await client.request("open", { bytes: source.slice(0), name: slug });
  await switchDialect(client, from);
  return client;
}
