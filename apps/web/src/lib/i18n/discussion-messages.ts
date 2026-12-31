// The words of discussions (DS-01 to DS-06), apart from `en.ts` since only a server has them.
import { messageTextMessages } from "./message-text-messages.ts";

type DiscussedKind = "table" | "group" | "note";

const named = (kind: DiscussedKind, name: string | null): string =>
  name === null ? kind : `${kind} ${name}`;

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
  /** In place of the name of an object that is not in the diagram, with its last name if known (DS-05.1). */
  deletedObject: (kind: DiscussedKind, lastName: string | null) =>
    `Deleted ${named(kind, lastName)}`,
  /** Why Show on canvas can do nothing. */
  notOnCanvas: {
    deleted: (kind: DiscussedKind) => `This ${kind} was deleted.`,
    loading: "The diagram is still loading.",
  },
  /** A first message about an object that the server does not have (DS-05.5). */
  objectGone: {
    deletedBy: (person: string, kind: DiscussedKind, lastName: string | null) =>
      `${person} deleted the ${named(kind, lastName)}. Discuss the whole diagram?`,
    deleted: (kind: DiscussedKind, lastName: string | null) =>
      `The ${named(kind, lastName)} was deleted. Discuss the whole diagram?`,
    /** The diagram here still has it, as without a live connection or with autosave off. */
    notSaved: (kind: DiscussedKind, name: string) =>
      `The saved diagram did not have the ${named(kind, name)}. Discuss the whole diagram?`,
    discussDiagram: "Discuss the whole diagram",
  },
  deletedAccount: messageTextMessages.deletedAccount,
  mentions: {
    /** The name of the list of people after an `@`. */
    people: "People to mention",
    /** What a screen reader hears when the list shows or gets shorter. */
    offered: (peopleCount: number) =>
      peopleCount === 1 ? "1 person to mention" : `${peopleCount} people to mention`,
    notAllowed:
      "Somebody you mention can no longer open this diagram. Take the name out and send it again.",
  },
  messageDeleted: "Message deleted",
  edited: "edited",
  answers: (answerCount: number) => (answerCount === 1 ? "1 reply" : `${answerCount} replies`),
  unread: "Unread",
  olderMessages: "Show older messages",
  messages: "Messages",
  /** The name of a block of code in a message, which can be scrolled. */
  showOnCanvas: "Show on canvas",
  copyLink: "Copy link",
  linkCopy: {
    copied: "Link copied",
    notCopied: "The link was not copied",
    copyByHand: "The browser did not allow it.",
  },
  threadActions: "Discussion actions",
  /** Attaching a discussion to something else (DS-05.3). */
  attaching: {
    attachElsewhere: "Attach to another object",
    detach: "Detach",
    /** The line over the canvas meanwhile. */
    choose: "Choose the table, group or note for this discussion.",
    attached: (kind: DiscussedKind, name: string | null) =>
      `The discussion is attached to the ${named(kind, name)}`,
    detached: "The discussion is about the whole diagram",
    /** Also right for a table that was never saved. */
    objectGone: (kind: DiscussedKind, name: string | null) =>
      `The saved diagram does not have the ${named(kind, name)}. The discussion stays where it was.`,
    notAllowed: "You can no longer write here. The discussion stays where it was.",
    offline: "The connection was lost. The discussion stays where it was.",
  },
  /** What a screen reader hears when messages come in or an own one was stored. */
  messageSent: "Message sent",
  messageFrom: (author: string, beginning: string) => `${author}: ${beginning}`,
  severalMessages: (messageCount: number) => `${messageCount} new messages`,
  /** Leads to messages that came in below what is in view. */
  newMessages: "New messages",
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
  /** In place of it, when it was open here; null for a name that is not known. */
  threadDeleted: (person: string | null) =>
    person === null ? "This discussion was deleted." : `${person} deleted this discussion.`,
};
