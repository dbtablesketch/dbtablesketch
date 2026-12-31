// The words of moving a diagram to another place (DM-06.4, DM-06.5, DS-06.7, PR-01.5), apart from `en.ts`
// since only a server has places.
/** "discussion", "4 discussions", or null for none. */
function countOf(count: number, noun: string): string | null {
  if (count === 0) {
    return null;
  }
  return count === 1 ? noun : `${count} ${noun}s`;
}

export const moveDiagramMessages = {
  /** In a card's menu and in Diagram settings. */
  moveTo: "Move to",
  /** Before the name of the place the open diagram is in. */
  place: "Place",
  placeHint: "Whose diagram this is: your own, or a team's.",
  title: (diagramName: string) => `Move "${diagramName}"`,
  text: "Its versions and visibility stay as they are. Its folder and the access people were given do not come along.",
  counting: "Counting who loses access...",
  losingAccess: (peopleCount: number) => {
    if (peopleCount === 0) {
      return "Nobody loses access.";
    }
    return peopleCount === 1 ? "1 person loses access." : `${peopleCount} people lose access.`;
  },
  /** For a move into a team (TM-05.4). */
  teamAccess: (teamName: string) =>
    `The people of ${teamName} get the access the team gives on new diagrams.`,
  publicLinkStays: "The diagram is public: anyone with its link can still open it.",
  /** For a diagram that has any discussion or canvas thread (DS-06.7, DS-12.6). */
  discussionsGoAlong: (discussionCount: number, canvasThreadCount: number) => {
    const named = [
      countOf(discussionCount, "discussion"),
      countOf(canvasThreadCount, "thread"),
    ].filter((name) => name !== null);
    return discussionCount + canvasThreadCount === 1
      ? `Its ${named.join("")} goes with it, and the people there can read it.`
      : `Its ${named.join(" and ")} go with it, and the people there can read them.`;
  },
  /** For a diagram that has any, open or closed (PR-01.5). */
  proposalsGoAlong: (proposalCount: number) =>
    proposalCount === 1
      ? "Its proposal goes with it."
      : `Its ${proposalCount} proposals go with it.`,
  move: "Move",
  cancel: "Cancel",
  moved: (diagramName: string, placeName: string) => `Moved "${diagramName}" to ${placeName}`,
  /** The way to the place the diagram is in now. */
  showPlace: "Show",
};
