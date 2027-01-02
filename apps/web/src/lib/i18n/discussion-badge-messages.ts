// The words of the discussion badges on the canvas (DS-03), which come with the badges.
export const discussionBadgeMessages = {
  /** The name of a badge: "users, 3 open discussions, 1 unread", with the number as the badge shows it. */
  label: (objectName: string, shownCount: string, unreadCount: number) =>
    `${objectName}, ${shownCount} open ${shownCount === "1" ? "discussion" : "discussions"}${
      unreadCount > 0 ? `, ${unreadCount} unread` : ""
    }`,
  /** The badge of what the assistant found (AI-04.2): "users, 2 findings of the assistant". */
  findingsLabel: (objectName: string, shownCount: string) =>
    `${objectName}, ${shownCount} ${shownCount === "1" ? "finding" : "findings"} of the assistant`,
};
