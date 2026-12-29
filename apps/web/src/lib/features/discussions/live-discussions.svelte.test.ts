// The panel and the numbers while others write (RT-03), on the pretend server. After each step they are
// compared with what the server answers now, which is what a fresh reload shows.
import { describe, expect, test, vi } from "vitest";

import { newObjectId } from "#lib/core";
import type { DiscussionRequests } from "#lib/server-api/discussions-client.ts";

import {
  ada,
  answer,
  heldBack,
  noConnection,
  openThread,
  settle,
  startThread,
  textsOf,
  usersTable,
  wholeDiagram,
} from "./discussions-under-test.ts";
import { joinedAt, omarAsEditor, startLivePanel } from "./telling-server-under-test.ts";

type LivePanel = ReturnType<typeof startLivePanel>;

const ordersTable = { kind: "table", id: "orders" } as const;

/** Ada's panel, live, after a first look at no discussions, so that what follows is unread. */
async function startLive() {
  const started = startLivePanel();
  await started.panel.load();
  await started.summary.read();
  await started.join();
  await settle();
  const omars = started.tellingRequestsOf(...omarAsEditor);
  return { ...started, omars };
}

/** What shows is what the server has. */
async function expectAsReloaded({ panel, serverRequests, summary }: LivePanel): Promise<void> {
  await settle();
  const list = await serverRequests.listThreads(panel.status, null, panel.listedObject);
  expect(panel.listedThreads).toEqual(list.threads);
  const numbers = await serverRequests.readSummary();
  expect(summary.anchors).toEqual(numbers.anchors);
  expect(summary.unreadCount).toBe(numbers.unreadCount);
  const { openThread: thread } = panel;
  if (thread !== null && thread.view.kind === "ready") {
    const page = await serverRequests.readThread(thread.id, null);
    expect(thread.thread).toEqual(page.thread);
    expect(thread.messages).toEqual(page.messages);
  }
}

/** One write of each kind by Omar, in an order in which each has something to change. */
function writesOfEachKind(omars: DiscussionRequests, threadId: string) {
  const [secondId, thirdId] = [newObjectId(), newObjectId()];
  const otherId = newObjectId();
  const startOther = {
    threadId: otherId,
    messageId: newObjectId(),
    anchor: ordersTable,
    text: "Another",
  };
  const firstId = async () => (await omars.readThread(threadId, null)).messages[0]!.id;
  return {
    started: () => omars.startThread(startOther),
    answered: () => omars.addMessage(threadId, { messageId: secondId, text: "Second" }),
    "answered again": () => omars.addMessage(threadId, { messageId: thirdId, text: "Third" }),
    changed: () => omars.changeMessage(threadId, secondId, "Second, changed"),
    "first message changed": async () => omars.changeMessage(threadId, await firstId(), "Why not?"),
    resolved: () => omars.setThreadStatus(threadId, "resolved"),
    reopened: () => omars.setThreadStatus(threadId, "open"),
    "attached elsewhere": () => omars.attachThread(threadId, ordersTable),
    detached: () => omars.attachThread(threadId, wholeDiagram),
    "answer deleted": () => omars.deleteMessage(threadId, thirdId),
    "first message deleted": async () => omars.deleteMessage(threadId, await firstId()),
    "resolved again": () => omars.setThreadStatus(threadId, "resolved"),
    "reopened by an answer": () => answer(omars, threadId, "Wait"),
    "other one deleted": () => omars.deleteThread(otherId),
  };
}

describe("each kind of event", () => {
  for (const shown of ["open", "resolved", "of one object", "open thread"] as const) {
    test(`RT-03.1 shows as after a reload: ${shown}`, async () => {
      const live = await startLive();
      const { omars, panel } = live;
      const threadId = await startThread(omars, "Why?", usersTable);
      await expectAsReloaded(live);
      if (shown === "resolved") {
        await panel.showStatus("resolved");
      } else if (shown === "of one object") {
        await panel.listThreadsOf(ordersTable);
      } else if (shown === "open thread") {
        await openThread(panel, threadId);
      }
      for (const [name, write] of Object.entries(writesOfEachKind(omars, threadId))) {
        await write();
        await expectAsReloaded(live).catch((error: unknown) => {
          throw new Error(`after "${name}"`, { cause: error });
        });
      }
    });
  }

  test("RT-03.1 what the event says is there at once, without a request for the thread or the list", async () => {
    const { omars, panel, requests } = await startLive();
    const threadId = await startThread(omars, "Why?", usersTable);
    const thread = await openThread(panel, threadId);
    vi.mocked(requests.listThreads).mockClear();
    vi.mocked(requests.readThread).mockClear();
    await answer(omars, threadId, "Because");
    await omars.setThreadStatus(threadId, "resolved");
    expect(textsOf(thread)).toEqual(["Why?", "Because"]);
    expect(thread.thread?.status).toBe("resolved");
    expect(panel.listedThreads).toEqual([]);
    await settle();
    expect(requests.listThreads).not.toHaveBeenCalled();
    expect(requests.readThread).not.toHaveBeenCalled();
  });

  test("RT-03.1 a deleted thread is gone, and choosing an object for it ends with a sentence", async () => {
    const { omars, panel } = await startLive();
    const threadId = await startThread(omars, "Why?");
    const thread = await openThread(panel, threadId);
    panel.attachMode.start(thread);
    // Somebody else's choice and Resolve leave the person choosing.
    await omars.attachThread(threadId, usersTable);
    await omars.setThreadStatus(threadId, "resolved");
    expect(panel.attachMode.thread).toBe(thread);
    await omars.deleteThread(threadId);
    expect(thread.view).toEqual({ kind: "gone", deletedBy: "Omar", isAnswerKept: false });
    expect(panel.attachMode.thread).toBeNull();
  });

  test("RT-03.1 an own answer is there once, whether the event or the answer comes first", async () => {
    const live = await startLive();
    const { omars, panel, requests } = live;
    const adas = live.tellingRequestsOf(ada);
    const thread = await openThread(panel, await startThread(omars, "Why?"));
    // The event comes while the request is on its way.
    vi.mocked(requests.addMessage).mockImplementationOnce(async (...sent) => {
      const message = await adas.addMessage(...sent);
      expect(textsOf(thread)).toEqual(["Why?", "First"]);
      expect(thread.sendingMessage).toBeNull();
      return message;
    });
    thread.answer.text = "First";
    expect(await thread.send()).toBe(true);
    await expectAsReloaded(live);
    expect(textsOf(thread)).toEqual(["Why?", "First"]);
  });

  test("RT-03.1 an answer of the server from before an event does not take it back", async () => {
    const live = await startLive();
    const { omars, panel, requests, serverRequests } = live;
    const threadId = await startThread(omars, "Why?");
    const thread = await openThread(panel, threadId);
    const { released, release } = heldBack();
    const oldPage = await serverRequests.readThread(threadId, null);
    const oldList = await serverRequests.listThreads("open", null, null);
    vi.mocked(requests.readThread).mockImplementationOnce(async () => {
      await released;
      return oldPage;
    });
    vi.mocked(requests.listThreads).mockImplementationOnce(async () => {
      await released;
      return oldList;
    });
    const reading = panel.load();
    await answer(omars, threadId, "Because");
    release();
    await reading;
    expect(textsOf(thread)).toEqual(["Why?", "Because"]);
    await expectAsReloaded(live);
  });
});

describe("what was missed", () => {
  test("RT-03.3 three dropped events of each kind are read with the next one", async () => {
    const live = await startLive();
    const { connection, omars, panel } = live;
    const threadIds: string[] = [];
    for (const text of ["One", "Two", "Three", "Four"]) {
      threadIds.push(await startThread(omars, text, usersTable));
    }
    const openedId = threadIds[0]!;
    await openThread(panel, openedId);
    const kinds = Object.keys(writesOfEachKind(omars, openedId));
    const writes = threadIds.slice(0, 3).map((threadId) => writesOfEachKind(omars, threadId));
    for (const kind of kinds) {
      connection.isDropping = true;
      for (const writesInThread of writes) {
        await writesInThread[kind as keyof typeof writesInThread]();
      }
      connection.isDropping = false;
      await answer(omars, threadIds[3]!, `After ${kind}`);
      await expectAsReloaded(live);
    }
  });

  test("RT-03.3 the count of joined tells whether something was missed", async () => {
    const live = await startLive();
    const { connection, omars, panel, requests } = live;
    const threadId = await startThread(omars, "Why?");
    const thread = await openThread(panel, threadId);
    await settle();
    live.live.take(null);
    expect(live.live.isFollowing).toBe(false);
    connection.isDropping = true;
    await answer(omars, threadId, "Because");
    connection.isDropping = false;
    expect(textsOf(thread)).toEqual(["Why?"]);
    await live.join();
    expect(live.live.isFollowing).toBe(true);
    await expectAsReloaded(live);
    expect(textsOf(thread)).toEqual(["Why?", "Because"]);

    // Nothing was missed: the messages are not read again.
    vi.mocked(requests.readThread).mockClear();
    live.live.take(null);
    await live.join();
    await settle();
    expect(requests.readThread).not.toHaveBeenCalled();
  });

  test("RT-03.3 what was missed on an older page is found too", async () => {
    const { connection, omars, panel, tell } = await startLive();
    const threadId = await startThread(omars, "1");
    for (let number = 2; number <= 130; number += 1) {
      await answer(omars, threadId, String(number));
    }
    const thread = await openThread(panel, threadId);
    await thread.showOlder();
    connection.isDropping = true;
    await omars.changeMessage(threadId, thread.messages[4]!.id, "Five");
    await omars.deleteMessage(threadId, thread.messages[9]!.id);
    connection.isDropping = false;
    tell({ type: "discussion_count", discussion_count: 132 });
    // Another reading in its place reads as far.
    void thread.load();
    await vi.waitFor(() => expect(thread.messages).toHaveLength(129));
    expect(textsOf(thread)[4]).toBe("Five");
    expect(textsOf(thread)).not.toContain("10");
  });

  test("RT-03.3 an event that is not newer is ignored", async () => {
    const { panel, requests, summary, tell } = await startLive();
    tell(joinedAt(5));
    await settle();
    vi.mocked(requests.listThreads).mockClear();
    vi.mocked(requests.readSummary).mockClear();
    tell({ type: "discussion_count", discussion_count: 5 });
    tell({
      type: "discussion",
      discussion_count: 4,
      thread_id: newObjectId(),
      user_id: "omar",
      user_name: "Omar",
      kind: "thread_deleted",
    });
    await settle();
    expect(requests.listThreads).not.toHaveBeenCalled();
    expect(requests.readSummary).not.toHaveBeenCalled();
    expect(panel.listedThreads).toEqual([]);
    expect(summary.unreadCount).toBe(0);
  });

  test("RT-03.6 out of reach nothing is read and nothing changes", async () => {
    const { access, omars, panel, requests } = await startLive();
    access.canRead = false;
    vi.mocked(requests.readSummary).mockClear();
    await startThread(omars, "Why?");
    await settle();
    expect(panel.listedThreads).toEqual([]);
    expect(requests.readSummary).not.toHaveBeenCalled();
  });
});

describe("without a connection", () => {
  /** Ada's panel that never joined, with a discussion open. */
  async function startWithoutConnection() {
    const started = startLivePanel();
    await started.panel.load();
    const omars = started.omarsRequests;
    const threadId = await startThread(omars, "Why?", usersTable);
    const thread = await openThread(started.panel, threadId);
    await started.live.look();
    await settle();
    vi.mocked(started.requests.listThreads).mockClear();
    vi.mocked(started.requests.readThread).mockClear();
    vi.mocked(started.requests.readSummary).mockClear();
    return { ...started, omars, thread, threadId };
  }

  test("RT-03.8 a look asks for the numbers alone while nothing has changed", async () => {
    const { live, requests } = await startWithoutConnection();
    await live.look();
    await live.look();
    await settle();
    expect(requests.readSummary).toHaveBeenCalledTimes(2);
    expect(requests.listThreads).not.toHaveBeenCalled();
    expect(requests.readThread).not.toHaveBeenCalled();
  });

  test("RT-03.8 a look reads the list and the open thread once something was stored", async () => {
    const started = await startWithoutConnection();
    const { live, omars, thread, threadId } = started;
    await answer(omars, threadId, "Because");
    await startThread(omars, "What is this for?");
    await live.look();
    await expectAsReloaded(started);
    expect(textsOf(thread)).toEqual(["Why?", "Because"]);
  });

  test("RT-03.8 what a look has read is not read again on joining, and nothing is after it", async () => {
    const { join, live, omars, requests, threadId } = await startWithoutConnection();
    await answer(omars, threadId, "Because");
    await live.look();
    await settle();
    vi.mocked(requests.readThread).mockClear();
    await join();
    await settle();
    expect(requests.readThread).not.toHaveBeenCalled();
    // One that was on its way when the connection came leaves the reading to it.
    await answer(omars, threadId, "Told by the connection");
    vi.mocked(requests.listThreads).mockClear();
    await live.look();
    await settle();
    expect(requests.listThreads).not.toHaveBeenCalled();
  });

  test("RT-03.8 a look that gets no answer changes nothing, and the next one finds it", async () => {
    const { live, omars, requests, thread, threadId } = await startWithoutConnection();
    await answer(omars, threadId, "Because");
    vi.mocked(requests.readSummary).mockRejectedValueOnce(noConnection());
    await live.look();
    await settle();
    expect(textsOf(thread)).toEqual(["Why?"]);
    await live.look();
    await settle();
    expect(textsOf(thread)).toEqual(["Why?", "Because"]);
  });
});

describe("what was read", () => {
  test("RT-03.5 a mark of another tab clears the dot and the number, and starts no other mark", async () => {
    const live = await startLive();
    const { omars, panel, requests, summary } = live;
    const otherTab = live.tellingRequestsOf(ada);
    const threadId = await startThread(omars, "Why?", usersTable);
    await startThread(omars, "What is this for?");
    await settle();
    expect(summary.unreadCount).toBe(2);
    const { messages } = await otherTab.readThread(threadId, null);
    await otherTab.markThreadRead(threadId, messages[0]!.id);
    await expectAsReloaded(live);
    expect(panel.listedThreads.map((thread) => thread.isUnread)).toEqual([true, false]);
    expect(summary.unreadCount).toBe(1);
    // It is known as read here, so opening it tells the server nothing.
    const thread = await openThread(panel, threadId);
    await otherTab.markThreadRead(threadId, messages[0]!.id);
    await thread.markRead(messages[0]!);
    expect(requests.markThreadRead).not.toHaveBeenCalled();

    await otherTab.markAllRead(100);
    await expectAsReloaded(live);
    expect(summary.unreadCount).toBe(0);
  });

  test("RT-03.5 a mark from before the newest message leaves the thread unread", async () => {
    const live = await startLive();
    const { omars, panel } = live;
    const threadId = await startThread(omars, "Why?");
    const { messages } = await omars.readThread(threadId, null);
    await answer(omars, threadId, "Anyone?");
    await live.tellingRequestsOf(ada).markThreadRead(threadId, messages[0]!.id);
    await expectAsReloaded(live);
    expect(panel.listedThreads[0]?.isUnread).toBe(true);
  });
});

describe("a mention that comes with a change", () => {
  /** Ada's open thread with two messages of Omar's, both read. */
  async function startWithReadThread() {
    const live = await startLive();
    const { omars, panel, requests } = live;
    const threadId = await startThread(omars, "Why?", usersTable);
    await answer(omars, threadId, "Because");
    const thread = await openThread(panel, threadId);
    await thread.markRead(thread.messages[1]!);
    await live.summary.read();
    await expectAsReloaded(live);
    expect(live.summary.unreadCount).toBe(0);
    vi.mocked(requests.markThreadRead).mockClear();
    const change = async (position: number, text: string) => {
      await omars.changeMessage(threadId, thread.messages[position]!.id, text);
      await expectAsReloaded(live);
    };
    return { ...live, change, thread, threadId };
  }

  for (const position of [0, 1]) {
    test(`DS-09.1 message ${position + 1} is unread until it is seen, and then marked once more`, async () => {
      const live = await startWithReadThread();
      const { change, panel, requests, summary, thread, threadId } = live;
      await change(position, "Ask @{ada}");
      expect(panel.listedThreads[0]?.isUnread).toBe(true);
      expect(summary.unreadCount).toBe(1);
      const message = thread.messages[position]!;
      expect(thread.isToSeeAgain(message, ada.id)).toBe(true);
      expect(requests.markThreadRead).not.toHaveBeenCalled();

      // Seen twice at the same moment.
      await Promise.all([thread.markSeenAgain(message), thread.markSeenAgain(message)]);
      expect(requests.markThreadRead).toHaveBeenCalledTimes(1);
      expect(requests.markThreadRead).toHaveBeenCalledWith(threadId, message.id);
      expect(thread.isToSeeAgain(message, ada.id)).toBe(false);
      // Without a connection the numbers follow by the request's own call.
      await summary.read();
      await expectAsReloaded(live);
      expect(panel.listedThreads[0]?.isUnread).toBe(false);
      expect(summary.unreadCount).toBe(0);
    });
  }

  test("DS-09.1 a mark that did not get through goes out the next time it is seen", async () => {
    const { change, requests, thread } = await startWithReadThread();
    await change(0, "Ask @{ada}");
    const message = thread.messages[0]!;
    vi.mocked(requests.markThreadRead).mockRejectedValueOnce(noConnection());
    await thread.markSeenAgain(message);
    expect(thread.isToSeeAgain(message, ada.id)).toBe(true);
    await thread.markSeenAgain(message);
    expect(thread.isToSeeAgain(message, ada.id)).toBe(false);
  });

  test("DS-09.1 another change of a message with a mention that was seen makes nothing unread", async () => {
    const { change, panel, thread } = await startWithReadThread();
    await change(0, "Ask @{ada}");
    await thread.markSeenAgain(thread.messages[0]!);
    await change(0, "Please ask @{ada}");
    expect(thread.isToSeeAgain(thread.messages[0]!, ada.id)).toBe(false);
    expect(panel.listedThreads[0]?.isUnread).toBe(false);
  });

  test("DS-09.1 a mention that is taken out again leaves nothing unread", async () => {
    const { change, panel, summary, thread } = await startWithReadThread();
    await change(0, "Ask @{ada}");
    await change(0, "Ask nobody");
    expect(thread.isToSeeAgain(thread.messages[0]!, ada.id)).toBe(false);
    expect(panel.listedThreads[0]?.isUnread).toBe(false);
    expect(summary.unreadCount).toBe(0);
  });

  test("DS-09.1 a mark of another tab counts here, and a missed change is found by reading", async () => {
    const live = await startWithReadThread();
    const { change, connection, omars, thread, threadId } = live;
    await change(0, "Ask @{ada}");
    const otherTab = live.tellingRequestsOf(ada);
    await otherTab.markThreadRead(threadId, thread.messages[0]!.id);
    await expectAsReloaded(live);
    expect(thread.isToSeeAgain(thread.messages[0]!, ada.id)).toBe(false);

    connection.isDropping = true;
    await omars.changeMessage(threadId, thread.messages[1]!.id, "Or @{ada}");
    connection.isDropping = false;
    await live.join();
    await expectAsReloaded(live);
    expect(thread.isToSeeAgain(thread.messages[1]!, ada.id)).toBe(true);
  });
});
