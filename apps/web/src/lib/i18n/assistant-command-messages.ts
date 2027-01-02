// The words of what opens the assistant's panel, loaded with the editor on a server. Those of the panel
// itself are in `assistant-messages.ts` and come with it.
export const assistantCommandMessages = {
  tab: "AI",
  assistant: "Assistant",
  ask: "Ask the assistant",
  askLine: "Ask about this diagram, or say what to add or change.",
  /** Where there is no assistant yet and a key of one's own would bring one (AI-13.6). */
  useOwnKey: "Use your own AI key",
  useOwnKeyLine: "Set a key that you pay for, and ask an assistant about your diagrams.",
  /** The four things people ask first (AI-02). */
  quickActions: {
    group: "Quick actions",
    labels: {
      generate: "Generate schema",
      review: "Review schema",
      explain: "Explain schema",
      add: "Add tables",
    },
    labelsForTables: {
      review: (count: number) => `Review ${count === 1 ? "1 table" : `${count} tables`}`,
      explain: (count: number) => `Explain ${count === 1 ? "1 table" : `${count} tables`}`,
    },
    lines: {
      generate: "Say what your app does and get its tables.",
      review: "Find what is wrong, missing or risky.",
      explain: "Read what it is for and how it fits together.",
      add: "Say what the diagram should have too.",
    },
    /** In the command palette, where Add tables would stand beside Add table. */
    withAssistant: (label: string) => `${label} with the assistant`,
    noTables: "The diagram has no tables yet.",
  },
  loading: "Loading the assistant...",
  notLoaded: "The assistant could not be loaded.",
  tryAgain: "Try again",
};
