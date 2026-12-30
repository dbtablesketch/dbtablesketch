import { expect, test } from "bun:test";

import { serverReferenceText } from "../../scripts/fixtures/release-with-reference-files";
import { readToolsReference } from "./tools-reference";

test("WS-08.2 the tools keep the file's order, with their arguments and error codes", () => {
  const text = serverReferenceText("mcp-tools.json");
  const { tools } = JSON.parse(text) as {
    tools: { name: string; scope: string; errorCodes: string[]; inputSchema: object }[];
  };
  const toolReferences = readToolsReference(text);
  expect(
    toolReferences.map(({ name, scope, errorCodes }) => ({ name, scope, errorCodes })),
  ).toEqual(tools.map(({ name, scope, errorCodes }) => ({ name, scope, errorCodes })));
  const schemaTool = toolReferences.find((tool) => tool.name === "get_schema");
  expect(schemaTool?.input.fields.map(({ name, isRequired }) => [name, isRequired])).toEqual([
    ["diagram_id", true],
    ["level", false],
    ["tables", false],
    ["with_ids", false],
  ]);
  expect(schemaTool?.input.fields[2]?.typeText).toBe("list of string or null");
});
