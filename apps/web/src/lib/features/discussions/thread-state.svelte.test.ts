// One open thread on the pretend server (DS-01.6, DS-02.6, DS-03.5, DS-04, DS-06.5).
import { describe, expect, test, vi } from "vitest";

import { newObjectId } from "#lib/core";

import {
  answer,
  heldBack,
  noConnection,
  omar,
  openThread,
  settle,
  startPanel,
  startThread,
  textsOf,
} from "./discussions-under-test.ts";

/** Ada's panel with a thread of Omar's open. */
async function startWithThread(text = "Why?") {
  const started = startPanel();
  const threadId = await startThread(started.omarsRequests, text);
  const thread = await openThread(started.panel, threadId);
  return { ...started, threadId, thread };
}

describe("reading", () => {
  test("DS-02.6 older messages come in front, and stay when the thread is read again", async () => {
    const { panel, omarsRequests } = startPanel();
    const threadId = await startThread(omarsRequests, "1");
    for (let number = 2; number <= 250; number += 1) {
      await answer(omarsRequests, threadId, String(number));
    }
    const thread = await openThread(panel, threadId);
    const numbersFrom = (first: number, last: number) =>
      Array.from({ length: last - first + 1 }, (_, index) => first + index);
    const shownNumbers = () => thread.messages.map((message) => message.number);
    expect(shownNumbers()).toEqual(numbersFrom(151, 250));
    await thread.showOlder();
    expect(shownNumbers()).toEqual(numbersFrom(51, 250));
    await answer(omarsRequests, threadId, "251");
    await thread.load();
    expect(shownNumbers()).toEqual(numbersFrom(51, 251));
    await thread.showOlder();
    expect(shownNumbers()).toEqual(numbersFrom(1, 251));
    expect(thread.view).toMatchObject({ olderCursor: null });

    // More than a page came in between: what is missing is read by going back again.
    for (let number = 252; number <= 400; number += 1) {
      await answer(omarsRequests, threadId, String(number));
    }
    await thread.load();
    expect(shownNumbers()).toEqual(numbersFrom(301, 400));
    await thread.showOlder();
    expect(shownNumbers()).toEqual(numbersFrom(201, 400));
  });

  test("DS-02.5 a thread that does not exist is gone, and a failure can be tried again", async () => {
    const { panel, requests, omarsRequests } = startPanel();
    await panel.showThread(newObjectId());
    expect(panel.openThread?.view).toEqual({ kind: "gone" });
    expect(requests.readThread).toHaveBeenCalledTimes(1);
    // What cannot be an id is asked for nowhere.
    await panel.showThread("../../auth/session");
    expect(panel.openThread?.view).toEqual({ kind: "gone" });
    expect(requests.readThread).toHaveBeenCalledTimes(1);
    const threadId = await startThread(omarsRequests, "Why?");
    vi.mocked(requests.readThread).mockRejectedValueOnce(noConnection());
    await panel.showThread(threadId);
    expect(panel.openThread?.view).toMatchObject({
      kind: "failed",
      problem: { reason: "No connection." },
    });
    await panel.openThread?.load();
    expect(panel.openThread?.view.kind).toBe("ready");
  });

  test("DS-02.6 what shows stays when it cannot be read again", async () => {
    const { thread, requests } = await startWithThread();
    vi.mocked(requests.readThread).mockRejectedValueOnce(noConnection());
    await thread.load();
    expect(textsOf(thread)).toEqual(["Why?"]);
    expect(thread.readProblem?.reason).toBe("No connection.");
    await thread.load();
    expect(thread.readProblem).toBeNull();
  });
});

describe("sending", () => {
  test("DS-01.3 a sent message stands at the end until it is the server's", async () => {
    const { thread, requests, serverRequests, omarsRequests, threadId } = await startWithThread();
    const { released, release } = heldBack();
    vi.mocked(requests.addMessage).mockImplementationOnce(async (...sent) => {
      await released;
      return serverRequests.addMessage(...sent);
    });
    thread.answer.text = "Because";
    const sending = thread.send();
    expect(thread.sendingMessage?.text).toBe("Because");
    expect(textsOf(thread)).toEqual(["Why?"]);
    await answer(omarsRequests, threadId, "Anyone?");
    release();
    expect(await sending).toBe(true);
    expect(thread.sendingMessage).toBeNull();
    expect(thread.answer.text).toBe("");
    await settle();
    expect(textsOf(thread)).toEqual(["Why?", "Anyone?", "Because"]);
  });

  test("DS-01.6 a lost answer is tried again with the same ids and doubles nothing", async () => {
    const { thread, requests, serverRequests } = await startWithThread();
    vi.mocked(requests.addMessage).mockImplementationOnce(async (...sent) => {
      await serverRequests.addMessage(...sent);
      throw noConnection();
    });
    thread.answer.text = "Because";
    expect(await thread.send()).toBe(false);
    expect(thread.answer.text).toBe("Because");
    expect(thread.answer.problem?.reason).toBe("No connection.");
    expect(await thread.send()).toBe(true);
    await settle();
    expect(textsOf(thread)).toEqual(["Why?", "Because"]);
    const [firstSent, secondSent] = vi.mocked(requests.addMessage).mock.calls;
    expect(secondSent).toEqual(firstSent);
  });

  test("DS-01.6 a text that fails after the thread was left waits in it", async () => {
    const { panel, thread, threadId, requests } = await startWithThread();
    const { released, release } = heldBack();
    vi.mocked(requests.addMessage).mockImplementationOnce(async () => {
      await released;
      throw noConnection();
    });
    thread.answer.text = "Because";
    const sending = thread.send();
    panel.showList();
    release();
    await sending;
    const reopened = await openThread(panel, threadId);
    expect(reopened).not.toBe(thread);
    expect(reopened.answer.text).toBe("Because");
    expect(reopened.answer.problem?.reason).toBe("No connection.");
  });

  test("DS-01.6 a text that is stored after the thread was left shows in it", async () => {
    const { panel, thread, threadId, requests, serverRequests } = await startWithThread();
    const { released, release } = heldBack();
    vi.mocked(requests.addMessage).mockImplementationOnce(async (...sent) => {
      await released;
      return serverRequests.addMessage(...sent);
    });
    thread.answer.text = "Because";
    const sending = thread.send();
    panel.showList();
    const reopened = await openThread(panel, threadId);
    expect(reopened.sendingMessage?.text).toBe("Because");
    release();
    await sending;
    await settle();
    expect(textsOf(reopened)).toEqual(["Why?", "Because"]);
    expect(reopened.sendingMessage).toBeNull();
  });
});

describe("changing and deleting", () => {
  test("DS-01.6 a changed message has its new text and the time", async () => {
    const { panel, requests } = startPanel();
    const thread = await openThread(panel, await startThread(requests, "**Why**?"));
    const [message] = thread.messages;
    thread.startChange(message!);
    expect(thread.changeOf(message!.id)?.text).toBe("**Why**?");
    expect(await thread.saveChange(message!.id)).toBe(true);
    expect(requests.changeMessage).not.toHaveBeenCalled();

    thread.startChange(message!);
    thread.changeOf(message!.id)!.text = "How?";
    vi.mocked(requests.changeMessage).mockRejectedValueOnce(noConnection());
    expect(await thread.saveChange(message!.id)).toBe(false);
    expect(thread.changeOf(message!.id)?.text).toBe("How?");
    expect(await thread.saveChange(message!.id)).toBe(true);
    expect(thread.changeOf(message!.id)).toBeNull();
    expect(textsOf(thread)).toEqual(["How?"]);
    expect(thread.messages[0]?.editedAt).not.toBeNull();
  });

  test("DS-01.6 the new text of a message that was deleted meanwhile can still be had", async () => {
    const { panel, server, requests, omarsRequests } = startPanel();
    const threadId = await startThread(omarsRequests, "Why?");
    await answer(requests, threadId, "Because");
    const thread = await openThread(panel, threadId);
    const message = thread.messages[1]!;
    thread.startChange(message);
    thread.changeOf(message.id)!.text = "Because of the index";
    expect(thread.changesOutOfView).toEqual([]);
    await server.requestsOf(omar, "edit").deleteMessage(threadId, message.id);
    expect(await thread.saveChange(message.id)).toBe(false);
    await thread.load();
    expect(textsOf(thread)).toEqual(["Why?"]);
    expect(thread.changesOutOfView.map(({ draft }) => draft.text)).toEqual([
      "Because of the index",
    ]);
  });

  test("DS-06.5 a deleted first message keeps its place, a later one goes", async () => {
    const { panel, requests, omarsRequests } = startPanel();
    const threadId = await startThread(requests, "Why?");
    await answer(omarsRequests, threadId, "Because");
    await answer(requests, threadId, "I see");
    const thread = await openThread(panel, threadId);
    expect(await thread.deleteMessage(thread.messages[2]!)).toBe(true);
    expect(textsOf(thread)).toEqual(["Why?", "Because"]);
    expect(await thread.deleteMessage(thread.messages[0]!)).toBe(true);
    expect(textsOf(thread)).toEqual([null, "Because"]);
    expect(await thread.deleteMessage(thread.messages[1]!)).toBe(false);
    expect(thread.deleteProblem?.code).toBe("forbidden");
    expect(textsOf(thread)).toEqual([null, "Because"]);
  });

  test("DS-06.4 a refused deletion shows the answer that somebody else gave meanwhile", async () => {
    const { panel, requests, omarsRequests } = startPanel();
    const threadId = await startThread(requests, "Why?");
    const thread = await openThread(panel, threadId);
    await answer(omarsRequests, threadId, "Because");
    expect(await thread.deleteThread()).toBe(false);
    expect(thread.deleteProblem?.code).toBe("forbidden");
    await settle();
    expect(textsOf(thread)).toEqual(["Why?", "Because"]);
  });

  test("DS-06.5 the last message takes the thread along and leads back to the list", async () => {
    const { panel, requests } = startPanel();
    const thread = await openThread(panel, await startThread(requests, "Why?"));
    await panel.load();
    expect(await thread.deleteMessage(thread.messages[0]!)).toBe(true);
    await settle();
    expect(panel.shown.kind).toBe("list");
    expect(panel.listedThreads).toEqual([]);
  });

  test("DS-06.5 a deleted thread with an unsent answer stays until the panel goes back", async () => {
    const { panel, requests } = startPanel();
    const thread = await openThread(panel, await startThread(requests, "Why?"));
    thread.answer.text = "Because";
    expect(await thread.deleteThread()).toBe(true);
    expect(panel.openThread?.view.kind).toBe("gone");
    expect(panel.openThread?.answer.text).toBe("Because");
    panel.showList();
    expect(panel.drafts.hasUnsentText).toBe(false);
  });

  test("RT-03.4 what is known of a deleted thread stays when the panel reads again", async () => {
    const { panel, requests, omarsRequests } = startPanel();
    const threadId = await startThread(omarsRequests, "Why?");
    const thread = await openThread(panel, threadId);
    thread.answer.text = "Because";
    await omarsRequests.deleteThread(threadId);
    thread.takeEvent({
      type: "discussion",
      kind: "thread_deleted",
      discussion_count: 2,
      thread_id: threadId,
      user_id: "omar",
      user_name: "Omar",
    });
    const gone = { kind: "gone", deletedBy: "Omar", isAnswerKept: true };
    expect(thread.view).toEqual(gone);
    vi.mocked(requests.readThread).mockClear();
    // Also once the field was emptied, which is still the one that is written in.
    thread.answer.text = "";
    await panel.load();
    expect(thread.view).toEqual(gone);
    expect(requests.readThread).not.toHaveBeenCalled();
  });

  test("RT-03.4 a thread that a reading finds deleted keeps the text, without a name", async () => {
    const { panel, omarsRequests } = startPanel();
    const threadId = await startThread(omarsRequests, "Why?");
    const thread = await openThread(panel, threadId);
    thread.answer.text = "Because";
    await omarsRequests.deleteThread(threadId);
    await panel.load();
    expect(thread.view).toEqual({ kind: "gone", deletedBy: null, isAnswerKept: true });
    expect(thread.answer.text).toBe("Because");
  });
});

describe("resolving", () => {
  test("DS-04.4 Undo is offered for 10 seconds and opens the thread again", async () => {
    const { thread, clock } = await startWithThread();
    await thread.resolve();
    expect(thread.thread).toMatchObject({ status: "resolved", resolvedBy: { name: "Ada" } });
    clock.setForward(9_999);
    expect(thread.undoOffer.isOpen).toBe(true);
    clock.setForward(1);
    expect(thread.undoOffer.isOpen).toBe(false);

    await thread.reopen();
    await thread.resolve();
    expect(thread.undoOffer.isOpen).toBe(true);
    await thread.reopen();
    expect(thread.thread?.status).toBe("open");
    expect(thread.undoOffer.isOpen).toBe(false);
    expect(clock.waitingCount).toBe(0);
  });

  test("DS-04.4 the offer ends when the thread is left", async () => {
    const { panel, thread, threadId, clock } = await startWithThread();
    await thread.resolve();
    panel.showList();
    expect(thread.undoOffer.isOpen).toBe(false);
    expect(clock.waitingCount).toBe(0);
    expect((await openThread(panel, threadId)).undoOffer.isOpen).toBe(false);
  });

  test("DS-04.2 DS-04.4 an answer opens the thread again and ends the offer", async () => {
    const { thread, threadId, omarsRequests } = await startWithThread();
    await thread.resolve();
    thread.answer.text = "One more thing";
    await thread.send();
    expect(thread.thread).toMatchObject({ status: "open", resolvedBy: null, resolvedAt: null });
    expect(thread.undoOffer.isOpen).toBe(false);

    await thread.resolve();
    await answer(omarsRequests, threadId, "And another");
    await thread.load();
    expect(thread.thread?.status).toBe("open");
    expect(thread.undoOffer.isOpen).toBe(false);
  });

  test("DS-04.4 a thread that the server answers as open offers no Undo", async () => {
    const { thread, requests } = await startWithThread();
    vi.mocked(requests.setThreadStatus).mockResolvedValueOnce(thread.thread!);
    await thread.resolve();
    expect(thread.thread?.status).toBe("open");
    expect(thread.undoOffer.isOpen).toBe(false);
  });

  test("DS-04.4 a thread that is left while it is being resolved offers nothing", async () => {
    const { panel, thread, requests, serverRequests, clock } = await startWithThread();
    const { released, release } = heldBack();
    vi.mocked(requests.setThreadStatus).mockImplementationOnce(async (...sent) => {
      await released;
      return serverRequests.setThreadStatus(...sent);
    });
    const resolving = thread.resolve();
    panel.showList();
    release();
    await resolving;
    expect(thread.undoOffer.isOpen).toBe(false);
    expect(clock.waitingCount).toBe(0);
  });

  test("DS-04.1 a failed Resolve says why and leaves the thread open", async () => {
    const { thread, requests } = await startWithThread();
    vi.mocked(requests.setThreadStatus).mockRejectedValueOnce(noConnection());
    await thread.resolve();
    expect(thread.thread?.status).toBe("open");
    expect(thread.statusProblem?.reason).toBe("No connection.");
    expect(thread.undoOffer.isOpen).toBe(false);
  });
});

test("DS-03.5 a mark goes out once for a message, and again after a failure", async () => {
  const { panel, thread, threadId, requests, omarsRequests } = await startWithThread();
  await panel.load();
  await answer(omarsRequests, threadId, "Anyone?");
  await panel.load();
  expect(panel.listedThreads[0]?.isUnread).toBe(true);
  const newest = thread.messages[1]!;
  vi.mocked(requests.markThreadRead).mockRejectedValueOnce(noConnection());
  await thread.markRead(newest);
  expect(panel.listedThreads[0]?.isUnread).toBe(true);
  await Promise.all([thread.markRead(newest), thread.markRead(newest)]);
  expect(panel.listedThreads[0]?.isUnread).toBe(false);
  await thread.markRead(newest);
  await thread.markRead(thread.messages[0]!);
  expect(requests.markThreadRead).toHaveBeenCalledTimes(2);
  await panel.load();
  expect(panel.listedThreads[0]?.isUnread).toBe(false);
});
