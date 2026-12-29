// What an agent gives `open_schema` (MC-08.5): one schema, as SQL, DBML or changes, and a database
// if wanted. The browser does not check the input against the tool's JSON Schema, so this does, and
// names what is wrong.
import type { Dialect } from "@dbtablesketch/core-protocol";
import { driverOfDialect } from "@dbtablesketch/core-protocol/link-rules";

import { agentToolMessages } from "#lib/i18n/agent-tool-messages.ts";

import { AgentToolError } from "./agent-tool.ts";

export const schemaKinds = ["ddl", "dbml", "patch"] as const;
export type SchemaKind = (typeof schemaKinds)[number];

/** The databases by the names a diagram file has for them. */
export const dialects = Object.keys(driverOfDialect) as Dialect[];

export type SchemaInput = {
  kind: SchemaKind;
  /** The SQL, the DBML or the changes as JSON. */
  text: string;
  /** Null to detect it from the text. */
  dialect: Dialect | null;
};

const messages = agentToolMessages.openSchema;
const wrongInput = (message: string) => new AgentToolError("wrong_input", message);

/** Throws an AgentToolError that names the field which is wrong. */
export function readSchemaInput(input: Record<string, unknown>): SchemaInput {
  // Agents write null for a field they leave out.
  const givenFields = Object.keys(input).filter((field) => (input[field] ?? null) !== null);
  const unknownField = givenFields.find(
    (field) => field !== "dialect" && !schemaKinds.some((kind) => kind === field),
  );
  if (unknownField !== undefined) {
    throw wrongInput(messages.unknownField(unknownField));
  }
  const givenKinds = schemaKinds.filter((kind) => givenFields.includes(kind));
  const [kind] = givenKinds;
  if (kind === undefined || givenKinds.length > 1) {
    throw wrongInput(messages.notOneSchema(givenKinds));
  }
  return { kind, text: schemaTextOf(kind, input[kind]), dialect: dialectOf(input.dialect ?? null) };
}

/** The field's text; throws an AgentToolError when it has none. */
export function schemaTextOf(kind: SchemaKind, value: unknown): string {
  // Changes come as the object they are, or as its JSON.
  const text = kind === "patch" && typeof value === "object" ? JSON.stringify(value) : value;
  if (typeof text !== "string") {
    throw wrongInput(messages.wrongType(kind));
  }
  if (text.trim() === "") {
    throw wrongInput(messages.emptyText(kind));
  }
  return text;
}

/** The database a field names, null without one; throws an AgentToolError for another value. */
export function dialectOf(value: unknown): Dialect | null {
  if (value === null) {
    return null;
  }
  const dialect = dialects.find((known) => known === value);
  if (dialect === undefined) {
    throw wrongInput(messages.unknownDialect(dialects));
  }
  return dialect;
}
