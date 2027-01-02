// What the start page says about work that was never saved (PG-08.11), loaded with it.
export const unsavedWorkMessages = {
  heading: "Not saved yet",
  hint: "This browser kept your work. Open it and save it to keep it for good.",
  notSavedYet: "not saved yet",
  changedAgo: (when: string) => `changed ${when}`,
  discard: "Discard",
  discardNamed: (diagramName: string) => `Discard ${diagramName}`,
  discardTitle: (diagramName: string) => `Discard "${diagramName}"?`,
  discardDescription:
    "It was never saved, so this browser has the only copy. This cannot be undone. Files on your computer are not touched.",
  cancel: "Cancel",
  discarded: (diagramName: string) => `Discarded "${diagramName}"`,
  notDiscarded: "The work could not be discarded",
};
