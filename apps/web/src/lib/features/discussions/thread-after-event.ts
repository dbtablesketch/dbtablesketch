// The messages of a thread after something happened in it, by the person here or by others: in the order
// of their numbers and each once, whichever of an event and an answer came first (RT-03.1).
import type { LiveDiscussionMessage } from "@dbtablesketch/core-protocol";

import {
  messageOf,
  threadOf,
  type DiscussionMessage,
  type DiscussionThread,
} from "#lib/server-api/discussions-client.ts";

type ShownThread = { thread: DiscussionThread; messages: DiscussionMessage[] };

/** The shown thread from now on. One that was deleted has none, so it is not asked about that. */
export function threadAfterEvent<Shown extends ShownThread>(
  shown: Shown,
  event: LiveDiscussionMessage,
): Shown {
  switch (event.kind) {
    case "message_added":
      return withAnswer(shown, messageOf(event.message));
    case "message_changed":
      return withMessage(shown, messageOf(event.message));
    case "message_deleted":
      return event.message === null
        ? { ...shown, messages: shown.messages.filter(({ id }) => id !== event.message_id) }
        : withMessage(shown, messageOf(event.message));
    case "status_changed":
    case "anchor_changed":
      return { ...shown, thread: threadOf(event.thread) };
    default:
      return shown;
  }
}

/** An answer opens a resolved thread again (DS-04.2). */
export function withAnswer<Shown extends ShownThread>(
  shown: Shown,
  message: DiscussionMessage,
): Shown {
  return {
    ...shown,
    thread: { ...shown.thread, status: "open", resolvedBy: null, resolvedAt: null },
    messages: joinedMessages(shown.messages, [message]),
  };
}

/** A message as it is now. One that is not here is on an older page, which is read when asked for. */
export function withMessage<Shown extends ShownThread>(
  shown: Shown,
  message: DiscussionMessage,
): Shown {
  return {
    ...shown,
    messages: shown.messages.map((known) => (known.id === message.id ? message : known)),
  };
}

/** Both lists as one in the order of the numbers, each message once and as the second list has it. */
export function joinedMessages(
  first: DiscussionMessage[],
  second: DiscussionMessage[],
): DiscussionMessage[] {
  const messagesById = new Map([...first, ...second].map((message) => [message.id, message]));
  return [...messagesById.values()].sort((earlier, later) => earlier.number - later.number);
}
