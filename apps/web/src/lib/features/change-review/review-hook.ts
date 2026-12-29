// Lets the browser tests hand a patch to the editor as any code in it can. Only builds with the
// design preview have it, which the stable channel leaves out.
import type { ChangeReviewState } from "./change-review-state.svelte.ts";

declare global {
  interface Window {
    reviewChanges?: ChangeReviewState["show"];
  }
}

/** Offers the review on the page until the returned function is called. */
export const offerReviewHook = __HAS_DESIGN_PREVIEW__
  ? (show: ChangeReviewState["show"]): (() => void) => {
      window.reviewChanges = show;
      return () => {
        if (window.reviewChanges === show) {
          delete window.reviewChanges;
        }
      };
    }
  : null;
