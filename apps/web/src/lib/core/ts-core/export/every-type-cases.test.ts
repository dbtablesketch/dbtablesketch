// DR-08.7: nothing of a catalog is missing from what runs on the real databases
// (./every-type-on-databases.test.ts), and both cores write the same SQL for all of it.
import { encodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { afterEach, describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { startStaticCoreWorkers } from "../../cores-under-test";
import { dialectConversions } from "../dialect-conversion/dialect-conversions";
import { createTypescriptCore } from "../index";
import { typeCatalog } from "../type-catalog";
import {
  defaultCases,
  diagramOfTables,
  everyDialect,
  everyTypeTables,
  typesLeftOut,
} from "./every-type-cases";

const openClients: CoreClient[] = [];

afterEach(() => {
  for (const client of openClients.splice(0)) {
    client.close();
  }
});

describe.each(everyDialect)("what runs on the database of %s", (dialect) => {
  const tables = everyTypeTables(dialect);
  const everyColumn = tables.flatMap(({ columns }) => columns);

  test("DR-08.7 has every type of the catalog, or says why not", () => {
    const names = new Set(everyColumn.flatMap(({ type }) => ("name" in type ? [type.name] : [])));
    const { types } = typeCatalog(dialect);
    const missing = types
      .flatMap(({ name, aliases }) => (name in typesLeftOut[dialect] ? [] : [name, ...aliases]))
      .filter((name) => !names.has(name));
    expect(missing).toEqual([]);
    const typeNames = types.map(({ name }) => name);
    expect(typeNames).toEqual(expect.arrayContaining(Object.keys(typesLeftOut[dialect])));
  });

  test("DR-08.7 has every function of the catalog and every default a switch writes", () => {
    const expressions = defaultCases[dialect].map(({ expression }) => expression.toLowerCase());
    const calls = (name: string) =>
      expressions.some((expression) => new RegExp(`^${name}\\b|\\b${name}\\(`).test(expression));
    expect(typeCatalog(dialect).functions.filter((name) => !calls(name))).toEqual([]);
    const written = dialectConversions
      .filter(({ to }) => to === dialect)
      .flatMap(({ defaultFunctions, defaultFunctionsByType }) =>
        [defaultFunctions, ...Object.values(defaultFunctionsByType ?? {})].flatMap((functions) =>
          Object.values(functions),
        ),
      );
    const missing = new Set(written.filter((text) => !expressions.includes(text.toLowerCase())));
    expect([...missing]).toEqual([]);
  });

  test("DR-08.7 is the same SQL from both cores", async () => {
    const texts: string[] = [];
    for (const transport of [
      inProcessTransport(createTypescriptCore()),
      startStaticCoreWorkers(),
    ]) {
      const client = new CoreClient(transport);
      openClients.push(client);
      await client.request("open", { bytes: encodeDocument(diagramOfTables(dialect, tables)) });
      const exported = await client.request("export", { format: "sql", scope: "all", options: {} });
      texts.push(new TextDecoder().decode(exported.bytes));
    }
    expect(texts[1]).toBe(texts[0]);
  }, 60_000);
});
