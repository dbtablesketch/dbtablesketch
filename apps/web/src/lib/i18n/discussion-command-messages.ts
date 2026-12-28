// The words of what opens the Discussions tab, loaded with the editor on a server. Those of the tab
// itself are in `discussion-messages.ts` and come with it.
export const discussionCommandMessages = {
  discussions: "Discussions",
  newDiscussion: "New discussion",
  showOrHide: "Show or hide discussions",
  showBadges: "Show discussion badges",
  showOrHideBadges: "Show or hide discussion badges",
  /** After the number on the tab, for a screen reader (DS-03.4). */
  unread: "unread",
  discuss: "Discuss",
  discussDiagram: "Discuss the diagram",
  /** With several objects selected (DS-02.1). */
  selectOne: "Select one table, group or note to discuss it.",
  /** For somebody whose access is view (DS-06.6). */
  cannotStart: "Ask for comment access to start a discussion.",
  loading: "Loading discussions...",
  notLoaded: "The discussions could not be loaded.",
  tryAgain: "Try again",
  /** Before the editor is left with text that was typed and not sent. */
  leaveDialog: {
    title: "Leave without sending?",
    text: "What you wrote in Discussions was not sent. It is lost when you leave.",
    stay: "Cancel",
    leave: "Leave",
  },
};
