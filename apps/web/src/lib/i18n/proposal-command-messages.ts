// The words of what opens the Proposals panel. Those of the panel itself are in `proposal-messages.ts`
// and come with it.
export const proposalCommandMessages = {
  proposals: "Proposals",
  /** What the number on the tab counts, for a screen reader. */
  open: "open",
  loading: "Loading proposals...",
  notLoaded: "The proposals could not be loaded.",
  tryAgain: "Try again",
};

/** What is said about a request that failed without words of the server. */
export const proposalRequestMessages = {
  unreachable: "The server could not be reached.",
  unexpectedAnswer: "The server gave an unexpected answer.",
};
