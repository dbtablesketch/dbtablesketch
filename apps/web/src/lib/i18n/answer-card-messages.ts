// The words on the cards of the assistant's answers (AI-04, AI-06.7, AI-07), loaded with the first of them.
import type { ChangedKind, SuggestionCounts } from "#lib/features/assistant/assistant-chat.ts";
import type { ChangeMark } from "#lib/features/canvas-ui/change-marks.ts";

const kindNames: Record<ChangedKind, [one: string, several: string]> = {
  schema: ["schema", "schemas"],
  table: ["table", "tables"],
  column: ["column", "columns"],
  index: ["index", "indexes"],
  check: ["check", "checks"],
  relationship: ["relationship", "relationships"],
  enum: ["enum", "enums"],
  group: ["group", "groups"],
  note: ["note", "notes"],
};
const markOrder: readonly ChangeMark[] = ["added", "changed", "removed"];

const counted = (count: number, [one, several]: [string, string]) =>
  `${count.toLocaleString("en")} ${count === 1 ? one : several}`;

export const answerCardMessages = {
  /** What a review found, a card each (AI-04.2). */
  findings: {
    heading: (count: number) => counted(count, ["finding", "findings"]),
    tables: "Tables",
    changes: "What it changes",
    loadingChanges: "Working out the changes...",
    showMoreChanges: (count: number) => `Show ${count.toLocaleString("en")} more`,
    noChange: "There is no change to apply for this one.",
    unknownTables: (names: readonly string[]) =>
      `This cannot be applied: the diagram has no table ${names.join(", ")}.`,
    changeDoesNotRun: "The change for this does not fit your diagram:",
    apply: "Apply",
    applyTitle: (title: string) => `Apply: ${title}`,
    /** While Apply is off: nobody applies what they did not see. */
    showAllToApply:
      "Show all of the changes to apply them here, or select this finding and use Review selected.",
    /** Beside the title. */
    done: "Done",
    isDone: "Your diagram has this change already.",
    unfit: "Does not fit",
    select: (title: string) => `Select: ${title}`,
    reviewSelected: "Review selected",
    selectFirst: "Select the findings to review together first.",
    doNotGoTogether: (first: string, second: string) =>
      `"${first}" and "${second}" do not go together. Nothing was applied. Select only one of them.`,
    doesNotGoWithOthers: (title: string) =>
      `"${title}" does not go together with the others you selected. Nothing was applied.`,
    doesNotFitAlone: (title: string, reason: string) =>
      `"${title}" does not fit your diagram any more. ${reason}`,
    dismiss: "Dismiss",
    dismissTitle: (title: string) => `Dismiss: ${title}`,
    showDismissed: (count: number) => `Show ${count.toLocaleString("en")} dismissed`,
  },

  /** The card that arranges tables, for the whole diagram or for some of it (AI-06.7). */
  arranging: {
    title: "Arrange tables",
    all: "Every table moves to a tidy layout by its relationships, groups stay together, and every line goes back to its automatic route. Locked tables stay where they are.",
    some: "These tables move to a tidy layout by their relationships, and their lines go back to their automatic route. Everything else stays where it is, and so do locked tables.",
    names: "What is arranged",
    group: (name: string) => `Group ${name}`,
    showMore: (count: number) => `Show ${count.toLocaleString("en")} more`,
    areGone: "The diagram does not have these tables any more.",
    run: "Arrange",
    runTitle: "Arrange tables",
    outcomes: {
      arranged: "The tables are arranged. Undo puts them back.",
      nothing_moves: "Nothing was moved, because locked tables stay where they are.",
      failed: "The tables could not be arranged. Try again.",
    },
  },

  /** The line of a suggestion (AI-07.1, AI-07.4). */
  suggestion: {
    /** What a suggestion does in one line, such as "3 tables added, 1 column changed, 2 layout changes". */
    counts: ({ changes, layoutChangeCount }: SuggestionCounts): string =>
      [
        ...markOrder.flatMap((mark) =>
          changes
            .filter((change) => change.mark === mark && change.count > 0)
            .map(({ kind, count }) => `${counted(count, kindNames[kind])} ${mark}`),
        ),
        ...(layoutChangeCount > 0
          ? [counted(layoutChangeCount, ["layout change", "layout changes"])]
          : []),
      ].join(", ") || "Nothing to change: the diagram has all of this already.",
    viewChanges: "View changes",
    /** Above the issues that a suggestion would add, and those it would solve (AI-05.3). */
    newIssues: (count: number) => `Adds ${counted(count, ["issue", "issues"])}`,
    solvedIssues: (count: number) => `Solves ${counted(count, ["issue", "issues"])}`,
    undoAll: "Undo all",
    applied: "Applied",
    undone: "Undone",
  },
};
