// The pretend server with a live connection, for tests: each stored write of anybody's and each read
// mark of Ada's becomes the message that the real one sends (told_event.rs), which a test can drop.
import type {
  LiveDiscussionChange,
  LiveDiscussionMessageBody,
  LiveDiscussionParticipant,
  LiveDiscussionThreadBody,
  LiveJoinedMessage,
} from "@dbtablesketch/core-protocol";

import type {
  DiscussionMessage,
  DiscussionParticipant,
  DiscussionRequests,
  DiscussionThread,
} from "#lib/server-api/discussions-client.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import { DiscussionSummary } from "./discussion-summary.svelte.ts";
import { ada, omar, startPanel } from "./discussions-under-test.ts";
import type { FakeDiscussions } from "./fake-discussions.ts";
import { LiveDiscussions, type LiveDiscussionNews } from "./live-discussions.svelte.ts";

/** Nobody here has a photo. */
const participantBodyOf = ({ id, name }: DiscussionParticipant): LiveDiscussionParticipant => ({
  id,
  name,
  avatar_id: null,
});

const messageBodyOf = (message: DiscussionMessage): LiveDiscussionMessageBody => ({
  id: message.id,
  number: message.number,
  author: message.author && participantBodyOf(message.author),
  text: message.text,
  created_at: message.createdAt,
  edited_at: message.editedAt,
  mentions: message.mentions.map(participantBodyOf),
});

const threadBodyOf = (thread: DiscussionThread): LiveDiscussionThreadBody => ({
  id: thread.id,
  anchor: thread.anchor,
  last_anchor_name: thread.lastAnchorName,
  pin: null,
  last_spot: null,
  status: thread.status,
  started_by: thread.startedBy && participantBodyOf(thread.startedBy),
  started_at: thread.startedAt,
  resolved_by: thread.resolvedBy && participantBodyOf(thread.resolvedBy),
  resolved_at: thread.resolvedAt,
});

/** Ada's panel and numbers beside a live connection, and requests whose writes are told over it. */
export function startLivePanel() {
  const started = startPanel();
  const { panel, requests, server } = started;
  const access = { canRead: true };
  const summary = new DiscussionSummary({
    readSummary: () => requests.readSummary(),
    canRead: () => access.canRead,
  });
  const live = new LiveDiscussions({ summary, panel: () => panel, canRead: () => access.canRead });
  const connection = { isDropping: false };
  const tell = (news: LiveDiscussionNews) => {
    if (!connection.isDropping) {
      live.take(news);
    }
  };
  return {
    ...started,
    access,
    connection,
    live,
    summary,
    tell,
    join: async () => live.take(joinedAt(await countOf(server))),
    tellingRequestsOf: (person: DiscussionParticipant, level: AccessLevel = "comment") =>
      tellingRequests(server, person, level, tell),
  };
}

export const joinedAt = (discussionCount: number): LiveJoinedMessage => ({
  type: "joined",
  revision: 1,
  access: "comment",
  connection_id: "ada's tab",
  user_id: ada.id,
  people: [],
  discussion_count: discussionCount,
});

/** Asked by nobody of the test, since a first look makes everything count as read. */
async function countOf(server: FakeDiscussions): Promise<number> {
  const { discussionCount } = await server.requestsOf({ id: "nobody", name: "" }).readSummary();
  return discussionCount;
}

function tellingRequests(
  server: FakeDiscussions,
  person: DiscussionParticipant,
  level: AccessLevel,
  tell: (news: LiveDiscussionNews) => void,
): DiscussionRequests {
  const requests = server.requestsOf(person, level);
  /** Tells what a write changed, and nothing of one that changed nothing. */
  async function andTell<Answer>(
    threadId: string,
    write: () => Promise<Answer>,
    changeOf: (answer: Answer) => LiveDiscussionChange | Promise<LiveDiscussionChange>,
  ): Promise<Answer> {
    const countBefore = await countOf(server);
    const answer = await write();
    const discussionCount = await countOf(server);
    if (discussionCount !== countBefore) {
      tell({
        type: "discussion",
        discussion_count: discussionCount,
        thread_id: threadId,
        user_id: person.id,
        user_name: person.name,
        ...(await changeOf(answer)),
      });
    }
    return answer;
  }
  const deletedMessageOf = async (
    threadId: string,
    messageId: string,
  ): Promise<LiveDiscussionChange> => {
    try {
      const { messages } = await requests.readThread(threadId, null);
      const emptied = messages.find((message) => message.id === messageId);
      return {
        kind: "message_deleted",
        message_id: messageId,
        message: emptied === undefined ? null : messageBodyOf(emptied),
      };
    } catch {
      return { kind: "thread_deleted" };
    }
  };
  return {
    ...requests,
    startThread: (newThread) =>
      andTell(
        newThread.threadId,
        () => requests.startThread(newThread),
        ({ thread, messages }) => ({
          kind: "thread_started",
          thread: { ...threadBodyOf(thread), messages: messages.map(messageBodyOf) },
        }),
      ),
    addMessage: (threadId, newMessage) =>
      andTell(
        threadId,
        () => requests.addMessage(threadId, newMessage),
        (message) => ({ kind: "message_added", message: messageBodyOf(message) }),
      ),
    changeMessage: (threadId, messageId, text) =>
      andTell(
        threadId,
        () => requests.changeMessage(threadId, messageId, text),
        (message) => ({ kind: "message_changed", message: messageBodyOf(message) }),
      ),
    deleteMessage: (threadId, messageId) =>
      andTell(
        threadId,
        () => requests.deleteMessage(threadId, messageId),
        () => deletedMessageOf(threadId, messageId),
      ),
    deleteThread: (threadId) =>
      andTell(
        threadId,
        () => requests.deleteThread(threadId),
        () => ({ kind: "thread_deleted" }),
      ),
    setThreadStatus: (threadId, status) =>
      andTell(
        threadId,
        () => requests.setThreadStatus(threadId, status),
        (thread) => ({ kind: "status_changed", thread: threadBodyOf(thread) }),
      ),
    attachThread: (threadId, anchor) =>
      andTell(
        threadId,
        () => requests.attachThread(threadId, anchor),
        (thread) => ({ kind: "anchor_changed", thread: threadBodyOf(thread) }),
      ),
    markThreadRead: async (threadId, messageId) => {
      await requests.markThreadRead(threadId, messageId);
      const { messages } = await requests.readThread(threadId, null);
      const lastReadNumber = messages.find((message) => message.id === messageId)?.number ?? 0;
      if (person.id === ada.id) {
        tell({ type: "discussion_read", thread_id: threadId, last_read_number: lastReadNumber });
      }
    },
    markAllRead: async (discussionCount) => {
      await requests.markAllRead(discussionCount);
      if (person.id === ada.id) {
        tell({ type: "discussion_read", thread_id: null, last_read_number: null });
      }
    },
  };
}

/** Omar, who may delete anybody's messages. */
export const omarAsEditor = [omar, "edit"] as const;
