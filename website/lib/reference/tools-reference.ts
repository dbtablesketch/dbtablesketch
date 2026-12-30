// What `/mcp/` shows of the tools (WS-08.2), read from the shown release's `mcp-tools.json`, in its
// order.
import type { JsonObject } from "../../../scripts/ci/openapi-description";
import { readValue, type ValueReference } from "./schema-fields";

export type ToolReference = {
  /** What an agent calls it by, and the id of its section. */
  name: string;
  title: string;
  description: string;
  scope: string;
  input: ValueReference;
  errorCodes: string[];
};

type ToolDescription = Omit<ToolReference, "input"> & { inputSchema: JsonObject };

/** Reads the text of `mcp-tools.json`, which the release step has checked already. */
export function readToolsReference(mcpToolsText: string): ToolReference[] {
  const { tools } = JSON.parse(mcpToolsText) as { tools: ToolDescription[] };
  return tools.map(({ name, title, description, scope, inputSchema, errorCodes }) => ({
    name,
    title,
    description,
    scope,
    input: readValue(inputSchema, inputSchema),
    errorCodes,
  }));
}
