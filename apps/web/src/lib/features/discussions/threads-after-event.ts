// The list of threads after something happened in one of them (RT-03.1), as the server would list it.
import type { LiveDiscussionMessage } from "@dbtablesketch/core-protocol";

import {
  messageOf,
  threadOf,
  type DiscussedObjectId,
  type DiscussionAnchor,
  type DiscussionStatus,
  type ListedThread,
} from "#lib/server-api/discussions-client.ts";

import { beginningOfMessage } from "./mention-text.ts";

export type ShownList = {
  threads: ListedThread[];
  status: DiscussionStatus;
  /** The object whose threads are listed, null for all of them. */
  object: DiscussedObjectId | null;
  /** Whether there are more threads than these. */
  hasMore: boolean;
};

/** The threads from now on; null when the event does not say, so the list has to be read. */
export function threadsAfterEvent(
  { threads, status, object, hasMore }: ShownList,
  event: LiveDiscussionMessage,
  isOwn: boolean,
): ListedThread[] | null {
  const known = threads.find((thread) => thread.id === event.thread_id);
  const others = threads.filter((thread) => thread !== known);
  const isAboutObject = (anchor: DiscussionAnchor) =>
    object === null ||
    (anchor.kind !== "diagram" && anchor.kind === object.kind && anchor.id === object.id);
  const withKnown = (changes: Partial<ListedThread>) =>
    threads.map((thread) => (thread === known ? { ...thread, ...changes } : thread));
  const withoutKnown = () => (known !== undefined && hasMore ? null : others);

  switch (event.kind) {
    case "thread_started": {
      const { id, anchor, lastAnchorName } = threadOf(event.thread);
      const [firstMessage] = event.thread.messages.map(messageOf);
      if (status !== "open" || !isAboutObject(anchor) || firstMessage === undefined) {
        return threads;
      }
      const { author, createdAt } = firstMessage;
      const started: ListedThread = {
        id,
        anchor,
        ...beginningOfMessage(firstMessage),
        answerCount: 0,
        newestMessage: { author, createdAt },
        isUnread: !isOwn,
        lastAnchorName,
      };
      return [started, ...others];
    }
    case "message_added": {
      if (status !== "open") {
        return withoutKnown();
      }
      if (known === undefined) {
        return null;
      }
      const { author, createdAt } = messageOf(event.message);
      const answered: ListedThread = {
        ...known,
        answerCount: known.answerCount + 1,
        newestMessage: { author, createdAt },
        isUnread: known.isUnread || !isOwn,
      };
      return [answered, ...others];
    }
    case "message_changed":
      // A mention that came or went may be what is unread in it, which only the server knows.
      if (known !== undefined && !isOwn && (known.isUnread || event.message.mentions.length > 0)) {
        return null;
      }
      return event.message.number === 1
        ? withKnown(beginningOfMessage(messageOf(event.message)))
        : threads;
    case "message_deleted":
      // Which message is the newest now, and whether one is unread, only the server knows.
      return known === undefined ? threads : null;
    case "status_changed":
    case "anchor_changed": {
      const { anchor, lastAnchorName, status: newStatus } = threadOf(event.thread);
      if (newStatus !== status || !isAboutObject(anchor)) {
        return withoutKnown();
      }
      return known === undefined ? null : withKnown({ anchor, lastAnchorName });
    }
    case "thread_deleted":
      return withoutKnown();
  }
}
