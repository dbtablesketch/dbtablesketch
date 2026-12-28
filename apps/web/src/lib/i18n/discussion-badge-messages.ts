// The words of the discussion badges on the canvas (DS-03), which come with the badges.
export const discussionBadgeMessages = {
  /** The name of a badge: "users, 3 open discussions, 1 unread". */
  label: (objectName: string, openCount: number, unreadCount: number) =>
    `${objectName}, ${openCount === 1 ? "1 open discussion" : `${openCount} open discussions`}${
      unreadCount > 0 ? `, ${unreadCount} unread` : ""
    }`,
};
