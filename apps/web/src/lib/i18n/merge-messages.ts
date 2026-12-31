// The words of the merge dialog (PG-19.3), loaded with it only. The message after a merge and the
// reasons why there is none are in `messages.fileChanged`.
export const mergeMessages = {
  title: "Merge changes",
  description: (fileName: string, conflictCount: number) =>
    `${fileName} was changed outside this tab. ${
      conflictCount === 1
        ? "One change there does not go together with yours"
        : `${conflictCount} changes there do not go together with yours`
    }. Choose which to keep. Nothing is saved until you click Merge.`,
  mergedAnyway: (count: number) =>
    count === 1
      ? "1 other change from the file is merged without a question."
      : `${count} other changes from the file are merged without a question.`,
  conflicts: "Changes to choose from",
  mineForAll: "Mine for all",
  theirsForAll: "Theirs for all",
  theirsChosen: (chosenCount: number, conflictCount: number) =>
    `Theirs chosen for ${chosenCount} of ${conflictCount}`,

  before: "Before",
  mine: "Mine",
  theirs: "Theirs",

  youDeleted: (objectText: string, changesInIt: string) =>
    `You deleted the ${objectText}. The file has ${changesInIt} in it.`,
  theyDeleted: (objectText: string, changesInIt: string) =>
    `The file no longer has the ${objectText}. You have ${changesInIt} in it.`,
  keepDeleted: "Keep it deleted",
  takeTheirs: "Take theirs",
  keepMine: "Keep mine",
  deleteToo: "Delete it too",

  oneVersionWhole: "Or keep one version whole:",
  cancel: "Cancel",
  merge: "Merge",
};
