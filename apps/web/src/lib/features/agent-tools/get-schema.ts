// `get_schema` (MC-08.2): the open diagram for an agent, unsaved changes included, as Markdown.
// The core cuts it to the named tables, puts the marks around what people typed and keeps it to the
// longest answer; this checks the kinds of the fields, which the browser does not.
import { agentToolMessages } from "#lib/i18n/agent-tool-messages.ts";

import { AgentToolError, type AgentTool } from "./agent-tool.ts";
import { readForAgent, type DiagramReader } from "./read-for-agent.ts";

const levels = ["simple", "detailed"];
const fieldNames = ["level", "tables", "with_ids"];
const messages = agentToolMessages.getSchema;

export function getSchemaTool(reader: DiagramReader): AgentTool {
  return {
    name: "get_schema",
    description: messages.description,
    inputSchema: {
      type: "object",
      properties: {
        level: { type: "string", enum: levels, description: messages.fields.level },
        tables: {
          type: "array",
          items: { type: "string" },
          minItems: 1,
          description: messages.fields.tables,
        },
        with_ids: { type: "boolean", description: messages.fields.withIds },
      },
      additionalProperties: false,
    },
    isReadOnly: true,
    answersWhatPeopleTyped: true,
    run: async (input, signal) => readForAgent(reader, schemaOptionsOf(input), signal),
  };
}

const wrongInput = (message: string) => new AgentToolError("wrong_input", message);

/** The core's options; throws an AgentToolError that names the field which is wrong. */
function schemaOptionsOf(input: Record<string, unknown>): Record<string, unknown> {
  // Agents write null for a field they leave out, and so does the core read it.
  const { level = null, tables = null, with_ids: withIds = null } = input;
  const unknownField = Object.keys(input).find(
    (field) => !fieldNames.includes(field) && (input[field] ?? null) !== null,
  );
  if (unknownField !== undefined) {
    throw wrongInput(messages.unknownField(unknownField));
  }
  if (level !== null && !levels.some((name) => name === level)) {
    throw wrongInput(messages.wrongLevel(levels));
  }
  const isNameList =
    Array.isArray(tables) && tables.length > 0 && tables.every((name) => typeof name === "string");
  if (tables !== null && !isNameList) {
    throw wrongInput(messages.wrongTables);
  }
  if (withIds !== null && typeof withIds !== "boolean") {
    throw wrongInput(messages.wrongWithIds);
  }
  return { level, tables, with_ids: withIds, mark: newMark() };
}

/**
 * 32 random letters and digits, so nobody can have typed an answer's mark into the diagram.
 * `randomUUID` needs a secure context, and so does the browser's API for tools (`[SecureContext]` in
 * its definition): on a server over plain HTTP nothing calls this.
 */
const newMark = () => crypto.randomUUID().replaceAll("-", "");
