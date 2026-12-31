import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

import Ajv2020 from "ajv/dist/2020";
import { describe, expect, test } from "vitest";

import { operationTypes } from "./index";

type SchemaNode = {
  $ref?: string;
  anyOf?: SchemaNode[];
  const?: unknown;
  description?: string;
  enum?: string[];
  items?: SchemaNode;
  oneOf?: SchemaNode[];
  properties?: Record<string, SchemaNode>;
  required?: string[];
  type?: string | string[];
};
type Contract = SchemaNode & { $schema: string; $defs: Record<string, SchemaNode> };

const packageFolder = join(import.meta.dirname, "..");
const contractText = readFileSync(join(packageFolder, "schema-patch-contract.json"), "utf8");
const contract = JSON.parse(contractText) as Contract;
const definitions = contract.$defs;

/** The operations no patch may hold (AL-03.2). */
const refusedOperations = ["document.replace", "objects.paste", "changes.revert", "diagram.lock"];

/** The operations a patch for an existing diagram may not hold either (AL-03.2). */
const refusedInProposal = [
  "diagram.update",
  "settings.update",
  "dialect.change",
  "records.set",
  "records.update_cells",
];

/** The definition a `$ref` of the contract names. */
function definitionName(node: SchemaNode): string {
  return (node.$ref ?? "").replace("#/$defs/", "");
}

/** The names of the operations a patch may hold, through the lists its `ops` refer to. */
function operationNamesOf(patch: SchemaNode): string[] {
  const namesIn = (node: SchemaNode): string[] => {
    const name = definitionName(node);
    const choices = definitions[name]?.anyOf;
    return choices === undefined ? [name] : choices.flatMap(namesIn);
  };
  return namesIn(patch.properties?.ops?.items ?? {});
}

/** Every schema inside `node`, itself included, with where it is. */
function schemasIn(node: SchemaNode, path: string): [string, SchemaNode][] {
  return [
    [path, node],
    ...Object.entries(node.properties ?? {}).flatMap(([name, property]) =>
      schemasIn(property, `${path}.${name}`),
    ),
    ...[...(node.anyOf ?? []), ...(node.oneOf ?? [])].flatMap((choice, position) =>
      schemasIn(choice, `${path}[${position}]`),
    ),
    ...(node.items ? schemasIn(node.items, `${path}[]`) : []),
  ];
}

/** Compiling needs no network: a `$ref` out of the file would fail, since nothing loads it. */
function compileContract() {
  const ajv = new Ajv2020({ strict: true, allowUnionTypes: true, allErrors: true });
  ajv.addSchema(contract, "contract");
  const forNewDiagram = ajv.getSchema("contract");
  const forExistingDiagram = ajv.getSchema("contract#/$defs/proposal");
  if (!forNewDiagram || !forExistingDiagram) {
    throw new Error("The contract does not have both patches.");
  }
  return { ajv, forNewDiagram, forExistingDiagram };
}

describe("the contract file", () => {
  test("AL-03.1 is a valid JSON Schema (draft 2020-12) by itself", () => {
    expect(contract.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    const { ajv } = compileContract();
    expect(ajv.validateSchema(contract), ajv.errorsText()).toBe(true);
    const references = schemasIn(contract, "patch")
      .concat(Object.entries(definitions).flatMap(([name, node]) => schemasIn(node, name)))
      .filter(([, node]) => node.$ref !== undefined);
    expect(references.length).toBeGreaterThan(0);
    for (const [path, node] of references) {
      expect(definitions[definitionName(node)], `${path}: ${node.$ref}`).toBeDefined();
    }
  });

  test("AL-03.1 is at most 48,000 characters long, so it fits into one answer", () => {
    expect(contractText.length).toBeLessThanOrEqual(48_000);
  });
});

describe("what a patch may hold", () => {
  test("AL-03.2 a patch for a new diagram takes every operation but the refused ones", () => {
    const expected = operationTypes.filter((name) => !refusedOperations.includes(name));
    expect(operationNamesOf(contract).sort()).toEqual([...expected].sort());
    expect(definitions.RefusedOperation?.enum).toEqual(refusedOperations);
  });

  test("AL-03.2 a patch for an existing diagram takes fewer", () => {
    const refused = [...refusedOperations, ...refusedInProposal];
    const expected = operationTypes.filter((name) => !refused.includes(name));
    expect(operationNamesOf(definitions.proposal ?? {}).sort()).toEqual([...expected].sort());
    expect(definitions.RefusedInProposal?.enum).toEqual(refusedInProposal);
  });

  test("AL-03.2 DM-12.7 both patches decide so", () => {
    const { forNewDiagram, forExistingDiagram } = compileContract();
    const rename = { ops: [{ op: "table.update", id: "users", set: { name: "people" } }] };
    const recordsRemoved = { ops: [{ op: "records.set", table_id: "users", records: null }] };
    const replaced = { ops: [{ op: "document.replace", json: "{}" }] };
    expect(forNewDiagram(rename)).toBe(true);
    expect(forExistingDiagram(rename)).toBe(true);
    expect(forNewDiagram(recordsRemoved)).toBe(true);
    expect(forExistingDiagram(recordsRemoved)).toBe(false);
    expect(forNewDiagram(replaced)).toBe(false);
    expect(forExistingDiagram(replaced)).toBe(false);
    const locked = { ops: [{ op: "diagram.lock", locked: true }] };
    expect(forNewDiagram(locked)).toBe(false);
    expect(forExistingDiagram(locked)).toBe(false);
    expect(forNewDiagram({ version: 1, ...rename })).toBe(true);
    expect(forNewDiagram({ version: 2, ...rename })).toBe(false);
    expect(forNewDiagram({ ops: [] })).toBe(false);
  });

  test("AL-03.2 takes the patch of the link fixture", () => {
    const { forNewDiagram } = compileContract();
    const link: unknown = JSON.parse(
      readFileSync(join(packageFolder, "fixtures", "link-patch", "blog.link.json"), "utf8"),
    );
    expect(forNewDiagram(link), JSON.stringify(forNewDiagram.errors)).toBe(true);
  });
});

type PatchFixture = { name: string; patch: { version?: number; ops: Record<string, unknown>[] } };

/** The shared patches, which the Rust core's `schema_patch_fixtures.rs` applies too. */
function readPatchFixtures(kind: "valid" | "invalid"): PatchFixture[] {
  const folder = join(packageFolder, "fixtures", "schema-patch", kind);
  return readdirSync(folder)
    .sort()
    .map((fileName) => ({
      name: basename(fileName, ".json"),
      patch: JSON.parse(readFileSync(join(folder, fileName), "utf8")) as PatchFixture["patch"],
    }));
}

/** Every object in `value`, itself included. */
function objectsIn(value: unknown): Record<string, unknown>[] {
  if (typeof value !== "object" || value === null) {
    return [];
  }
  const inner = Object.values(value).flatMap(objectsIn);
  return Array.isArray(value) ? inner : [value as Record<string, unknown>, ...inner];
}

describe("the shared patches", () => {
  test("AL-03.3 every operation is described and has a valid patch, or is named as refused", () => {
    const refused = definitions.RefusedOperation?.enum ?? [];
    const patchNames = readPatchFixtures("valid").map(({ name }) => name);
    for (const operation of operationTypes) {
      const isDescribed = definitions[operation]?.properties?.op?.const === operation;
      expect(isDescribed, operation).toBe(!refused.includes(operation));
      expect(patchNames.includes(operation), `a patch for ${operation}`).toBe(isDescribed);
    }
  });

  test("AL-03.3 the valid patches pass, for an existing diagram when it may hold them", () => {
    const { forNewDiagram, forExistingDiagram } = compileContract();
    for (const { name, patch } of readPatchFixtures("valid")) {
      expect(forNewDiagram(patch), `${name}: ${JSON.stringify(forNewDiagram.errors)}`).toBe(true);
      const mayBeProposed = patch.ops.every(({ op }) => !refusedInProposal.includes(op as string));
      expect(forExistingDiagram(patch), `${name} as a proposal`).toBe(mayBeProposed);
    }
  });

  test("AL-03.3 the invalid patches fail, for their last operation and nothing else", () => {
    const { forNewDiagram, forExistingDiagram } = compileContract();
    for (const { name, patch } of readPatchFixtures("invalid")) {
      expect(forNewDiagram(patch), name).toBe(false);
      const lastOperation = `/ops/${patch.ops.length - 1}`;
      for (const { instancePath } of forNewDiagram.errors ?? []) {
        expect(`${instancePath}/`.startsWith(`${lastOperation}/`), `${name}: ${instancePath}`).toBe(
          true,
        );
      }
      expect(forExistingDiagram(patch), `${name} as a proposal`).toBe(false);
    }
  });

  test("AL-03.3 an unknown field fails wherever it is", () => {
    const { forNewDiagram } = compileContract();
    for (const { name, patch } of readPatchFixtures("valid")) {
      for (const fields of objectsIn(patch)) {
        fields.unexpected = true;
        expect(forNewDiagram(patch), `${name}: ${JSON.stringify(fields)}`).toBe(false);
        delete fields.unexpected;
      }
    }
  });
});

describe("what the contract says", () => {
  test("AL-03.2 every operation, type and field has a description", () => {
    const withoutDescription = Object.entries({ patch: contract, ...definitions }).flatMap(
      ([name, definition]) => [
        ...(definition.description ? [] : [name]),
        ...schemasIn(definition, name).flatMap(([path, node]) =>
          Object.entries(node.properties ?? {})
            .filter(([, property]) => !property.description)
            .map(([field]) => `${path}.${field}`),
        ),
      ],
    );
    expect(withoutDescription).toEqual([]);
  });

  test("AL-03.2 the ids' rule is at both patches and at the id itself (PR-01.3)", () => {
    expect(contract.description).toContain("has to be made by an earlier operation");
    expect(definitions.proposal?.description).toContain(
      "An id that the diagram has means that object; every other id has to be made by an earlier operation",
    );
    expect(definitions.Id?.description).toContain("no two objects of any kind have the same one");
    expect(definitions["table.update"]?.properties?.id?.$ref).toBe("#/$defs/Id");
  });

  test("AL-03.2 no text names the project's own documents", () => {
    expect(contractText).not.toMatch(/\b[A-Z]{2}-\d{2}\b|\bD\d{1,2}\b|design preview/);
  });
});

/** The type `ts-rs` writes for a definition: `TableAddOperation` for `table.add`. */
function generatedTypeName(definition: string): string {
  if (!definition.includes(".")) {
    return definition;
  }
  const words = definition.split(/[._]/);
  return `${words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join("")}Operation`;
}

function takesNull(node: SchemaNode): boolean {
  return (
    [node.type].flat().includes("null") || (node.anyOf ?? []).some((choice) => takesNull(choice))
  );
}

test("AL-03.1 may leave out and set to null the same fields as the protocol's types", () => {
  let comparedCount = 0;
  for (const [name, definition] of Object.entries(definitions)) {
    const typePath = join(packageFolder, "src", "generated", `${generatedTypeName(name)}.ts`);
    if (!existsSync(typePath) || definition.properties === undefined) {
      continue;
    }
    const typeFields = readFileSync(typePath, "utf8").matchAll(
      /^(?:export type \w+ = \{ )?(\w+)(\?)?: (.*?),(?: \};)?\s*$/gm,
    );
    const fromType = [...typeFields].map(([, field, mark, type]) => ({
      field,
      isOptional: mark === "?",
      takesNull: type?.endsWith("| null") ?? false,
    }));
    const fromContract = Object.entries(definition.properties)
      .filter(([field]) => field !== "op")
      .map(([field, property]) => ({
        field,
        isOptional: !definition.required?.includes(field),
        takesNull: takesNull(property),
      }));
    const byField = (first: { field?: string }, second: { field?: string }) =>
      (first.field ?? "").localeCompare(second.field ?? "");
    expect(fromContract.sort(byField), name).toEqual(fromType.sort(byField));
    comparedCount += 1;
  }
  expect(comparedCount).toBeGreaterThan(operationTypes.length);
});
