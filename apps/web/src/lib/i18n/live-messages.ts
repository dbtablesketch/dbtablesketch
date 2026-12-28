// The words of live editing on a server (RT-01 to RT-07).
export const liveMessages = {
  /** Under Autosave in Diagram settings while the diagram is live (RT-07.2). */
  autosaveWhileLive: "Changes are saved as you make them.",
  changeTooLarge: "This change is larger than this server takes.",
  /** Who made a change, when their account is gone and when they gave no name. */
  deletedAccount: "Deleted account",
  somebody: "Somebody",
  /** Somebody else deleted what the person had open or held (RT-01.8). */
  deletedByOthers: {
    one: (person: string, kind: "table" | "column" | "relationship" | "group" | "note") =>
      `${person} deleted this ${kind}.`,
    several: (person: string, count: number) =>
      `${person} deleted ${count} of the objects you had selected.`,
    typed: (text: string) => `You were typing: ${text}`,
    copyTyped: "Copy text",
    typedCopied: "Text copied",
    typedNotCopied: "The text could not be copied",
  },
};
