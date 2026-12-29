// What the editor says around the review of changes (AI-07, AI-08) while the review itself may not
// be there: its own words are in change-review-messages.ts, loaded with it only.
export const changeReviewStateMessages = {
  /** PR-03.6, without a word about where the changes come from. */
  diagramChanged:
    "The diagram has changed. These are the changes made to the diagram as it is now.",
  alreadyOpen: "Other changes are being reviewed. Apply or close them first.",
  covered: "Go back to the diagram first: something else is open over it.",
  closedByReopening: "The review was closed, because the diagram was opened again.",
  closedByTakeOver: "The review was closed, because the diagram is now edited in another tab.",
  loadFailed: "The changes could not be shown.",
  /** An operation that does not run (PR-05.2), by its place from 1. */
  doesNotFit: (place: number, reason: string) => `Change ${place} cannot be made: ${reason}`,
};
