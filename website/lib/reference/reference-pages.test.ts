import { expect, test } from "bun:test";

import { noReferenceTexts } from "./load-reference-files";
import { referencePagesOf } from "./reference-pages";

const pathsOf = (openApiText: string | null, mcpToolsText: string | null) =>
  referencePagesOf({ version: "0.5.0", openApiText, mcpToolsText }).map((page) => page.path);

test("WS-08.3 each reference page is there with its own file, and none without a release", () => {
  expect(referencePagesOf(noReferenceTexts)).toEqual([]);
  expect(pathsOf(null, null)).toEqual([]);
  expect(pathsOf("{}", null)).toEqual(["/api/"]);
  expect(pathsOf(null, "{}")).toEqual(["/mcp/"]);
  expect(pathsOf("{}", "{}")).toEqual(["/api/", "/mcp/"]);
});
