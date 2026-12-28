// The fields and values of a change in words, for the notices about changes that met (RT-01.4). A
// value that no short text can say has none. No text shows an id.
import type {
  Default,
  ColumnType,
  Dialect,
  EnumValue,
  IndexPart,
  LiveNamedObject,
  LiveReplacedChange,
  RelationshipEnd,
  RelationshipKind,
} from "@dbtablesketch/core-protocol";

import { kindLabel } from "#lib/features/canvas-ui/line-label.ts";
import { formatColumnType } from "#lib/features/tables-panel/column-types.ts";
import { messages } from "#lib/i18n/en.ts";
import { liveMessages } from "#lib/i18n/live-messages.ts";

import { shortened } from "./typed-text.ts";

const texts = liveMessages.conflicts;
/** The longest value in a sentence that has two of them. */
const longestValue = 60;
/** The fields with a text of the person's own, which ends where its quotes do. */
const quotedFields: ReadonlySet<string> = new Set(["comment", "content", "description"]);
const settingPrefix = "settings.";

type Names = Record<string, string>;

const inWords = (field: string) => field.replaceAll("_", " ");

/** `the table users`, `the column users.email`, `a note`. */
export function objectText(object: LiveNamedObject | null): string {
  if (object === null) {
    return texts.something;
  }
  const { kind, name, table } = object;
  if (kind === "diagram") {
    return texts.theDiagram;
  }
  return name === null ? texts.unnamed(kind, table) : texts.named(kind, pathOf(name, object));
}

function pathOf(name: string, { kind, table }: LiveNamedObject): string {
  return kind === "column" && table !== undefined ? `${table}.${name}` : name;
}

/** `the type of users.email`. */
export function fieldText({ object, field, column, row }: LiveReplacedChange): string {
  if (field === null || object === null) {
    return objectText(object);
  }
  const { kind, name, table } = object;
  if (field === "cell") {
    return texts.cell(column ?? texts.something, (row ?? 0) + 1, name ?? texts.something);
  }
  if (field.startsWith(settingPrefix)) {
    return texts.setting(inWords(field.slice(settingPrefix.length)));
  }
  const label = texts.fields[field] ?? texts.otherField(inWords(field));
  if (field === "name" && kind !== "diagram") {
    // Its name is what the two disagree about.
    return texts.fieldOf(label, texts.unnamed(kind, table));
  }
  const isPathEnough = (kind === "table" || kind === "column") && name !== null;
  return texts.fieldOf(label, isPathEnough ? pathOf(name, object) : objectText(object));
}

/** A value in words; null when there are none for it. */
export function valueText(field: string, value: unknown, names: Names = {}): string | null {
  const text = wholeValueText(field, value, names);
  return text === null ? null : shortened(text, longestValue);
}

function wholeValueText(field: string, value: unknown, names: Names): string | null {
  if (value === null || value === undefined || value === "") {
    return texts.nothing;
  }
  if (typeof value === "boolean") {
    return value ? texts.yes : texts.no;
  }
  if (typeof value === "number") {
    return String(field === "position" ? value + 1 : value);
  }
  if (typeof value === "string") {
    return textOf(field, value, names);
  }
  return partsText(field, value, names);
}

function textOf(field: string, value: string, names: Names): string {
  if (field.endsWith("_id")) {
    return names[value] ?? texts.aDeletedOne;
  }
  if (quotedFields.has(field)) {
    return `"${shortened(value, longestValue)}"`;
  }
  if (field === "dialect") {
    return messages.dialectNames[value as Dialect] ?? value;
  }
  if (field === "kind" && value.includes("_to_")) {
    return kindLabel(value as RelationshipKind);
  }
  const isWord = field === "on_delete" || field === "on_update" || field.startsWith(settingPrefix);
  return isWord ? inWords(value) : value;
}

/** The text of a value that has parts. */
function partsText(field: string, value: object, names: Names): string | null {
  const nameOf = (id: string) => names[id] ?? texts.aDeletedOne;
  switch (field) {
    case "type":
    case `${settingPrefix}default_column_type`:
      return formatColumnType(value as ColumnType, new Map(Object.entries(names)));
    case "default":
      return defaultText(value as Default);
    case "cell":
      return "expression" in value ? String(value.expression) : null;
    case "values":
      return (value as EnumValue[]).map(({ name }) => name).join(", ") || texts.nothing;
    case "parts":
      return (value as IndexPart[])
        .map((part) => ("column_id" in part ? nameOf(part.column_id) : String(part.expression)))
        .join(", ");
    case "from":
    case "to": {
      const { table_id: tableId, column_ids: columnIds } = value as RelationshipEnd;
      return `${nameOf(tableId)}.${columnIds.map(nameOf).join(", ")}`;
    }
    default:
      return null;
  }
}

function defaultText(value: Default): string {
  if (value.kind === "null") {
    return "NULL";
  }
  return value.kind === "string" ? `'${value.value.replaceAll("'", "''")}'` : String(value.value);
}
