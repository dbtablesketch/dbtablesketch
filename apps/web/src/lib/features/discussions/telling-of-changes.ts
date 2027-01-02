// Requests that say when a number of the summary may have changed (D6 of the discussion-badges plan), for
// an editor without a live connection.
import type { DiscussionRequests } from "#lib/server-api/discussions-client.ts";

/**
 * The same requests, and a call after each write and each read mark. Also after one that failed: it may
 * have been stored although its answer was lost.
 */
export function tellingOfChanges(
  requests: DiscussionRequests,
  onChange: () => void,
): DiscussionRequests {
  async function andTell<Answer>(answer: Promise<Answer>): Promise<Answer> {
    try {
      return await answer;
    } finally {
      onChange();
    }
  }
  return {
    startThread: (newThread) => andTell(requests.startThread(newThread)),
    addMessage: (threadId, newMessage) => andTell(requests.addMessage(threadId, newMessage)),
    // A changed text is no news to anybody (DS-03.4).
    changeMessage: (threadId, messageId, text) => requests.changeMessage(threadId, messageId, text),
    deleteMessage: (threadId, messageId) => andTell(requests.deleteMessage(threadId, messageId)),
    deleteThread: (threadId) => andTell(requests.deleteThread(threadId)),
    listThreads: (status, cursor, object) => requests.listThreads(status, cursor, object),
    readSummary: () => requests.readSummary(),
    readPeople: () => requests.readPeople(),
    markAllRead: (discussionCount) => andTell(requests.markAllRead(discussionCount)),
    readThread: (threadId, cursor) => requests.readThread(threadId, cursor),
    markThreadRead: (threadId, messageId) => andTell(requests.markThreadRead(threadId, messageId)),
    setThreadStatus: (threadId, status) => andTell(requests.setThreadStatus(threadId, status)),
    attachThread: (threadId, anchor, pin) => andTell(requests.attachThread(threadId, anchor, pin)),
  };
}
