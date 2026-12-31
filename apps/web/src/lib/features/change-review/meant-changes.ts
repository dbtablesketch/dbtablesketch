// What the review shows of changes that do not run on the diagram any more (PR-05.2): the diagram as
// it is, and the list of an earlier review of the same changes, which says what was meant. An object of
// that list may be gone, or may never have been there, so its name is the one it had then.
import type { RequestPayload } from "@dbtablesketch/core-protocol";

import type { ChangeMark } from "#lib/features/canvas-ui/change-marks.ts";
import { createChangeWords } from "#lib/features/version-history/compare/change-words.ts";
import type { DifferentObject } from "#lib/features/version-history/compare/compare-marks.ts";
import { compareListMessages as listLabels } from "#lib/i18n/compare-list-messages.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import {
  reviewedChanges,
  type ReviewEntryRow,
  type ReviewedChanges,
  type ReviewRow,
} from "./reviewed-changes.ts";

export type ListedChanges = NonNullable<RequestPayload<"patch.review">["first_changes"]>;

export type ChangesThatDoNotFit = {
  /** The diagram as it is, as a file. */
  base: ArrayBuffer;
  listed: ListedChanges;
};

const marks = ["added", "changed", "removed"] as const satisfies readonly ChangeMark[];
const otherSections = [
  ["enums", "enum"],
  ["groups", "group"],
  ["notes", "note"],
] as const;
const noIssues = { errors: [], warnings: [] };
const nothing: ReadonlySet<string> = new Set();

type MeantChange = { object: DifferentObject; mark: ChangeMark };

export async function meantChanges({
  base,
  listed,
}: ChangesThatDoNotFit): Promise<ReviewedChanges> {
  // The diagram against itself, with the rows of named schemas, which hold their own names.
  const asItIs = await reviewedChanges({
    base,
    answer: {
      bytes: base,
      added: [],
      changed: [],
      removed: [],
      schemas: listed.schemas,
      layout_changes: [],
      edited_since: [],
      digest: "",
      new_issues: noIssues,
      solved_issues: noIssues,
      ops: [],
    },
  });
  const { comparison } = asItIs;
  const words = createChangeWords(comparison);
  const compareWords = editorMessages.versionHistory.compare;
  const { relationships } = comparison.document.schema;

  const all = marks.flatMap((mark) =>
    listed[mark].map((object): MeantChange => ({ object, mark })),
  );
  const tables = new Map(
    all.filter(({ object }) => object.kind === "table").map((change) => [change.object.id, change]),
  );
  /** A table that is listed only for what changes in it is no change itself. */
  const isCounted = ({ object, mark }: MeantChange) =>
    mark === "changed"
      ? !("changes" in object) || (object.changes as unknown[]).length > 0
      : tables.get(object.table_id ?? "")?.mark !== mark;
  const counted = all.filter(isCounted);

  const nameOf = (object: DifferentObject): string =>
    (object.name || words.sideText(object, "base")?.name) ?? compareWords.unnamed;
  const tableName = (tableId: string | undefined): string =>
    tableId === undefined
      ? ""
      : nameOf(tables.get(tableId)?.object ?? { kind: "table", id: tableId, name: null });

  function rowOf({ object, mark }: MeantChange, isInTable: boolean, isStep = true): ReviewEntryRow {
    const { kind } = object;
    const name = nameOf(object);
    return {
      type: "meant",
      key: JSON.stringify([kind, object.table_id ?? "", object.id]),
      mark: isStep ? mark : null,
      isInTable,
      isStep,
      text: {
        kind: listLabels.kinds[kind],
        name,
        detail: "",
        lines: mark === "changed" ? words.meantLines(object) : [],
        sinceLines: [],
        sentence: compareWords.change(
          compareWords.objects[kind](name, tableName(object.table_id)),
          mark,
        ),
        place: comparison.placeOf({ object, mark: "changed" }),
      },
    };
  }

  // A relationship stands below the table with its foreign key while the diagram has it.
  const tableIdOf = ({ object }: MeantChange): string | undefined =>
    object.kind === "relationship"
      ? relationships.find((line) => line.id === object.id)?.from.table_id
      : object.table_id;
  const changesInTable = new Map<string, MeantChange[]>();
  const looseLines: MeantChange[] = [];
  for (const change of counted) {
    const tableId = tableIdOf(change);
    if (tableId !== undefined) {
      changesInTable.set(tableId, [...(changesInTable.get(tableId) ?? []), change]);
    } else if (change.object.kind === "relationship") {
      looseLines.push(change);
    }
  }
  const tableIds = new Set([
    ...counted.filter(({ object }) => object.kind === "table").map(({ object }) => object.id),
    ...changesInTable.keys(),
  ]);
  const tableRows = [...tableIds].flatMap((tableId): ReviewRow[] => {
    const table = tables.get(tableId) ?? {
      object: { kind: "table" as const, id: tableId, name: null },
      mark: "changed" as const,
    };
    return [
      rowOf(table, false, tables.has(tableId) && isCounted(table)),
      ...(changesInTable.get(tableId) ?? []).map((change) => rowOf(change, true)),
    ];
  });

  const section = (
    name: "tables" | "enums" | "groups" | "notes",
    rows: ReviewRow[],
  ): ReviewRow[] =>
    rows.length > 0 ? [{ type: "heading", key: `heading-${name}`, section: name }, ...rows] : [];
  const rows: ReviewRow[] = [
    ...asItIs.rows(false),
    ...section("tables", [...tableRows, ...looseLines.map((line) => rowOf(line, false))]),
    ...otherSections.flatMap(([name, kind]) =>
      section(
        name,
        counted.filter(({ object }) => object.kind === kind).map((change) => rowOf(change, false)),
      ),
    ),
  ];
  const countOf = (mark: ChangeMark) =>
    asItIs.counts[mark] + counted.filter((change) => change.mark === mark).length;
  const counts = {
    added: countOf("added"),
    changed: countOf("changed"),
    removed: countOf("removed"),
  };

  return {
    ...asItIs,
    counts,
    isEmpty: counts.added + counts.changed + counts.removed === 0,
    unchangedIds: () => nothing,
    rows: () => rows,
  };
}
