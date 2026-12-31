// The words of the review of changes before they are applied (PR-03, AI-08), loaded with it only.
// What it shares with compare mode's list is in `compare-list-messages.ts`.
import type { RequestResult } from "@dbtablesketch/core-protocol";

type LayoutChangeKind = RequestResult<"patch.review">["layout_changes"][number]["change"];

export const changeReviewMessages = {
  bar: "Review changes",
  /** A list of what the changes do, beside the canvas. */
  list: "List of changes",
  loading: "Working out the changes...",
  failed: "The changes could not be shown.",
  notApplicable: "The changes cannot be applied.",
  layoutChangeCount: (count: number) =>
    `and ${count} ${count === 1 ? "layout change" : "layout changes"}`,
  showLayoutChanges: "Show layout changes",
  /** Leaves only what changes, and the tables that its lines end at, on the canvas (PR-03.3). */
  hideUnchanged: "Hide unchanged",
  /** A change whose old value is another one than when the changes were written (PR-05.3). */
  editedSince: "Edited since",
  editedSinceNote: "Edited since: some of these values were changed after this was sent.",
  /** The value then and now; the line below it has the value now and the proposed one. */
  sinceSent: (changeLine: string) => `Since it was sent, ${changeLine}`,
  /** Above the list of changes that do not run (PR-05.2). */
  asSent: "The diagram is shown as it is now. These are the changes as they were sent.",
  /** Of a new table, which no other row says. */
  sampleRowCount: (count: number) => `${count} sample ${count === 1 ? "row" : "rows"}`,
  nothingToApply: "There is nothing to apply: the diagram has all of this already.",
  apply: "Apply",
  applying: "Applying...",
  close: "Close",
  sections: {
    schemas: "Schemas",
    layout: "Layout",
    newIssues: "New issues",
    solvedIssues: "Solved issues",
  },
  schema: "Schema",
  schemaText: (schemaName: string) => `Schema ${schemaName}`,
  error: "Error",
  warning: "Warning",
  /** What a step to a layout change says: "Table orders, moved". */
  layoutChange: (objectText: string, change: string) => `${objectText}, ${change}`,
  layoutChanges: {
    position: "moved",
    size: "another size",
    color: "another color",
    font_size: "another text size",
    collapsed: "collapsed or expanded",
    locked: "locked or unlocked",
    line: "line drawn another way",
    order: "in another place of the order",
  } satisfies Record<LayoutChangeKind, string>,
  collapsed: "collapsed",
  expanded: "expanded",
  locked: "locked",
  unlocked: "unlocked",
};
