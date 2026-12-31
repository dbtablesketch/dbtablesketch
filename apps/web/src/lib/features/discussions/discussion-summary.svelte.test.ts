// The numbers of the badges and of the tab (DS-03.1, DS-03.4, DS-03.7), on the pretend server.
import { expect, test, vi } from "vitest";

import type { DiscussionSummary as SummaryAnswer } from "#lib/server-api/discussions-client.ts";

import { DiscussionSummary } from "./discussion-summary.svelte.ts";
import {
  heldBack,
  noConnection,
  settle,
  startPanel,
  startThread,
  usersTable,
} from "./discussions-under-test.ts";
import { tellingOfChanges } from "./telling-of-changes.ts";

const answerWith = (discussionCount: number, openCount: number): SummaryAnswer => ({
  anchors: [{ anchor: usersTable, openCount, unreadCount: 0 }],
  unreadCount: 0,
  canvasThreads: [],
  unreadCanvasThreadCount: 0,
  discussionCount,
});

function startSummary() {
  const access = { canRead: true };
  const readSummary = vi.fn<() => Promise<SummaryAnswer>>(async () => answerWith(1, 1));
  const summary = new DiscussionSummary({ readSummary, canRead: () => access.canRead });
  const openCount = () => summary.anchors[0]?.openCount;
  return { access, openCount, readSummary, summary };
}

test("DS-03.7 asked for while it is read, it is read once more and never twice at a time", async () => {
  const { openCount, readSummary, summary } = startSummary();
  const { released, release } = heldBack();
  readSummary.mockImplementationOnce(async () => {
    await released;
    return answerWith(1, 1);
  });
  readSummary.mockResolvedValueOnce(answerWith(3, 3));
  void summary.read();
  void summary.read();
  const reading = summary.read();
  expect(readSummary).toHaveBeenCalledTimes(1);
  release();
  // Whoever asked meanwhile waits for the second answer too.
  await reading;
  expect(readSummary).toHaveBeenCalledTimes(2);
  expect(openCount()).toBe(3);
});

/** Numbers with one canvas thread, whose pin is at this place on the canvas. */
const answerWithPin = (discussionCount: number, x: number): SummaryAnswer => ({
  ...answerWith(discussionCount, 0),
  canvasThreads: [
    {
      id: "thread",
      anchor: usersTable,
      lastAnchorName: null,
      pin: { x, y: 0 },
      lastSpot: null,
      status: "open",
      startedBy: null,
      answerCount: 0,
      isUnread: false,
    },
  ],
});
const freeAt = (x: number) => ({ anchor: { kind: "diagram" }, pin: { x, y: 0 } }) as const;

test("DS-13.3 a moved pin does not go back for an answer from before it", async () => {
  const { readSummary, summary } = startSummary();
  const spot = () => summary.canvasThreads[0]?.pin.x;
  readSummary.mockResolvedValueOnce(answerWithPin(1, 10));
  await summary.read();
  const early = heldBack();
  readSummary.mockImplementationOnce(async () => {
    await early.released;
    return answerWithPin(2, 10);
  });
  const reading = summary.read();
  const move = summary.showMoved("thread", freeAt(50));
  expect(spot()).toBe(50);
  expect(summary.canvasThreads[0]?.anchor).toEqual({ kind: "diagram" });
  move.stored();
  // What somebody else did right after it comes with the answer that is asked for now.
  readSummary.mockResolvedValueOnce(answerWithPin(3, 70));
  early.release();
  await reading;
  expect(readSummary).toHaveBeenCalledTimes(3);
  expect(spot()).toBe(70);
});

test("DS-13.3 an answer that comes while a pin is being stored leaves it, and a refusal puts it back", async () => {
  const { readSummary, summary } = startSummary();
  const spot = () => summary.canvasThreads[0]?.pin.x;
  readSummary.mockImplementation(async () => answerWithPin(1, 10));
  await summary.read();
  const first = summary.showMoved("thread", freeAt(50));
  await summary.read();
  expect(spot()).toBe(50);
  const second = summary.showMoved("thread", freeAt(60));
  expect([first.isNewest(), second.isNewest()]).toEqual([false, true]);
  first.takeBack();
  expect(spot()).toBe(60);
  second.takeBack();
  expect(spot()).toBe(10);
});

test("DS-03.7 with a count they are read only when they are from before it", async () => {
  const { openCount, readSummary, summary } = startSummary();
  await summary.read(1);
  await summary.read(1);
  expect(readSummary).toHaveBeenCalledTimes(1);
  const { released, release } = heldBack();
  readSummary.mockImplementationOnce(async () => {
    await released;
    return answerWith(2, 2);
  });
  readSummary.mockResolvedValueOnce(answerWith(3, 3));
  const reading = summary.read(2);
  void summary.read(3);
  release();
  await reading;
  expect(readSummary).toHaveBeenCalledTimes(3);
  expect(openCount()).toBe(3);
});

test("DS-03.1 an answer from before the one that shows is dropped", async () => {
  const { openCount, readSummary, summary } = startSummary();
  readSummary.mockResolvedValueOnce(answerWith(5, 4));
  await summary.read();
  readSummary.mockResolvedValueOnce(answerWith(4, 3));
  await summary.read();
  expect(openCount()).toBe(4);
});

test("DS-03.1 without an answer the numbers stay, and the next time they are read again", async () => {
  const { openCount, readSummary, summary } = startSummary();
  await summary.read();
  readSummary.mockRejectedValueOnce(noConnection());
  await summary.read();
  expect(openCount()).toBe(1);
  readSummary.mockResolvedValueOnce(answerWith(2, 2));
  await summary.read();
  expect(openCount()).toBe(2);
});

test("DS-06.6 out of reach nothing is read, and an answer on its way is dropped", async () => {
  const { access, openCount, readSummary, summary } = startSummary();
  const { released, release } = heldBack();
  readSummary.mockImplementationOnce(async () => {
    await released;
    return answerWith(1, 1);
  });
  const reading = summary.read();
  access.canRead = false;
  release();
  await reading;
  expect(openCount()).toBeUndefined();
  await summary.read();
  expect(readSummary).toHaveBeenCalledTimes(1);
});

test("DS-03.4 an own write and a read mark change the numbers at once", async () => {
  const { omarsRequests, requests } = startPanel();
  const summary = new DiscussionSummary({
    readSummary: () => requests.readSummary(),
    canRead: () => true,
  });
  await summary.read();
  const threadId = await startThread(omarsRequests, "Why?", usersTable);
  await summary.read();
  expect(summary.unreadCount).toBe(1);

  const telling = tellingOfChanges(requests, () => void summary.read());
  const { messages } = await telling.readThread(threadId, null);
  await telling.markThreadRead(threadId, messages[0]!.id);
  await settle();
  expect(summary.unreadCount).toBe(0);
  expect(summary.anchors).toEqual([{ anchor: usersTable, openCount: 1, unreadCount: 0 }]);

  await telling.setThreadStatus(threadId, "resolved");
  await settle();
  expect(summary.anchors).toEqual([]);
});
