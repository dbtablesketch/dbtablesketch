import { readFileSync } from "node:fs";
import { join } from "node:path";

import Ajv2020 from "ajv/dist/2020";
import { expect, test } from "vitest";

import type { Dialect } from "../generated/Dialect";

import { commonTypes, examplePatch, exampleText, patchWithKeyOfSeveralColumns } from "./examples";
import { driverOfDialect, longestChatLinkLength, writeLink } from "./link-rules";
import { explainedOperations } from "./prompt-texts";

const packageFolder = join(import.meta.dirname, "..", "..");
const dialects = Object.keys(driverOfDialect) as Dialect[];

const readPackageFile = <Content>(...path: string[]): Content =>
  JSON.parse(readFileSync(join(packageFolder, ...path), "utf8")) as Content;

test.each(dialects)("AL-01.4 the example patch for %s fits the contract", (dialect) => {
  const ajv = new Ajv2020({ strict: true, allowUnionTypes: true, allErrors: true });
  const isPatch = ajv.compile(readPackageFile<object>("schema-patch-contract.json"));
  for (const patch of [
    JSON.parse(exampleText("patch", dialect)),
    patchWithKeyOfSeveralColumns(dialect),
  ]) {
    expect(isPatch(patch), JSON.stringify(isPatch.errors)).toBe(true);
  }
});

test.each(dialects)("AL-01.4 the example patch for %s has each explained operation", (dialect) => {
  const used = new Set(examplePatch(dialect).ops.map(({ op }) => op));
  expect([...used]).toEqual(explainedOperations(dialect).map(({ name }) => name));
});

test.each(dialects)("AL-01.4 the example links for %s are short enough for a chat", (dialect) => {
  for (const kind of ["ddl", "patch"] as const) {
    const link = writeLink(kind, dialect, "https://example.com/app/", exampleText(kind, dialect));
    expect(link.length).toBeLessThanOrEqual(longestChatLinkLength);
  }
});

test.each(dialects)("AL-01.3 the types named for %s are in its catalog", (dialect) => {
  const catalog = readPackageFile<{ types: { name: string }[] }>(
    "fixtures",
    "catalog",
    `${dialect}.json`,
  );
  const names = catalog.types.map(({ name }) => name);
  expect(names).toEqual(expect.arrayContaining(commonTypes[dialect]));
});
