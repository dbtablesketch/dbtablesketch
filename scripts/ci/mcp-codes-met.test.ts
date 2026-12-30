import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { toolCodesNeverMet, toolsFile, type DescribedTools } from "./mcp-codes-met";

const described: DescribedTools = {
  tools: [
    { name: "get_schema", errorCodes: ["invalid_fields", "not_found"] },
    { name: "create_diagram", errorCodes: ["busy"] },
  ],
};

test("MC-07.4 a listed code that no test ever got is named", () => {
  const record = "tools/list get_schema\nget_schema invalid_fields\nget_schema not_found\n";
  expect(toolCodesNeverMet(described, record)).toEqual([]);
  expect(toolCodesNeverMet(described, "tools/list get_schema\nget_schema not_found\n")).toEqual([
    "get_schema invalid_fields",
  ]);
});

test("MC-07.4 a tool counts from the moment a list has it", () => {
  const record = "tools/list get_schema\nget_schema invalid_fields\nget_schema not_found\n";
  expect(toolCodesNeverMet(described, `${record}tools/list create_diagram\n`)).toEqual([
    "create_diagram busy",
  ]);
});

test("MC-07.4 a record without a tool is refused", () => {
  expect(() => toolCodesNeverMet(described, "")).toThrow("no tool");
});

test("MC-07.4 the published file has the fields the check reads", () => {
  const file = readFileSync(join(import.meta.dir, "..", "..", toolsFile), "utf8");
  const published = JSON.parse(file) as DescribedTools;
  const names = published.tools.map(({ name }) => name);
  expect(names).toContain("get_dialect_rules");
  const record = names.map((name) => `tools/list ${name}`).join("\n");
  expect(toolCodesNeverMet(published, record).length).toBe(
    published.tools.reduce((count, { errorCodes }) => count + errorCodes.length, 0),
  );
});
