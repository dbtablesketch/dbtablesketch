// What the panel and the bubble say of a thread, which is a discussion or, with a pin on the canvas, a
// canvas thread (D36).
import type { discussionMessages } from "#lib/i18n/discussion-messages.ts";

export type ThreadWords = Pick<
  typeof discussionMessages,
  | "states"
  | "loading"
  | "loadingThread"
  | "noOpen"
  | "noResolved"
  | "wholeDiagram"
  | "threadActions"
  | "deleteThread"
  | "deleteDialog"
  | "attaching"
  | "answerReopens"
  | "viewOnly"
  | "ended"
  | "gone"
  | "threadDeleted"
>;
