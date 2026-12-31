// The words on the cards of the assistant's answers (AI-04, AI-06.7), loaded with the first of them.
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
};
