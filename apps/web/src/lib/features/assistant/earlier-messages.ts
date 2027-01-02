// A chat that was kept can have 200 messages with long texts. Its newest messages are drawn first and the
// others in later frames, a few at a time, so that opening the panel never makes the page wait.
import type { ChatMessage } from "./assistant-chat.ts";

/** About as many characters of texts are drawn in one frame. */
const charactersPerFrame = 4_000;

/**
 * How many of the oldest messages still wait after the next frame, when `waitingCount` do now. One
 * message at least is drawn, and none before a long one, which draws itself in pieces.
 */
export function nextWaitingCount(messages: readonly ChatMessage[], waitingCount: number): number {
  let nextCount = waitingCount;
  let characterCount = 0;
  while (nextCount > 0) {
    characterCount += messages[nextCount - 1]!.text.length;
    if (characterCount > charactersPerFrame && nextCount < waitingCount) {
      break;
    }
    nextCount -= 1;
  }
  return nextCount;
}
