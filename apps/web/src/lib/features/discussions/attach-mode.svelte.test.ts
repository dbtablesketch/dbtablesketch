// Attaching a discussion to something else on the pretend server (DS-05.3).
import { describe, expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import {
  heldBack,
  noConnection,
  openThread,
  settle,
  startPanel,
  startThread,
  usersTable,
} from "./discussions-under-test.ts";

const salesGroup = { kind: "group", id: "sales" } as const;
const staying = { mayWrite: true, isOffline: false };

/** Ada's panel with a thread about the table users open, and what she was told. */
async function startWithThread(whenDiagramStored?: () => Promise<void>) {
  const tellOfAttaching = vi.fn();
  const started = startPanel("comment", { tellOfAttaching, whenDiagramStored });
  const threadId = await startThread(started.omarsRequests, "Who is in here?", usersTable);
  const thread = await openThread(started.panel, threadId);
  return { ...started, threadId, thread, tellOfAttaching, attachMode: started.panel.attachMode };
}

describe("choosing", () => {
  test("DS-05.3 the chosen object has the thread, and the mode is over at once", async () => {
    const { attachMode, thread, threadId, requests, tellOfAttaching } = await startWithThread();
    attachMode.start(thread);
    expect(attachMode.thread).toBe(thread);
    const chosen = attachMode.choose(salesGroup, "Sales");
    expect(attachMode.thread).toBeNull();
    expect(thread.isAttaching).toBe(true);
    await chosen;
    expect(requests.attachThread).toHaveBeenCalledExactlyOnceWith(threadId, salesGroup);
    expect(thread.thread?.anchor).toEqual(salesGroup);
    expect(thread.isAttaching).toBe(false);
    expect(tellOfAttaching).toHaveBeenCalledExactlyOnceWith(
      "The discussion is attached to the group Sales",
      false,
    );
  });

  test("DS-05.3 the list follows, and nothing is asked for without the mode", async () => {
    const { attachMode, thread, panel, requests } = await startWithThread();
    await attachMode.choose(salesGroup, "Sales");
    expect(requests.attachThread).not.toHaveBeenCalled();
    attachMode.start(thread);
    await attachMode.choose(salesGroup, "Sales");
    await settle();
    expect(panel.listedThreads.map(({ anchor }) => anchor)).toEqual([salesGroup]);
  });

  test("DS-05.3 a table that was just drawn is stored first, the whole diagram needs no waiting", async () => {
    const { released, release } = heldBack();
    const whenDiagramStored = vi.fn(() => released);
    const { attachMode, thread, requests } = await startWithThread(whenDiagramStored);
    attachMode.start(thread);
    const chosen = attachMode.choose({ kind: "table", id: "new" }, "new");
    await settle();
    expect(requests.attachThread).not.toHaveBeenCalled();
    release();
    await chosen;
    expect(requests.attachThread).toHaveBeenCalledTimes(1);
    await attachMode.detach(thread);
    expect(whenDiagramStored).toHaveBeenCalledTimes(1);
    expect(thread.thread?.anchor).toEqual({ kind: "diagram" });
  });
});

describe("ending without a choice", () => {
  test("DS-05.3 Cancel and leaving the thread end it without a word", async () => {
    const { attachMode, thread, panel, tellOfAttaching } = await startWithThread();
    attachMode.start(thread);
    attachMode.cancel();
    expect(attachMode.thread).toBeNull();
    attachMode.start(thread);
    panel.showList();
    expect(attachMode.thread).toBeNull();
    expect(tellOfAttaching).not.toHaveBeenCalled();
  });

  test("DS-05.3 a lowered level and a lost connection end it with a sentence", async () => {
    const { attachMode, thread, tellOfAttaching } = await startWithThread();
    expect(attachMode.endUnless({ mayWrite: false, isOffline: true })).toBe(false);
    attachMode.start(thread);
    expect(attachMode.endUnless(staying)).toBe(false);
    expect(attachMode.thread).toBe(thread);
    expect(tellOfAttaching).not.toHaveBeenCalled();

    expect(attachMode.endUnless({ ...staying, mayWrite: false })).toBe(true);
    expect(attachMode.thread).toBeNull();
    expect(tellOfAttaching).toHaveBeenLastCalledWith(
      "You can no longer write here. The discussion stays where it was.",
      true,
    );
    attachMode.start(thread);
    expect(attachMode.endUnless({ ...staying, isOffline: true })).toBe(true);
    expect(tellOfAttaching).toHaveBeenLastCalledWith(
      "The connection was lost. The discussion stays where it was.",
      true,
    );
  });
});

describe("when the server does not do it", () => {
  test("DS-05.3 an object that is gone, and any other failure, leave the thread where it was", async () => {
    const { attachMode, thread, requests, tellOfAttaching } = await startWithThread();
    vi.mocked(requests.attachThread).mockRejectedValueOnce(
      new AuthRequestError({ code: "anchor_not_found", message: "No such object.", status: 422 }),
    );
    attachMode.start(thread);
    await attachMode.choose(salesGroup, "Sales");
    expect(tellOfAttaching).toHaveBeenLastCalledWith(
      "The saved diagram does not have the group Sales. The discussion stays where it was.",
      true,
    );
    vi.mocked(requests.attachThread).mockRejectedValueOnce(noConnection());
    await attachMode.detach(thread);
    expect(tellOfAttaching).toHaveBeenLastCalledWith("No connection.", true);
    expect(thread.thread?.anchor).toEqual(usersTable);
    expect(thread.isAttaching).toBe(false);
  });

  test("DS-05.3 a thread that somebody deleted meanwhile is gone", async () => {
    const { attachMode, thread, threadId, server } = await startWithThread();
    await server.requestsOf({ id: "eve", name: "Eve" }, "admin").deleteThread(threadId);
    attachMode.start(thread);
    await attachMode.choose(salesGroup, "Sales");
    await settle();
    expect(thread.view).toEqual({ kind: "gone", deletedBy: null, isAnswerKept: false });
  });
});
