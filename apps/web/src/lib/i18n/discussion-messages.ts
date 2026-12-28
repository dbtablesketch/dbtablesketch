// The words of discussions (DS-01 to DS-06), apart from `en.ts` since only a server has them.
export const discussionMessages = {
  /** What a request says that the server did not answer in its own words. */
  requests: {
    unreachable: "The server could not be reached.",
    unexpectedAnswer: "The server gave an unexpected answer.",
  },
  /** The two tabs of the list. */
  states: "Open and resolved discussions",
  open: "Open",
  resolved: "Resolved",
  newDiscussion: "New discussion",
  loading: "Loading discussions...",
  loadingThread: "Loading the discussion...",
  noOpen: "No open discussions.",
  noResolved: "No resolved discussions.",
  /** With the threads of one object listed. */
  noneHere: "No discussions here.",
  /** The way back from one object's threads to the whole list. */
  allDiscussions: "All discussions",
  back: "Back",
  markAllRead: "Mark all as read",
  wholeDiagram: "Whole diagram",
  /** What stands before the name of an object, for a screen reader. */
  objectKinds: { table: "Table", group: "Group", note: "Note" },
  emptyNote: "Empty note",
  about: "About",
  /** In place of the name of an object that is not in the diagram (D6). */
  deletedObjects: { table: "Deleted table", group: "Deleted group", note: "Deleted note" },
  deletedAccount: "Deleted account",
  messageDeleted: "Message deleted",
  edited: "edited",
  answers: (answerCount: number) => (answerCount === 1 ? "1 reply" : `${answerCount} replies`),
  unread: "Unread",
  olderMessages: "Show older messages",
  messages: "Messages",
  /** The name of a block of code in a message, which can be scrolled. */
  codeBlock: "Code",
  showOnCanvas: "Show on canvas",
  copyLink: "Copy link",
  linkCopy: {
    copied: "Link copied",
    notCopied: "The link was not copied",
    copyByHand: "The browser did not allow it.",
  },
  threadActions: "Discussion actions",
  /** What a screen reader hears when messages come in or an own one was stored. */
  messageSent: "Message sent",
  messageFrom: (author: string, beginning: string) => `${author}: ${beginning}`,
  messageActions: (author: string) => `Actions for the message of ${author}`,
  resolvedBy: (name: string) => `Resolved by ${name}`,
  /** The names of the message fields. */
  fields: { newThread: "Message", answer: "Reply", change: "Change the message" },
  characterCount: (count: number, most: number) =>
    `${count.toLocaleString("en")} of ${most.toLocaleString("en")} characters`,
  send: "Send",
  sending: "Sending",
  tryAgain: "Try again",
  copyText: "Copy text",
  textCopy: {
    copied: "Text copied",
    notCopied: "The text was not copied",
    copyByHand: "Select it and copy it by hand.",
  },
  /** Over a text that cannot be sent from where it is. */
  notSent: "This text was not sent:",
  change: "Change",
  delete: "Delete",
  save: "Save",
  cancel: "Cancel",
  resolve: "Resolve",
  reopen: "Reopen",
  undo: "Undo",
  deleteDialog: {
    message: {
      title: "Delete this message?",
      text: "Its text is deleted for everybody. This cannot be undone.",
    },
    thread: {
      title: "Delete this discussion?",
      text: "All its messages are deleted for everybody. This cannot be undone.",
    },
  },
  deleteThread: "Delete discussion",
  /** Before an answer to a resolved thread is sent (DS-04.2). */
  answerReopens: "Your reply opens this discussion again.",
  /** For somebody whose access is view (DS-06.6). */
  viewOnly: "You can read discussions here. Ask for comment access to write.",
  /** In place of it, when nothing can be read or written any more. */
  ended: {
    access_ended: "These discussions can no longer be reached.",
    other_account: "You are signed in with another account now. Reload to take part here.",
  },
  /** In a message that is being changed: deleting one is something else. */
  emptyMessage: "A message cannot be empty.",
  gone: "This discussion does not exist anymore.",
};
