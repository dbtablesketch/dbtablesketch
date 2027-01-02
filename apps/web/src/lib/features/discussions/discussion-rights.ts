// What a person may do in the discussions of a diagram (DS-06), as the server decides it: the panel
// offers nothing else (DS-06.6).
import type { DiscussionMessage } from "#lib/server-api/discussions-client.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import type { ThreadView } from "./thread-state.svelte.ts";

/** Who looks at the panel, and with which level on the diagram. */
export type DiscussionReader = { userId: string; level: AccessLevel };

/**
 * Why nobody writes here any more, whatever the level was: the diagram is out of reach, or another
 * account signed in in this browser, whose words these are not.
 */
export type DiscussionsEnd = "access_ended" | "other_account";

/** Start, answer, resolve and reopen. */
export const canWrite = ({ level }: DiscussionReader): boolean => level !== "view";

const canDeleteAnybodys = ({ level }: DiscussionReader): boolean =>
  level === "edit" || level === "admin";

/** Nobody changes what another person wrote. */
export function canChangeMessage(reader: DiscussionReader, message: DiscussionMessage): boolean {
  return canWrite(reader) && message.text !== null && message.author?.id === reader.userId;
}

export function canDeleteMessage(reader: DiscussionReader, message: DiscussionMessage): boolean {
  return message.text !== null && (canDeleteAnybodys(reader) || canChangeMessage(reader, message));
}

/** With comment only one's own, while every message in it is one's own too. */
export function canDeleteThread(reader: DiscussionReader, view: ThreadView): boolean {
  if (view.kind !== "ready" || !canWrite(reader)) {
    return false;
  }
  const isOwn =
    view.olderCursor === null &&
    view.thread.startedBy?.id === reader.userId &&
    view.messages.every((message) => message.author?.id === reader.userId);
  return isOwn || canDeleteAnybodys(reader);
}
