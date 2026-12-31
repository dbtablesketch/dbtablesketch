// The words of canvas threads (DS-11 to DS-13), which only a server has. People read "thread" for one
// with a pin and "discussion" for one without (D36), so what the two share says each its own way.
import type { ThreadWords } from "#lib/features/discussions/thread-words.ts";

import { discussionMessages } from "./discussion-messages.ts";

/** "table users", or "table" without a name. */
const named = (kind: string, name: string | null) => (name === null ? kind : `${kind} ${name}`);

const answers = (answerCount: number) =>
  answerCount === 0 ? "no replies" : discussionMessages.answers(answerCount);

export const canvasThreadMessages = {
  newThread: "New thread",
  close: "Close",
  /** The name of the bubble. */
  threadBy: (starter: string) => `Thread by ${starter}`,
  /** The bubble of several threads at one spot. */
  threadsHere: (threadCount: number) => `${threadCount} threads here`,
  /** What a pin is about, in its name. */
  about: {
    table: (name: string) => `about table ${name}`,
    group: (name: string) => `about group ${name}`,
    /** "about deleted table users", from what the bubble says. */
    deleted: (deletedObject: string) =>
      `about ${deletedObject.charAt(0).toLowerCase()}${deletedObject.slice(1)}`,
    free: "on the canvas",
  },
  /** What a screen reader hears of the Thread tool (DS-11.5). */
  tool: {
    on: {
      table: (name: string) => `on table ${name}`,
      group: (name: string) => `on group ${name}`,
      free: "on the canvas",
    },
    chosen: (place: string) =>
      `Thread tool. The pin is ${place}. Move it with the arrow keys and put it there with Enter. Escape leaves the tool.`,
    moved: (place: string) => `The pin is ${place}.`,
    sent: "Thread added",
  },
  /** "Thread by Raihan about table users, 2 replies, unread". */
  pinLabel: (pin: {
    starter: string;
    about: string;
    answerCount: number;
    isUnread: boolean;
    isResolved: boolean;
  }) =>
    [
      `Thread by ${pin.starter} ${pin.about}`,
      answers(pin.answerCount),
      ...(pin.isResolved ? ["resolved"] : []),
      ...(pin.isUnread ? ["unread"] : []),
    ].join(", "),
  gatheredLabel: (threadCount: number, openCount: number, hasUnread: boolean) =>
    `${threadCount} threads here, ${openCount} open${hasUnread ? ", unread" : ""}`,
  /** Under the name of a thread in the list of those at one spot. */
  answers,
  /** What the parts shared with the discussions say of a thread. */
  words: {
    states: "Open and resolved threads",
    loading: "Loading threads...",
    loadingThread: "Loading the thread...",
    noOpen: "No open threads.",
    noResolved: "No resolved threads.",
    wholeDiagram: "On the canvas",
    threadActions: "Thread actions",
    deleteThread: "Delete thread",
    deleteDialog: {
      message: discussionMessages.deleteDialog.message,
      thread: {
        title: "Delete this thread?",
        text: discussionMessages.deleteDialog.thread.text,
      },
    },
    /** Connect to and Disconnect (DS-13.3), and what came of moving a pin. */
    attaching: {
      attachElsewhere: "Connect to",
      detach: "Disconnect",
      choose: "Choose the table or group for this thread.",
      attached: (kind, name) => `The thread is connected to the ${named(kind, name)}`,
      detached: "The thread is not connected any more",
      objectGone: (kind, name) =>
        `The saved diagram does not have the ${named(kind, name)}. The thread stays where it was.`,
      notAllowed: "You can no longer write here. The thread stays where it was.",
      offline: "The connection was lost. The thread stays where it was.",
    },
    answerReopens: "Your reply opens this thread again.",
    viewOnly: "You can read threads here. Ask for comment access to write.",
    ended: {
      access_ended: "These threads can no longer be reached.",
      other_account: discussionMessages.ended.other_account,
    },
    gone: "This thread does not exist anymore.",
    threadDeleted: (person: string | null) =>
      person === null ? "This thread was deleted." : `${person} deleted this thread.`,
  } satisfies ThreadWords,
};
