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
