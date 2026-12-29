// What the tools for an agent in the browser answer (MC-08), loaded with them only. An agent reads
// these, so each one says what to do next.
export const agentToolMessages = {
  toolGone:
    "The page or the diagram that offered this tool is no longer open, and nothing was done. List the tools of the page again and call one of those.",
  toolFailed: (reason: string) =>
    `The tool stopped: ${reason} Look at the page before you call it again.`,
};
