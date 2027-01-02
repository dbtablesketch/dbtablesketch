// EX-04.5: the tests on the databases understand every comment of the recorded drafts, which is known
// here already, without a database (../blueprint-on-databases.test.ts).
import { readdirSync, readFileSync } from "node:fs";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { asBlueprintMakesIt } from "./as-blueprint-makes-it";

const fixturesFolder = new URL(
  "../../../../../../../../packages/core-protocol/fixtures/",
  import.meta.url,
);

const readFixture = <Fixture>(path: string) =>
  JSON.parse(readFileSync(new URL(path, fixturesFolder), "utf8")) as Fixture;

/** The recorded drafts of a whole diagram, each with the file of its diagram. */
const drafts = readdirSync(new URL("export-files/", fixturesFolder)).flatMap((file) => {
  const name = /^blueprint-(.+)\.json$/.exec(file)?.[1];
  const shopDialect = name && /^online-shop-(.+)$/.exec(name)?.[1];
  if (!name || !/hard-cases|online-shop/.test(name)) {
    return [];
  }
  const diagramName = name.startsWith("laravel-") ? name : `blueprint-${name}`;
  const diagramPath = shopDialect
    ? `online-shop/${shopDialect}.dbts.json`
    : `export-files/diagrams/${diagramName}.dbts.json`;
  return [{ name, file, diagramPath }];
});

test("EX-04.5 there are recorded drafts for every database", () => {
  expect(drafts.length).toBeGreaterThanOrEqual(12);
});

test.each(drafts)("EX-04.5 every comment of $name is understood", ({ file, diagramPath }) => {
  const { content } = readFixture<{ content: string }>(`export-files/${file}`);
  const diagram = readFixture<Diagram>(diagramPath);
  expect(asBlueprintMakesIt(diagram, content).schema.tables.length).toBeGreaterThan(0);
});
