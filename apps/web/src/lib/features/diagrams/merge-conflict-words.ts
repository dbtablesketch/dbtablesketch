// The conflicts of `merge.review` in words for the merge dialog (PG-19.3). The core names objects by id
// and gives values as the file has them, so an enum, a group, a schema or the ends of a line are looked up
// in the document that has them, and values read as they do in compare mode's list.
import type {
  Default,
  Diagram,
  EnumValue,
  IndexPart,
  MergeChange,
  MergeConflict as ReviewedConflict,
  Records,
  ReferentialAction,
  RelationshipEnd,
  RelationshipKind,
} from "@dbtablesketch/core-protocol";
import { currentFormatVersion, readDiagramFile } from "@dbtablesketch/file-format";

import { kindLabel } from "#lib/features/canvas-ui/line-label.ts";
import {
  defaultText,
  excerptsOf,
  fieldLabel,
  SideNames,
  unknownValueText,
  wholeSideText,
} from "#lib/features/version-history/compare/change-words.ts";
import { compareListMessages as words } from "#lib/i18n/compare-list-messages.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import { mergeMessages as labels } from "#lib/i18n/merge-messages.ts";
import { nextTask } from "#lib/state/next-task.ts";

import type { MergeConflict, MergeSide } from "./merge-view.ts";

type ObjectKind = ReviewedConflict["kind"];
type ColumnType = Parameters<SideNames["typeText"]>[0];

/** The files of a merge, as `merge.review` was given them, and the open diagram's. */
export type MergedFiles = Record<"base" | MergeSide, ArrayBuffer>;

type Document = { diagram: Diagram; names: SideNames };
type Documents = Record<"base" | MergeSide, Document>;

/** The fields whose name in the file is not how a person reads it. */
const fieldNames: Readonly<Record<string, string>> = {
  ...labels.settings,
  auto_increment: words.fields.autoIncrement,
  content: words.fields.text,
  from: words.fields.foreignKey,
  group_id: words.fields.group,
  method: words.fields.indexMethod,
  nullable: words.fields.nullable,
  on_delete: words.fields.onDelete,
  on_update: words.fields.onUpdate,
  parts: words.fields.indexParts,
  primary_key: words.fields.primaryKey,
  records: words.fields.sampleData,
  schema_id: words.fields.schema,
  to: words.fields.references,
};

const kindsInTables: readonly ObjectKind[] = ["column", "index", "check", "relationship"];
const changeKinds = ["added", "changed", "removed"] as const;
const otherSideOf = (side: MergeSide): MergeSide => (side === "mine" ? "other" : "mine");
const settingsPrefix = "settings.";

/** What the dialog shows of each conflict, in the review's order. */
export async function describeConflicts(
  conflicts: readonly ReviewedConflict[],
  files: MergedFiles,
): Promise<MergeConflict[]> {
  const documents: Documents = {
    base: await readDocument(files.base),
    mine: await readDocument(files.mine),
    other: await readDocument(files.other),
  };
  await nextTask();
  return conflicts.map((conflict) => describeConflict(conflict, documents));
}

/**
 * Each file in a task of its own, since a large one takes a good part of a frame (PG-19.9). The core has
 * read all three by now, so only a file of an older format goes through the reader, which upgrades it.
 */
async function readDocument(bytes: ArrayBuffer): Promise<Document> {
  await nextTask();
  const document = JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
  if (document.format_version === currentFormatVersion) {
    return { diagram: document, names: new SideNames(document) };
  }
  const read = readDiagramFile(bytes);
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  return { diagram: read.diagram, names: new SideNames(read.diagram) };
}

function describeConflict(conflict: ReviewedConflict, documents: Documents): MergeConflict {
  const { key, kind, field, deleted_by: deletedBy, also } = conflict;
  const basics = {
    key,
    kindName: labels.kinds[kind][0],
    objectName: objectNameOf(conflict, documents),
  };
  if (deletedBy !== null) {
    const keeper = otherSideOf(deletedBy);
    const inTheObject = (change: MergeChange) => change.kind === kind && change.id === conflict.id;
    const made = also.filter((change) => change.by === keeper && !inTheObject(change));
    return {
      type: "delete",
      ...basics,
      deletedBy,
      whatChanged: whatChangedText(conflict, made, also.find(inTheObject)),
      changedNames: made.map((change) => changeName(change, documents)),
      goesWith: also
        .filter((change) => change.by === deletedBy && !inTheObject(change))
        .map((change) => changeObjectText(change, documents)),
    };
  }
  if (field !== null) {
    const [mine, other] = excerptsOfSides(
      valueText(conflict, field, conflict.mine, documents.mine),
      valueText(conflict, field, conflict.other, documents.other),
      field,
    );
    return {
      type: "field",
      ...basics,
      fieldName:
        conflict.row === null
          ? fieldNameOf(field, conflict, documents)
          : labels.cell(conflict.row + 1),
      before: excerptsOfSides(
        valueText(conflict, field, conflict.before, documents.base),
        "",
        field,
      )[0],
      mine,
      other,
      goesWith: also.map((change) => changeObjectText(change, documents)),
    };
  }
  const changesBy = (side: MergeSide): string =>
    also
      .filter((change) => change.by === side)
      .map((change) => changeText(change, documents))
      .join(", ") || labels.nothing;
  return {
    type: "rule",
    ...basics,
    reason: conflict.rule === "multiple_primary_keys" ? labels.twoPrimaryKeys : labels.brokenRule,
    mine: changesBy("mine"),
    other: changesBy("other"),
  };
}

// --- Names ---

function objectNameOf(conflict: ReviewedConflict, documents: Documents): string {
  const name = nameOf(conflict.kind, conflict.id, conflict.name, documents);
  return conflict.table_name === null ? name : `${conflict.table_name}.${name}`;
}

/** What an object is called, where the review has no name for it too, such as a line without one. */
function nameOf(
  kind: ObjectKind,
  objectId: string,
  knownName: string | null,
  documents: Documents,
): string {
  if (kind !== "diagram" && kind !== "schema" && (knownName === null || kind === "note")) {
    for (const { diagram, names } of [documents.mine, documents.other, documents.base]) {
      const tableId = tableIdOf(diagram, objectId);
      const text = wholeSideText({ kind, id: objectId, table_id: tableId }, names);
      if (text !== null) {
        return text.name;
      }
    }
  }
  return knownName ?? editorMessages.versionHistory.compare.unnamed;
}

/** The table that has the column, index or check. */
function tableIdOf(diagram: Diagram, objectId: string): string | undefined {
  const hasId = (object: { id: string }) => object.id === objectId;
  return diagram.schema.tables.find(
    ({ columns, indexes, checks }) =>
      columns.some((column) => hasId(column) || column.checks.some(hasId)) ||
      indexes.some(hasId) ||
      checks.some(hasId),
  )?.id;
}

const changeName = ({ kind, id, name }: MergeChange, documents: Documents): string =>
  nameOf(kind, id, name, documents);

/** `table posts`. */
const changeObjectText = (change: MergeChange, documents: Documents): string =>
  `${labels.kinds[change.kind][0].toLowerCase()} ${changeName(change, documents)}`;

/** `new column code`, `column email: primary key`. */
function changeText(change: MergeChange, documents: Documents): string {
  return labels.changes[change.change](
    changeObjectText(change, documents),
    change.fields.map(plainFieldName).join(", "),
  );
}

/** A field's name without its object, as it is in a list. */
const plainFieldName = (field: string): string =>
  fieldNames[withoutPrefix(field)] ?? fieldLabel(field);

const withoutPrefix = (field: string): string =>
  field.startsWith(settingsPrefix) ? field.slice(settingsPrefix.length) : field;

function fieldNameOf(field: string, { id }: ReviewedConflict, documents: Documents): string {
  if (field === "from_optional" || field === "to_optional") {
    const { diagram, names } = documents.mine;
    const line = diagram.schema.relationships.find((relationship) => relationship.id === id);
    if (line) {
      const end = field === "from_optional" ? line.from : line.to;
      return words.endOptional(names.tableName(end.table_id));
    }
  }
  return plainFieldName(field);
}

/** "2 new columns in it, and changed its comment", for the side that kept a deleted object. */
function whatChangedText(
  { kind }: ReviewedConflict,
  made: readonly MergeChange[],
  ownChange: MergeChange | undefined,
): string {
  const isIn = (change: MergeChange) => kind === "table" && kindsInTables.includes(change.kind);
  const inIt = made.filter(isIn);
  const needingIt = made.filter((change) => !isIn(change));
  const texts: string[] = [];
  if (inIt.length > 0) {
    texts.push(labels.inIt(countsText(inIt)));
  }
  if (needingIt.length > 0) {
    texts.push(labels.needingIt(countsText(needingIt), needingIt.length));
  }
  if (ownChange && ownChange.fields.length > 0) {
    texts.push(labels.changedItself(ownChange.fields.map(plainFieldName).join(", ")));
  }
  return texts.length > 0 ? texts.join(", and ") : labels.nothing;
}

/** `2 new columns, 1 changed index`. */
function countsText(changes: readonly MergeChange[]): string {
  const texts: string[] = [];
  for (const changeKind of changeKinds) {
    for (const [kind, [kindName, kindNamePlural]] of Object.entries(labels.kinds)) {
      const count = changes.filter(
        (change) => change.change === changeKind && change.kind === kind,
      ).length;
      if (count > 0) {
        const name = count === 1 ? kindName.toLowerCase() : kindNamePlural;
        texts.push(labels.counts[changeKind](count, name));
      }
    }
  }
  return texts.join(", ");
}

// --- Values ---

/** A whole table of sample data is cut around where the two sides differ; other values are shown whole. */
function excerptsOfSides(mine: string, other: string, field: string): [string, string] {
  return field === "records" ? excerptsOf(mine, other) : [mine, other];
}

function valueText(
  { kind, row, id }: ReviewedConflict,
  field: string,
  value: unknown,
  { diagram, names }: Document,
): string {
  if (row !== null) {
    return value === null ? "NULL" : unknownValueText(value);
  }
  switch (`${kind}.${field}`) {
    case "column.type":
    case `diagram.${settingsPrefix}default_column_type`:
      return names.typeText(value as ColumnType);
    case "column.default":
      return defaultText(value as Default | null);
    case "column.identity": {
      const identity = value as { seed: number; increment: number } | null;
      return identity === null ? words.none : words.identity(identity.seed, identity.increment);
    }
    case "table.records": {
      const records = value as Records | null;
      return records === null ? words.none : recordsText(records);
    }
    case "index.kind":
      return words.indexKinds[value as keyof typeof words.indexKinds];
    case "index.parts":
      return names.indexParts(tableIdOf(diagram, id) ?? "", value as IndexPart[]);
    case "relationship.kind":
      return kindLabel(value as RelationshipKind);
    case "relationship.from":
    case "relationship.to":
      return names.end(value as RelationshipEnd);
    case "relationship.on_delete":
    case "relationship.on_update":
      return value === null
        ? messages.referentialDefault
        : messages.referentialActions[value as ReferentialAction];
    case "enum.values":
      return (value as EnumValue[]).map(enumValueText).join(", ") || words.none;
    case "diagram.dialect":
      return messages.dialectNames[value as Diagram["dialect"]];
    case `diagram.${settingsPrefix}autosave_seconds`:
      return value === null ? words.none : labels.seconds(value as number);
  }
  if (field === "group_id") {
    return names.groupName(value as string | null);
  }
  if (field === "schema_id") {
    return names.schemaName(value as string | null);
  }
  // A setting's choice is a word of the file format ("in_column").
  return field.startsWith(settingsPrefix) && typeof value === "string"
    ? fieldLabel(value)
    : unknownValueText(value);
}

const enumValueText = ({ name, comment }: EnumValue): string =>
  comment === "" ? name : `${name} (${comment})`;

/** `2 rows: 1, ada@example.com; 2, grace@example.com`. */
function recordsText({ rows }: Records): string {
  const rowsText = rows.map((row) => row.map(unknownValueText).join(", ")).join("; ");
  return `${words.rowCount(rows.length)}: ${rowsText}`;
}
