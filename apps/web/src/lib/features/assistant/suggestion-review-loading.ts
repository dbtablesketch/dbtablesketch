// The review of suggestions, loaded with the first question: nothing is reviewed in a chat without one.
// While it cannot be loaded, each of its calls fails as it does without an answer of the core.
import type { SuggestionPorts, SuggestionReviewPorts } from "./suggestion-review.ts";

export function suggestionReviewLoadedLater(ports: SuggestionReviewPorts): SuggestionPorts {
  let created: SuggestionPorts | null = null;
  const review = async () => {
    const { createSuggestionReview } = await import("./suggestion-review.ts");
    // One for all calls, since it remembers its last counts.
    return (created ??= createSuggestionReview(ports));
  };
  return {
    readNames: async () => (await review()).readNames(),
    reviewChanges: async (changes) => (await review()).reviewChanges(changes),
    checkFinding: async (changes, isListed) => (await review()).checkFinding(changes, isListed),
    runChanges: async (changes) => (await review()).runChanges(changes),
    applyListed: async (listed) => (await review()).applyListed(listed),
    showChanges: async (changes, signal) => (await review()).showChanges(changes, signal),
  };
}
