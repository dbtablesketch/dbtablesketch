// What the review of a patch shows (PR-03.1, PR-03.2, PR-03.4), made of the diagram as it is and the
// core's `patch.review` answer: the document to draw with its marks, the counts, and the rows of the
// list. It is compare mode's comparison (VH-05, VH-08) with what only a review has: named schemas,
// layout changes and issues. Pure. A row holds no words: those are made for the drawn rows only.
import type { Diagram, RequestResult } from "@dbtablesketch/core-protocol";
import { putBackRemoved } from "@dbtablesketch/file-format/both-sides";
import { currentFormatVersion } from "@dbtablesketch/file-format/format";

import type { ChangeMark } from "#lib/features/canvas-ui/change-marks.ts";
import type { CanvasPlace } from "#lib/features/shell/read-only-canvas.svelte";
import {
  changeListRows,
  type ListSection,
  type ObjectRow,
} from "#lib/features/version-history/compare/change-list-rows.ts";
import { createChangeWords } from "#lib/features/version-history/compare/change-words.ts";
import {
  compareDocuments,
  compareSides,
  type Comparison,
  type DifferentObject,
} from "#lib/features/version-history/compare/compare-marks.ts";
import { changeReviewMessages as labels } from "#lib/i18n/change-review-messages.ts";
import { compareListMessages as listLabels } from "#lib/i18n/compare-list-messages.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { nextTask } from "#lib/state/next-task.ts";

import { lossesOf, type Loss } from "./change-effects.ts";

export type PatchReview = RequestResult<"patch.review">;

/** A patch as the core tried it on a diagram. */
export type ReviewedPatch = {
  /** The diagram it was tried on, as a file. */
  base: ArrayBuffer;
  answer: PatchReview;
};

type LayoutChange = PatchReview["layout_changes"][number];
type Issue = PatchReview["new_issues"]["errors"][number];
type NamedSchema = PatchReview["schemas"]["added"][number];
type FieldChange = PatchReview["schemas"]["changed"][number]["changes"][number];

export type ReviewSection = ListSection | keyof typeof labels.sections;

export type HeadingRow = { type: "heading"; key: string; section: ReviewSection };

type EntryRow = {
  key: string;
  /** Null for a table that only holds changes, for a layout change and for an issue. */
  mark: ChangeMark | null;
  /** Whether it is drawn below its table. */
  isInTable: boolean;
  /** Whether Previous and Next go to it: it is a change of its own. */
  isStep: boolean;
};

export type ReviewEntryRow = EntryRow &
  (
    | { type: "object"; row: ObjectRow }
    | { type: "schema"; schema: NamedSchema; changes: readonly FieldChange[] }
    | { type: "layout"; change: LayoutChange }
    | { type: "issue"; issue: Issue; severity: "error" | "warning" }
    /** One that was not made, since the changes do not run (`meant-changes.ts`). */
    | { type: "meant"; text: ReviewRowText }
  );

export type ReviewRow = HeadingRow | ReviewEntryRow;

/** What a drawn row says, and where its object is. */
export type ReviewRowText = {
  kind: string;
  name: string;
  detail: string;
  /** What changed in it, a line each, with the old and the new value. */
  lines: string[];
  /**
   * What somebody else changed of it after the changes were written, a line each with the value then
   * and now (PR-05.3); empty when nobody did.
   */
  sinceLines: string[];
  /** The whole change in a sentence, for the step's status. */
  sentence: string;
  /** With no object ids when it is nowhere on the canvas. */
  place: CanvasPlace;
};

export type ReviewedChanges = {
  comparison: Comparison;
  /**
   * `comparison.document` as the core wrote it, so that the page need not write it again; null when what
   * was removed is put back in it, or when the file has more than is drawn.
   */
  drawnFile: ArrayBuffer | null;
  /** The changes by mark, those of named schemas too. */
  counts: Record<ChangeMark, number>;
  layoutChangeCount: number;
  /** Whether applying would do nothing at all. */
  isEmpty: boolean;
  /** Whether a listed change is about a value that is another one since the changes were written. */
  isEditedSince: boolean;
  /**
   * The drawn objects that Hide unchanged leaves out (PR-03.3): what does not change, but for the
   * tables that the lines of a changed one end at, and those that a row leads to.
   */
  unchangedIds: () => ReadonlySet<string>;
  /** What is lost for good, by kind, with so many names of each at most (AI-05.2). */
  losses: (namesAtMost: number) => Loss[];
  rows: (areLayoutChangesShown: boolean) => ReviewRow[];
  textOf: (row: ReviewEntryRow) => ReviewRowText;
};

const marks = ["added", "changed", "removed"] as const satisfies readonly ChangeMark[];
const nowhere: CanvasPlace = { objectIds: [] };

const objectKey = ({ kind, id, table_id }: { kind: string; id: string; table_id?: string }) =>
  JSON.stringify([kind, table_id ?? "", id]);

/**
 * A document that the core of this page wrote just now. It is not checked as a file is, whose check alone
 * takes some 50 ms the first time.
 */
export function readOwnDocument(bytes: ArrayBuffer): Diagram {
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

/**
 * The comparison alone, for who only counts: the review's rows are not made. In several tasks, so that
 * thousands of tables never make the page wait (PR-03.7).
 */
export async function compareReviewedPatch({ base, answer }: ReviewedPatch): Promise<Comparison> {
  const baseDocument = readOwnDocument(base);
  await nextTask();
  const otherDocument = readOwnDocument(answer.bytes);
  await nextTask();
  if ([baseDocument, otherDocument].some((side) => side.format_version !== currentFormatVersion)) {
    // Read as files are, which brings an older one up to this version.
    return compareSides(base, answer.bytes, answer);
  }
  // The core writes nothing that this version does not know, and looking for it in both sides takes
  // several times as long.
  const bothSides = putBackRemoved(baseDocument, otherDocument, answer.removed);
  await nextTask();
  return compareDocuments(baseDocument, otherDocument, answer, bothSides);
}

/** In several tasks, as `compareReviewedPatch`. */
export async function reviewedChanges(reviewed: ReviewedPatch): Promise<ReviewedChanges> {
  const comparison = await compareReviewedPatch(reviewed);
  await nextTask();
  return changesOf(comparison, reviewed.answer);
}

function drawnFileOf({ other }: Comparison, { bytes, removed }: PatchReview): ArrayBuffer | null {
  const isDrawnAsWritten =
    removed.length === 0 &&
    other.dbml_text === null &&
    other.format_version === currentFormatVersion;
  return isDrawnAsWritten ? bytes : null;
}

function changesOf(comparison: Comparison, answer: PatchReview): ReviewedChanges {
  const { schemas, layout_changes: layoutChanges } = answer;
  const words = createChangeWords(comparison);
  const { document } = comparison;
  const editedObjects = new Map(answer.edited_since.map((object) => [objectKey(object), object]));
  /** Made when it is needed first: its words are about the diagram as it is alone. */
  let baseWords: ReturnType<typeof createChangeWords> | null = null;
  const tableIds = new Set(document.schema.tables.map((table) => table.id));
  const relationshipIds = new Set(document.schema.relationships.map((line) => line.id));

  const countOf = (mark: ChangeMark) => comparison.counts[mark] + schemas[mark].length;
  const counts = {
    added: countOf("added"),
    changed: countOf("changed"),
    removed: countOf("removed"),
  };

  // --- The rows ---

  const heading = (section: ReviewSection): HeadingRow => ({
    type: "heading",
    key: `heading-${section}`,
    section,
  });
  const underHeading = (section: ReviewSection, entries: ReviewEntryRow[]): ReviewRow[] =>
    entries.length > 0 ? [heading(section), ...entries] : [];

  const schemaRows = marks.flatMap((mark) =>
    schemas[mark].map((schema): ReviewEntryRow => ({
      type: "schema",
      key: JSON.stringify(["schema", schema.id]),
      mark,
      isInTable: false,
      isStep: true,
      schema,
      changes: "changes" in schema ? (schema.changes as FieldChange[]) : [],
    })),
  );
  const objectRows = changeListRows(comparison, false).map((row): ReviewRow =>
    row.type === "heading"
      ? heading(row.section)
      : {
          type: "object",
          // By what it is, not by its number, so another review of the patch has the same key.
          key: objectKey(row.object),
          mark: row.mark,
          isInTable: row.isInTable,
          isStep: row.changeIndex !== null,
          row,
        },
  );
  const layoutRows = layoutChanges.map((change): ReviewEntryRow => ({
    type: "layout",
    key: JSON.stringify(["layout", change.change, change.kind, change.table_id ?? "", change.id]),
    mark: null,
    isInTable: false,
    isStep: true,
    change,
  }));
  const issueRows = (section: "newIssues" | "solvedIssues"): ReviewEntryRow[] => {
    const { errors, warnings } = section === "newIssues" ? answer.new_issues : answer.solved_issues;
    const rowOf =
      (severity: "error" | "warning") =>
      (issue: Issue, position: number): ReviewEntryRow => ({
        type: "issue",
        key: `${section}-${severity}-${position}`,
        mark: null,
        isInTable: false,
        isStep: false,
        issue,
        severity,
      });
    return [...errors.map(rowOf("error")), ...warnings.map(rowOf("warning"))];
  };
  const changeRows = [...underHeading("schemas", schemaRows), ...objectRows];
  const issues = [
    ...underHeading("newIssues", issueRows("newIssues")),
    ...underHeading("solvedIssues", issueRows("solvedIssues")),
  ];

  // --- What a row says ---

  function textOf(entry: ReviewEntryRow): ReviewRowText {
    switch (entry.type) {
      case "object":
        return objectText(entry.row);
      case "schema":
        return schemaText(entry.schema, entry.mark ?? "changed", entry.changes);
      case "layout":
        return layoutText(entry.change);
      case "issue": {
        const kind = entry.severity === "error" ? labels.error : labels.warning;
        const { message } = entry.issue;
        return {
          kind,
          name: message,
          detail: "",
          lines: [],
          sinceLines: [],
          sentence: `${kind}: ${message}`,
          place: issuePlace(entry.issue),
        };
      }
      case "meant":
        return entry.text;
    }
  }

  function objectText({ object, mark, changeIndex }: ObjectRow): ReviewRowText {
    const change = changeIndex === null ? undefined : comparison.changes[changeIndex];
    const text = words.sideText(object, mark === "removed" ? "base" : "other");
    const kind = listLabels.kinds[object.kind];
    const name = text?.name ?? "";
    return {
      kind,
      name,
      detail: [text?.detail, mark === "added" && sampleRowsOf(object)].filter(Boolean).join(", "),
      lines: change?.mark === "changed" ? words.changeLines(change.object) : [],
      sinceLines: change?.mark === "changed" ? sinceLinesOf(change.object) : [],
      sentence: change ? comparison.describe(change) : `${kind} ${name}`,
      place: change ? comparison.placeOf(change) : { objectIds: [object.id] },
    };
  }

  /** A new table's sample rows, which no change lists: a person answers only for what they saw. */
  function sampleRowsOf({ kind, id }: ObjectRow["object"]): string {
    const table =
      kind === "table" ? comparison.other.schema.tables.find((other) => other.id === id) : null;
    const rowCount = table?.records?.rows.length ?? 0;
    return rowCount > 0 ? labels.sampleRowCount(rowCount) : "";
  }

  function sinceLinesOf(object: DifferentObject): string[] {
    const edited = editedObjects.get(objectKey(object));
    if (edited === undefined) {
      return [];
    }
    baseWords ??= createChangeWords({ base: comparison.base, other: comparison.base });
    const changes = edited.changes.map(({ field, before, now }) => ({ field, before, after: now }));
    return baseWords.changeLines({ ...object, changes } as DifferentObject).map(labels.sinceSent);
  }

  const schemaLines = (changes: readonly FieldChange[]): string[] =>
    changes.map(({ field, before, after }) =>
      field === "name"
        ? listLabels.renamed(String(before), String(after))
        : listLabels.fromTo(
            field,
            String(before) || listLabels.none,
            String(after) || listLabels.none,
          ),
    );

  function schemaText(
    schema: NamedSchema,
    mark: ChangeMark,
    changes: readonly FieldChange[],
  ): ReviewRowText {
    const table = document.schema.tables.find(({ schema_id }) => schema_id === schema.id);
    return {
      kind: labels.schema,
      name: schema.name,
      detail: "",
      lines: schemaLines(changes),
      sinceLines: schemaLines(
        (editedObjects.get(objectKey(schema))?.changes ?? []).map(({ field, before, now }) => ({
          field,
          before,
          after: now,
        })),
      ).map(labels.sinceSent),
      sentence: editorMessages.versionHistory.compare.change(labels.schemaText(schema.name), mark),
      place: table ? { objectIds: [table.id] } : nowhere,
    };
  }

  function layoutText(change: LayoutChange): ReviewRowText {
    const object: DifferentObject = {
      kind: change.kind,
      id: change.id,
      name: change.name,
      ...(change.table_id === undefined ? {} : { table_id: change.table_id }),
    };
    const kind = listLabels.kinds[change.kind];
    const name = words.sideText(object, "other")?.name ?? change.name ?? "";
    const changeWords = layoutChangeWords(change);
    return {
      kind,
      name,
      detail: "",
      lines: [changeWords],
      sinceLines: [],
      sentence: labels.layoutChange(`${kind} ${name}`, changeWords),
      place: comparison.placeOf({ object, mark: "changed" }),
    };
  }

  function layoutChangeWords({ kind, id, change }: LayoutChange): string {
    const { tables, groups } = comparison.other.layout;
    const tableLayout = kind === "table" ? tables[id] : undefined;
    const collapsible = kind === "group" ? groups[id] : tableLayout;
    if (collapsible && change === "collapsed") {
      return collapsible.collapsed ? labels.collapsed : labels.expanded;
    }
    if (tableLayout && change === "locked") {
      return tableLayout.locked ? labels.locked : labels.unlocked;
    }
    return labels.layoutChanges[change];
  }

  /** Where an issue is: its relationship, or its table with the column; it may be a removed one. */
  function issuePlace({ object_ids: objectIds }: Issue): CanvasPlace {
    const relationshipId = objectIds.find((id) => relationshipIds.has(id));
    if (relationshipId !== undefined) {
      return comparison.placeOf({
        object: { kind: "relationship", id: relationshipId, name: null },
        mark: "changed",
      });
    }
    const tableId = objectIds.find((id) => tableIds.has(id));
    if (tableId === undefined) {
      return nowhere;
    }
    const columnId = document.schema.tables
      .find((table) => table.id === tableId)
      ?.columns.find((column) => objectIds.includes(column.id))?.id;
    return { objectIds: [tableId], ...(columnId === undefined ? {} : { columnId }) };
  }

  // --- What Hide unchanged leaves out ---

  function unchangedIds(): ReadonlySet<string> {
    const { marks: drawnMarks } = comparison;
    const shownIds = new Set<string>([
      ...drawnMarks.table.keys(),
      ...drawnMarks.group.keys(),
      ...drawnMarks.note.keys(),
    ]);
    const { tables, relationships, groups, notes } = document.schema;
    const linesOfChanged = relationships.filter(
      ({ id, from, to }) =>
        drawnMarks.relationship.has(id) ||
        drawnMarks.table.has(from.table_id) ||
        drawnMarks.table.has(to.table_id),
    );
    for (const { id, from, to } of linesOfChanged) {
      shownIds.add(id).add(from.table_id).add(to.table_id);
    }
    const placesOfRows = [
      ...comparison.changes.map(comparison.placeOf),
      ...[...schemaRows, ...layoutRows].map((row) => textOf(row).place),
    ];
    for (const { objectIds, relationshipId } of placesOfRows) {
      for (const objectId of [...objectIds, ...(relationshipId ? [relationshipId] : [])]) {
        shownIds.add(objectId);
      }
    }
    return new Set(
      [...tables, ...relationships, ...groups, ...notes]
        .map(({ id }) => id)
        .filter((id) => !shownIds.has(id)),
    );
  }

  const changedKeys = [
    ...comparison.changes.filter(({ mark }) => mark === "changed").map(({ object }) => object),
    ...schemas.changed,
  ];

  return {
    comparison,
    drawnFile: drawnFileOf(comparison, answer),
    counts,
    isEditedSince: changedKeys.some((object) => editedObjects.has(objectKey(object))),
    unchangedIds,
    losses: (namesAtMost) => lossesOf(answer.removed, words, namesAtMost),
    layoutChangeCount: layoutChanges.length,
    isEmpty: counts.added + counts.changed + counts.removed + layoutChanges.length === 0,
    rows: (areLayoutChangesShown) => [
      ...changeRows,
      ...(areLayoutChangesShown ? underHeading("layout", layoutRows) : []),
      ...issues,
    ],
    textOf,
  };
}
