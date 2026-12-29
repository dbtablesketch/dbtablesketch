// `open_schema` (MC-08.5): an agent puts a schema it wrote on the screen, as a new diagram
// (open-as-new-diagram.ts) or in the empty one that is open (fill-empty-diagram.ts). This is the
// tool itself: what it takes and what it answers.
import type { Dialect } from "@dbtablesketch/core-protocol";

import { importLogEntries } from "#lib/features/canvas-ui/import-dialog/import-log-entries.ts";
import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import { agentToolMessages } from "#lib/i18n/agent-tool-messages.ts";
import { messages as appMessages } from "#lib/i18n/en.ts";

import { AgentToolError, type AgentTool } from "./agent-tool.ts";
import { dialects, readSchemaInput, type SchemaInput } from "./schema-input.ts";

/** How many warnings and skipped statements an answer names, as MC-04.1's does. */
const longestLog = 20;

/** Where a line of them is cut: a warning may quote a whole text of the schema. */
const longestLogLine = 200;

const messages = agentToolMessages.openSchema;

export type OpenedSchema = {
  /** Whether the diagram is new, and so not saved, or the open one that was empty. */
  isNewDiagram: boolean;
  tableCount: number;
  dialect: Dialect;
  /** Null for changes, which are made as they are written. */
  reading: ImportReading | null;
};

/** Opens a schema or throws an AgentToolError; nothing is opened then. */
export type SchemaOpener = (schema: SchemaInput, signal: AbortSignal) => Promise<OpenedSchema>;

export function openSchemaTool(openSchema: SchemaOpener): AgentTool {
  let isOpening = false;
  return {
    name: "open_schema",
    description: messages.description,
    inputSchema: {
      type: "object",
      properties: {
        ddl: { type: "string", description: messages.fields.ddl },
        dbml: { type: "string", description: messages.fields.dbml },
        patch: { type: "object", description: messages.fields.patch },
        dialect: { type: "string", enum: dialects, description: messages.fields.dialect },
      },
      additionalProperties: false,
    },
    isReadOnly: false,
    answersWhatPeopleTyped: false,
    run: async (input, signal) => {
      const schema = readSchemaInput(input);
      // Two at once would both find the diagram empty.
      if (isOpening) {
        throw new AgentToolError("busy", messages.busy);
      }
      isOpening = true;
      try {
        return answerOf(await openSchema(schema, signal));
      } finally {
        isOpening = false;
      }
    },
  };
}

function answerOf({ isNewDiagram, tableCount, dialect, reading }: OpenedSchema): string {
  const dialectName = appMessages.dialectNames[dialect];
  const opened = isNewDiagram
    ? messages.openedNew(tableCount, dialectName)
    : messages.filledOpen(tableCount, dialectName);
  return [opened, ...notKeptLines(reading)].join("\n");
}

/** What was read differently than written, or skipped: the first ones, and how many more. */
function notKeptLines(reading: ImportReading | null): string[] {
  const entries = reading === null ? [] : importLogEntries(reading);
  if (entries.length === 0) {
    return [];
  }
  const lines = entries
    .slice(0, longestLog)
    .map(({ line, text, statement }) =>
      messages.notKept.entry(line, cut(text ?? messages.notKept.skipped(statement ?? ""))),
    );
  const moreCount = entries.length - lines.length;
  return [
    messages.notKept.title(entries.length),
    ...lines,
    ...(moreCount > 0 ? [messages.notKept.more(moreCount)] : []),
  ];
}

const cut = (text: string) =>
  text.length > longestLogLine ? `${text.slice(0, longestLogLine - 3)}...` : text;

/** Why a schema was not opened, with what was skipped when it had nothing to draw. */
export function notOpened(reason: string, reading: ImportReading | null = null): AgentToolError {
  return new AgentToolError(
    "not_opened",
    [messages.notOpened(reason), ...notKeptLines(reading)].join("\n"),
  );
}

export const toolGone = () => new AgentToolError("tool_gone", agentToolMessages.toolGone);
