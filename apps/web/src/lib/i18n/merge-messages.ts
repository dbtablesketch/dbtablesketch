// The words of the merge dialog (PG-19.3), loaded with it only. The message after a merge and the
// reasons why there is none are in `messages.fileChanged`.
import type { MergeConflict } from "@dbtablesketch/core-protocol";

type ChangedPlace = "file" | "other_tab";
const theOtherSide: Record<ChangedPlace, string> = {
  file: "The file",
  other_tab: "The other tab",
};

type MergeObjectKind = MergeConflict["kind"];
/** One of them, as it is above its name, and several of them in a sentence. */
type KindNames = readonly [one: string, several: string];

export const mergeMessages = {
  title: "Merge changes",
  description: (fileName: string, conflictCount: number, place: ChangedPlace) =>
    `${place === "file" ? `${fileName} was changed outside this tab` : "Another tab saved changes to this diagram"}. ${
      conflictCount === 1
        ? "One change there does not go together with yours"
        : `${conflictCount} changes there do not go together with yours`
    }. Choose which to keep. Nothing is saved until you click Merge.`,
  mergedAnyway: (count: number, place: ChangedPlace) => {
    const from = theOtherSide[place].toLowerCase();
    return count === 1
      ? `1 other change from ${from} is merged without a question.`
      : `${count} other changes from ${from} are merged without a question.`;
  },
  otherTextLeftOut: (place: ChangedPlace) =>
    `Both sides changed the code. Yours stays, with the merged changes written into it. Comments added only in the code of ${theOtherSide[place].toLowerCase()} are not taken over.`,
  conflicts: "Changes to choose from",
  mineForAll: "Mine for all",
  theirsForAll: "Theirs for all",
  theirsChosen: (chosenCount: number, conflictCount: number) =>
    `Theirs chosen for ${chosenCount} of ${conflictCount}`,

  before: "Before",
  mine: "Mine",
  theirs: "Theirs",

  youDeleted: (objectText: string, whatChanged: string, place: ChangedPlace) =>
    `You deleted the ${objectText}. ${theOtherSide[place]} has ${whatChanged}.`,
  theyDeleted: (objectText: string, whatChanged: string, place: ChangedPlace) =>
    `${theOtherSide[place]} no longer has the ${objectText}. You have ${whatChanged}.`,
  /** What a side did, after "The file has" or "You have". */
  inIt: (countsText: string) => `${countsText} in it`,
  needingIt: (countsText: string, count: number) =>
    `${countsText} that ${count === 1 ? "needs" : "need"} it`,
  changedItself: (fieldNames: string) => `changed its ${fieldNames}`,
  counts: {
    added: (count: number, kindName: string) => `${count} new ${kindName}`,
    changed: (count: number, kindName: string) => `${count} changed ${kindName}`,
    removed: (count: number, kindName: string) => `${count} deleted ${kindName}`,
  },
  kinds: {
    diagram: ["Diagram", "diagrams"],
    schema: ["Schema", "schemas"],
    enum: ["Enum", "enums"],
    table: ["Table", "tables"],
    column: ["Column", "columns"],
    index: ["Index", "indexes"],
    check: ["Check", "checks"],
    relationship: ["Relationship", "relationships"],
    group: ["Group", "groups"],
    note: ["Note", "notes"],
  } satisfies Record<string, KindNames> as Record<MergeObjectKind, KindNames>,
  /** One change by name, where both sides' changes are in one conflict. */
  changes: {
    added: (objectText: string) => `new ${objectText}`,
    changed: (objectText: string, fieldNames: string) => `${objectText}: ${fieldNames}`,
    removed: (objectText: string) => `deleted ${objectText}`,
  },
  goesWith: (objectTexts: string) => `The choice is also about: ${objectTexts}`,
  nothing: "no change",
  twoPrimaryKeys: "Both together would give the table two primary keys.",
  brokenRule: "Both together would break a rule of the diagram.",
  cell: (rowNumber: number) => `sample data, row ${rowNumber}`,
  seconds: (count: number) => `${count} seconds`,
  settings: {
    default_table_color: "default table color",
    default_column_type: "default column type",
    comments_collapsed: "table comments collapsed",
    autosave_seconds: "autosave",
    relationship_style: "relationship style",
    code_relationships: "place of relationships in the code",
    locked: "lock",
  } as Record<string, string>,
  keepDeleted: "Keep it deleted",
  takeTheirs: "Take theirs",
  keepMine: "Keep mine",
  deleteToo: "Delete it too",

  oneVersionWhole: "Or keep one version whole:",
  cancel: "Cancel",
  merge: "Merge",
};
