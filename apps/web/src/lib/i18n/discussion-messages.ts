// The words of discussions (DS-01 to DS-06), apart from `en.ts` since only a server has them.
export const discussionMessages = {
  /** What a request says that the server did not answer in its own words. */
  requests: {
    unreachable: "The server could not be reached.",
    unexpectedAnswer: "The server gave an unexpected answer.",
  },
  title: "Discussions",
  open: "Open",
  resolved: "Resolved",
  newDiscussion: "New discussion",
  /** The way back from one object's threads to the whole list. */
  allDiscussions: "All discussions",
  back: "Back",
  markAllRead: "Mark all as read",
  wholeDiagram: "Whole diagram",
  /** In place of the name of an object that is not in the diagram (D6). */
  deletedObjects: { table: "Deleted table", group: "Deleted group", note: "Deleted note" },
  deletedAccount: "Deleted account",
  messageDeleted: "Message deleted",
  edited: "edited",
  answers: (answerCount: number) => (answerCount === 1 ? "1 reply" : `${answerCount} replies`),
  unread: "Unread",
  olderMessages: "Show older messages",
  send: "Send",
  sending: "Sending",
  tryAgain: "Try again",
  copyText: "Copy text",
  change: "Change",
  delete: "Delete",
  save: "Save",
  cancel: "Cancel",
  resolve: "Resolve",
  reopen: "Reopen",
  undo: "Undo",
  /** Before an answer to a resolved thread is sent (DS-04.2). */
  answerReopens: "Your reply opens this discussion again.",
  /** For somebody whose access is view (DS-06.6). */
  viewOnly: "You can read discussions here. Ask for comment access to write.",
  gone: "This discussion does not exist anymore.",
};
