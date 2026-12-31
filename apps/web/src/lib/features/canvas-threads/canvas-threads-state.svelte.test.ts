// The state of the canvas threads (DS-12): one for the Threads tab and the bubble, on the pretend server.
import type { LiveDiscussionMessage } from "@dbtablesketch/core-protocol";
import { expect, test, vi } from "vitest";

import { newObjectId } from "#lib/core";
import {
  answer,
  openThread,
  settle,
  startPanel,
  startThread,
  textsOf,
} from "#lib/features/discussions/discussions-under-test.ts";

/** A thread of Omar's, and Ada's canvas threads with the list read. */
async function startWithThread() {
  const started = startPanel("comment", { kind: "canvas_thread" });
  const threadId = await startThread(started.omarsRequests, "Why two totals?");
  await started.panel.load();
  vi.mocked(started.requests.listThreads).mockClear();
  return { ...started, threadId };
}

test("DS-12.2 the bubble and the tab have one state of the thread that both show", async () => {
  const { panel, threadId } = await startWithThread();
  await panel.showBesidePin(threadId);
  const thread = await openThread(panel, threadId);
  expect(panel.threadBesidePin).toBe(thread);
  thread.answer.text = "One is a copy.";
  await thread.send();
  expect(textsOf(panel.threadBesidePin!)).toEqual(["Why two totals?", "One is a copy."]);

  // Whoever still shows it keeps it, with its Undo.
  await thread.resolve();
  panel.closeBesidePin();
  expect(thread.undoOffer.isOpen).toBe(true);
  await panel.showBesidePin(threadId);
  expect(panel.threadBesidePin).toBe(thread);
  panel.showList();
  expect(thread.undoOffer.isOpen).toBe(true);
  panel.closeBesidePin();
  expect(thread.undoOffer.isOpen).toBe(false);
  await settle();
});

test("DS-12.2 the bubble has a thread of its own beside another one in the tab", async () => {
  const { omarsRequests, panel, threadId } = await startWithThread();
  const otherId = await startThread(omarsRequests, "Who is in here?");
  await panel.showBesidePin(threadId);
  await openThread(panel, otherId);
  expect(panel.threadBesidePin?.id).toBe(threadId);
  await answer(omarsRequests, threadId, "One is a copy.");
  await answer(omarsRequests, otherId, "Customers.");
  panel.readAgain(true);
  await settle();
  expect(textsOf(panel.threadBesidePin!)).toEqual(["Why two totals?", "One is a copy."]);
  expect(textsOf(panel.openThread!)).toEqual(["Who is in here?", "Customers."]);
});

test("DS-12.2 a thread that the person deletes leaves the bubble and the tab", async () => {
  const { panel, serverRequests } = await startWithThread();
  const ownId = await startThread(serverRequests, "Mine");
  await panel.showBesidePin(ownId);
  const thread = await openThread(panel, ownId);
  expect(await thread.deleteThread()).toBe(true);
  expect(panel.threadBesidePin).toBeNull();
  expect(panel.shown.kind).toBe("list");
  await settle();
});

test("DS-12.4 the bubble marks the newest message as read once, and the list has it", async () => {
  const { omarsRequests, panel, requests, threadId } = await startWithThread();
  // What is there at the first look counts as read.
  await answer(omarsRequests, threadId, "One is a copy.");
  panel.readAgain(true);
  await settle();
  expect(panel.listedThreads[0]?.isUnread).toBe(true);
  await panel.showBesidePin(threadId);
  const newest = panel.threadBesidePin!.messages.at(-1)!;
  // As when both show its end.
  await Promise.all([
    panel.threadBesidePin!.markRead(newest),
    panel.threadBesidePin!.markRead(newest),
  ]);
  expect(requests.markThreadRead).toHaveBeenCalledTimes(1);
  expect(panel.listedThreads[0]?.isUnread).toBe(false);
});

const omar = { id: "omar", name: "Omar", avatar_id: null };
const time = "2026-12-31T10:00:00Z";
const messageBody = {
  id: newObjectId(),
  number: 1,
  author: omar,
  text: "Hello",
  created_at: time,
  edited_at: null,
  mentions: [],
};
const eventOf = (discussionCount: number, threadId: string) =>
  ({
    type: "discussion",
    discussion_count: discussionCount,
    thread_id: threadId,
    user_id: omar.id,
    user_name: omar.name,
  }) as const;
const startedEvent = (
  discussionCount: number,
  pin: { x: number; y: number } | null,
): LiveDiscussionMessage => {
  const threadId = newObjectId();
  return {
    ...eventOf(discussionCount, threadId),
    kind: "thread_started",
    thread: {
      id: threadId,
      anchor: { kind: "diagram" },
      last_anchor_name: null,
      pin,
      last_spot: null,
      status: "open",
      started_by: omar,
      started_at: time,
      resolved_by: null,
      resolved_at: null,
      messages: [messageBody],
    },
  };
};

test.each([
  ["discussion", null, { x: 1, y: 2 }],
  ["canvas_thread", { x: 1, y: 2 }, null],
] as const)(
  "DS-12.6 the list of the kind %s takes in what is told of its own threads alone",
  async (kind, ownPin, otherPin) => {
    const { panel, requests } = startPanel("comment", { kind });
    await panel.load();
    vi.mocked(requests.listThreads).mockClear();
    const isOtherOnCanvas = kind === "discussion";
    panel.takeEvent(startedEvent(1, otherPin), false, isOtherOnCanvas);
    expect(panel.listedThreads).toEqual([]);
    const own = startedEvent(2, ownPin);
    panel.takeEvent(own, false, !isOtherOnCanvas);
    expect(panel.listedThreads.map(({ id }) => id)).toEqual([own.thread_id]);
    // An event about a message does not say of which kind its thread is.
    panel.takeEvent(
      { ...eventOf(3, newObjectId()), kind: "message_added", message: messageBody },
      false,
      isOtherOnCanvas,
    );
    expect(panel.listedThreads).toHaveLength(1);
    expect(requests.listThreads).not.toHaveBeenCalled();
  },
);

test("DS-12.5 the list is not read for a bubble before its tab was opened", async () => {
  const { omarsRequests, panel, requests } = startPanel("comment", { kind: "canvas_thread" });
  const threadId = await startThread(omarsRequests, "Why two totals?");
  await panel.showBesidePin(threadId);
  panel.takeEvent(startedEvent(2, { x: 1, y: 2 }), false, true);
  panel.readAgain(true);
  panel.threadBesidePin!.answer.text = "One is a copy.";
  await panel.threadBesidePin!.send();
  await settle();
  expect(requests.listThreads).not.toHaveBeenCalled();
});
