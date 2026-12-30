// The messages of a kept chat are drawn a few in a frame, the newest first (AI-09.1).
import { expect, test } from "vitest";

import type { ChatMessage } from "./assistant-chat.ts";
import { nextWaitingCount } from "./earlier-messages.ts";

const messagesOf = (...lengths: number[]): ChatMessage[] =>
  lengths.map((length, index) => ({
    id: String(index),
    author: "person",
    text: "a".repeat(length),
  }));

/** How many messages wait after each frame, until none does. */
function countsOf(messages: ChatMessage[]): number[] {
  const counts: number[] = [];
  let waitingCount = messages.length;
  while (waitingCount > 0) {
    waitingCount = nextWaitingCount(messages, waitingCount);
    counts.push(waitingCount);
  }
  return counts;
}

test("AI-09.1 short messages come together, and a long one alone", () => {
  expect(countsOf(messagesOf(10, 20, 30))).toEqual([0]);
  expect(countsOf(messagesOf(10, 9_000, 3_000, 1_000))).toEqual([2, 1, 0]);
  expect(countsOf(messagesOf(4_000, 4_000, 4_000))).toEqual([2, 1, 0]);
  expect(countsOf([])).toEqual([]);
});
