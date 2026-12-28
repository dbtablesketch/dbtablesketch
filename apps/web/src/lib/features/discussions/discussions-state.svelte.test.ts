// The panel's list and what it opens, on the pretend server (DS-02.3, DS-02.6, DS-03.6).
import { describe, expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import {
  answer,
  emptyListPage,
  heldBack,
  noConnection,
  openThread,
  settle,
  startPanel,
  startThread,
  textsOf,
  usersTable,
  wholeDiagram,
} from "./discussions-under-test.ts";

/** Ada's panel over this many threads of Omar's; the ids are in the order they were started. */
async function startWithThreads(threadCount: number) {
  const started = startPanel();
  await started.panel.load();
  const threadIds: string[] = [];
  for (let number = 1; number <= threadCount; number += 1) {
    threadIds.push(await startThread(started.omarsRequests, `Question ${number}`));
  }
  await started.panel.load();
  vi.mocked(started.requests.listThreads).mockClear();
  const listedIds = () => started.panel.listedThreads.map((thread) => thread.id);
  return { ...started, threadIds, listedIds };
}

describe("pages of the list", () => {
  test("DS-02.6 the next page goes on where the first one ended", async () => {
    const { panel, threadIds, listedIds, requests } = await startWithThreads(120);
    const newestFirst = threadIds.toReversed();
    expect(listedIds()).toEqual(newestFirst.slice(0, 50));
    await panel.showMore();
    expect(listedIds()).toEqual(newestFirst.slice(0, 100));
    await panel.showMore();
    expect(listedIds()).toEqual(newestFirst);
    await panel.showMore();
    expect(requests.listThreads).toHaveBeenCalledTimes(2);
  });

  test("DS-02.6 a thread that gets a message between two pages is listed once, on top", async () => {
    const { panel, threadIds, listedIds, omarsRequests } = await startWithThreads(60);
    const newestFirst = threadIds.toReversed();
    // One of the page that is still to come, and one that shows already.
    const [lowThread, shownThread] = [newestFirst[55]!, newestFirst[10]!];
    await answer(omarsRequests, lowThread, "Anyone?");
    await answer(omarsRequests, shownThread, "Me too");
    await panel.showMore();
    const others = newestFirst.filter((id) => id !== lowThread && id !== shownThread);
    expect(listedIds()).toEqual([shownThread, lowThread, ...others]);
    expect(panel.listedThreads[1]?.answerCount).toBe(1);
  });

  test("DS-02.6 reading again keeps the list as long as it was", async () => {
    const { panel, listedIds, omarsRequests } = await startWithThreads(120);
    await panel.showMore();
    const newThread = await startThread(omarsRequests, "One more");
    await panel.load();
    expect(listedIds()).toHaveLength(100);
    expect(listedIds()[0]).toBe(newThread);
  });

  test("DS-02.6 a page that fails is asked for again only by the person", async () => {
    const { panel, listedIds, requests } = await startWithThreads(60);
    vi.mocked(requests.listThreads).mockRejectedValueOnce(noConnection());
    await panel.showMore();
    expect(panel.moreProblem?.reason).toBe("No connection.");
    expect(listedIds()).toHaveLength(50);
    await panel.showMore();
    expect(requests.listThreads).toHaveBeenCalledTimes(1);
    await panel.showMore(true);
    expect(panel.moreProblem).toBeNull();
    expect(listedIds()).toHaveLength(60);
  });

  test("DS-03.2 the server gives the threads of one object, wherever they are in the list", async () => {
    const { panel, omarsRequests, requests } = startPanel();
    const threadId = await startThread(omarsRequests, "Why?", usersTable);
    for (let number = 1; number <= 110; number += 1) {
      await startThread(omarsRequests, `Question ${number}`);
    }
    await panel.load();
    await panel.showStatus("resolved");
    vi.mocked(requests.listThreads).mockClear();
    panel.askForThreadsOf({ kind: "table", id: "users" });
    await vi.waitFor(() => expect(panel.list.kind).toBe("ready"));
    // A badge counts open discussions.
    expect(panel.status).toBe("open");
    expect(panel.isFocusWanted).toBe(true);
    expect(panel.listedThreads.map((thread) => thread.id)).toEqual([threadId]);
    expect(requests.listThreads).toHaveBeenCalledTimes(1);

    await panel.listThreadsOf(null);
    expect(panel.listedThreads).toHaveLength(50);
  });
});

describe("answers that come too late", () => {
  test("DS-02.3 the list of a tab that was left is dropped", async () => {
    const { panel, listedIds, requests, omarsRequests, threadIds } = await startWithThreads(2);
    await omarsRequests.setThreadStatus(threadIds[0]!, "resolved");
    const { released, release } = heldBack();
    vi.mocked(requests.listThreads).mockImplementationOnce(async () => {
      await released;
      return emptyListPage;
    });
    const showingResolved = panel.showStatus("resolved");
    expect(panel.list.kind).toBe("loading");
    await panel.showStatus("open");
    release();
    await showingResolved;
    expect(panel.status).toBe("open");
    expect(listedIds()).toEqual([threadIds[1]]);
    expect(panel.isReading).toBe(false);
    await panel.showStatus("resolved");
    expect(listedIds()).toEqual([threadIds[0]]);
  });

  test("DS-02.3 a thread that was left changes nothing in the one that is open", async () => {
    const { panel, requests, serverRequests, threadIds } = await startWithThreads(2);
    const { released, release } = heldBack();
    vi.mocked(requests.readThread).mockImplementationOnce(async (...asked) => {
      await released;
      return serverRequests.readThread(...asked);
    });
    const showingFirst = panel.showThread(threadIds[0]!);
    const leftThread = panel.openThread;
    await panel.showThread(threadIds[1]!);
    release();
    await showingFirst;
    expect(leftThread?.view.kind).toBe("loading");
    expect(panel.openThread?.id).toBe(threadIds[1]);
    expect(textsOf(panel.openThread!)).toEqual(["Question 2"]);
  });

  test("DS-04.1 a reading from before a Resolve does not open the thread again", async () => {
    const { panel, requests, serverRequests, threadIds } = await startWithThreads(1);
    const thread = await openThread(panel, threadIds[0]!);
    const { released, release } = heldBack();
    vi.mocked(requests.readThread).mockImplementationOnce(async (...asked) => {
      const page = await serverRequests.readThread(...asked);
      await released;
      return page;
    });
    const reading = thread.load();
    await settle();
    await thread.resolve();
    release();
    await reading;
    expect(thread.thread?.status).toBe("resolved");
    expect(thread.undoOffer.isOpen).toBe(true);
  });
});

describe("what fails", () => {
  test("DS-02.3 a list that cannot be read says why, and a list that shows stays", async () => {
    const { panel, requests, omarsRequests } = startPanel();
    await startThread(omarsRequests, "Why?");
    vi.mocked(requests.listThreads).mockRejectedValueOnce(noConnection());
    await panel.load();
    expect(panel.list).toMatchObject({ kind: "failed", problem: { reason: "No connection." } });
    await panel.load();
    expect(panel.listedThreads).toHaveLength(1);
    vi.mocked(requests.listThreads).mockRejectedValueOnce(noConnection());
    await panel.load();
    expect(panel.listedThreads).toHaveLength(1);
    expect(panel.readProblem?.reason).toBe("No connection.");
    await panel.load();
    expect(panel.readProblem).toBeNull();
  });
});

describe("a new thread", () => {
  test("DS-01.6 a lost answer is tried again with the same ids and opens the one thread", async () => {
    const { panel, requests, serverRequests } = startPanel();
    vi.mocked(requests.startThread).mockImplementationOnce(async (newThread) => {
      await serverRequests.startThread(newThread);
      throw noConnection();
    });
    panel.showNewThread(usersTable);
    panel.newThread.text = "Why?";
    expect(await panel.startThread()).toBe(false);
    expect(panel.shown.kind).toBe("new-thread");
    expect(panel.newThread.text).toBe("Why?");
    expect(panel.newThread.problem?.reason).toBe("No connection.");
    expect(await panel.startThread()).toBe(true);
    const [firstSent, secondSent] = vi.mocked(requests.startThread).mock.calls;
    expect(secondSent).toEqual(firstSent);
    expect(panel.openThread?.thread?.anchor).toEqual(usersTable);
    expect(textsOf(panel.openThread!)).toEqual(["Why?"]);
    await settle();
    expect(panel.listedThreads).toHaveLength(1);
    expect(panel.newThread.text).toBe("");
  });

  test("DS-02.1 a thread about an object waits until the server has it, one about the diagram does not", async () => {
    const { released, release } = heldBack();
    const { panel, requests } = startPanel("edit", { whenDiagramStored: () => released });
    panel.showNewThread(wholeDiagram);
    panel.newThread.text = "What is this for?";
    expect(await panel.startThread()).toBe(true);

    panel.showNewThread(usersTable);
    panel.newThread.text = "Why?";
    const isStarted = panel.startThread();
    await settle();
    expect(requests.startThread).toHaveBeenCalledTimes(1);
    expect(panel.newThread.sending?.text).toBe("Why?");
    release();
    expect(await isStarted).toBe(true);
    expect(panel.openThread?.thread?.anchor).toEqual(usersTable);
  });

  test("DS-02.1 text that is not sent stays when the thread is to be about something else", async () => {
    const { panel, requests } = startPanel();
    panel.showNewThread(usersTable);
    panel.newThread.text = "Why?";
    vi.mocked(requests.startThread).mockRejectedValueOnce(noConnection());
    await panel.startThread();
    panel.showList();
    panel.showNewThread(wholeDiagram);
    expect(panel.newThread.text).toBe("Why?");
    await panel.startThread();
    const [firstSent, secondSent] = vi.mocked(requests.startThread).mock.calls;
    expect(secondSent?.[0].anchor).toEqual(wholeDiagram);
    expect(secondSent?.[0].threadId).not.toBe(firstSent?.[0].threadId);
  });

  test("DS-02.3 a thread that is stored after the field was left does not open by itself", async () => {
    const { panel, requests, serverRequests } = startPanel();
    await panel.load();
    const { released, release } = heldBack();
    vi.mocked(requests.startThread).mockImplementationOnce(async (newThread) => {
      await released;
      return serverRequests.startThread(newThread);
    });
    panel.showNewThread(usersTable);
    panel.newThread.text = "Why?";
    const starting = panel.startThread();
    panel.showList();
    release();
    await starting;
    await settle();
    expect(panel.shown.kind).toBe("list");
    expect(panel.listedThreads).toHaveLength(1);
  });
});

test("DS-02.3 the list behind an open thread keeps its length and hears of an answer", async () => {
  const { panel, listedIds, threadIds } = await startWithThreads(60);
  await panel.showMore();
  const thread = await openThread(panel, threadIds[0]!);
  thread.answer.text = "Because";
  await thread.send();
  await settle();
  panel.showList();
  expect(listedIds()).toHaveLength(60);
  expect(listedIds()[0]).toBe(threadIds[0]);
});

test("DS-03.6 Mark all as read takes the count that was seen, never a fresh one", async () => {
  const { panel, requests, omarsRequests, threadIds } = await startWithThreads(3);
  expect(panel.listedThreads.every((thread) => thread.isUnread)).toBe(true);
  await answer(omarsRequests, threadIds[0]!, "Not seen yet");
  await panel.markAllRead();
  expect(requests.markAllRead).toHaveBeenCalledWith(3);
  expect(panel.listedThreads.map((thread) => [thread.id, thread.isUnread])).toEqual([
    [threadIds[0], true],
    [threadIds[2], false],
    [threadIds[1], false],
  ]);

  vi.mocked(requests.markAllRead).mockRejectedValueOnce(noConnection());
  await panel.markAllRead();
  expect(panel.markAllReadProblem?.reason).toBe("No connection.");
});

describe("a first message whose object is gone", () => {
  const noObject = () =>
    new AuthRequestError({ code: "anchor_not_found", message: "No such object.", status: 422 });

  test("DS-05.5 the text stays and goes out about the whole diagram with the same ids", async () => {
    const { panel, requests } = startPanel();
    vi.mocked(requests.startThread).mockRejectedValueOnce(noObject());
    panel.showNewThread(usersTable);
    panel.newThread.text = "Why?";
    expect(await panel.startThread()).toBe(false);
    expect(panel.newThread.problem?.code).toBe("anchor_not_found");
    expect(panel.newThread.text).toBe("Why?");

    expect(await panel.startThreadOfDiagram()).toBe(true);
    const [first, second] = vi.mocked(requests.startThread).mock.calls.map(([sent]) => sent);
    expect(second).toEqual({ ...first, anchor: wholeDiagram });
    expect(panel.openThread?.thread?.anchor).toEqual(wholeDiagram);
    expect(panel.newThread.text).toBe("");
  });

  test("DS-05.5 a discussion about another object begins without the problem", async () => {
    const { panel, requests } = startPanel();
    vi.mocked(requests.startThread).mockRejectedValueOnce(noObject());
    panel.showNewThread(usersTable);
    panel.newThread.text = "Why?";
    await panel.startThread();
    panel.showNewThread(usersTable);
    expect(panel.newThread.problem).not.toBeNull();
    panel.showNewThread({ kind: "table", id: "orders" });
    expect(panel.newThread.problem).toBeNull();
    expect(panel.newThread.text).toBe("Why?");
  });
});
