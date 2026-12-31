/**
 * Thrown by `ReviewRequest.applyReviewed` when the diagram is another one by now than the one that was
 * reviewed: nothing was applied, and the review looks at it again (PR-05.4).
 */
export class ReviewOutdatedError extends Error {
  override name = "ReviewOutdatedError";
}
