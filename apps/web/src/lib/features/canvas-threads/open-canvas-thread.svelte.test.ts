// What is open beside a pin, without a canvas (DS-12.1, DS-12.3), on the pretend server.
import { expect, test, vi } from "vitest";

import {
  heldBack,
  settle,
  startPanel,
  startThread,
} from "#lib/features/discussions/discussions-under-test.ts";

import { OpenCanvasThread } from "./open-canvas-thread.svelte.ts";

async function start() {
  const { omarsRequests, panel } = startPanel("comment", { kind: "canvas_thread" });
  const load = vi.fn(async () => true);
  const closeNewThread = vi.fn();
  const showInTab = vi.fn((threadId: string) => void panel.askForThread(threadId));
  const tellNotLoaded = vi.fn();
  const open = new OpenCanvasThread({
    threads: () => panel,
    load,
    closeNewThread,
    showInTab,
    whenCanvasShown: (then) => then(),
    tellNotLoaded,
  });
  const [firstId, secondId] = [
    await startThread(omarsRequests, "First"),
    await startThread(omarsRequests, "Second"),
  ];
  return { closeNewThread, firstId, load, open, panel, secondId, showInTab, tellNotLoaded };
}

test("DS-12.1 a pin opens its thread, and a new one that is being typed goes", async () => {
  const { closeNewThread, firstId, open, secondId } = await start();
  await open.openPin([firstId]);
  expect(closeNewThread).toHaveBeenCalledTimes(1);
  expect(open.thread?.id).toBe(firstId);
  open.lastSpot = { x: 1, y: 2 };
  await open.openPin([secondId]);
  expect(open.threadIds).toEqual([secondId]);
  // The other one was somewhere else.
  expect(open.lastSpot).toBeNull();
  open.close();
  expect(open.isOpen).toBe(false);
});

test("DS-12.1 of the threads at one spot one is chosen", async () => {
  const { firstId, open, secondId } = await start();
  await open.openPin([firstId, secondId]);
  expect(open.gatheredIds).toEqual([firstId, secondId]);
  expect(open.thread).toBeNull();
  await open.open(secondId);
  expect(open.gatheredIds).toBeNull();
  expect(open.thread?.id).toBe(secondId);
});

test("DS-12.1 while the bubble is loaded the last pin counts, and closing gives it up", async () => {
  const { firstId, load, open, secondId, tellNotLoaded } = await start();
  const loading = heldBack();
  load.mockImplementation(async () => {
    await loading.released;
    return true;
  });
  const openings = [open.open(firstId), open.open(secondId)];
  loading.release();
  await Promise.all(openings);
  expect(open.thread?.id).toBe(secondId);
  open.close();
  const opening = open.open(firstId);
  open.close();
  await opening;
  expect(open.isOpen).toBe(false);

  load.mockResolvedValueOnce(false);
  await open.open(firstId);
  expect(tellNotLoaded).toHaveBeenCalledTimes(1);
  expect(open.isOpen).toBe(false);
});

test("DS-12.3 a thread without room goes on in the Threads tab as it is", async () => {
  const { firstId, open, panel, showInTab } = await start();
  await open.open(firstId);
  const { thread } = open;
  await settle();
  await thread!.resolve();
  open.moveToTab();
  expect(showInTab).toHaveBeenCalledExactlyOnceWith(firstId);
  expect(open.isOpen).toBe(false);
  expect(panel.openThread).toBe(thread);
  expect(thread!.undoOffer.isOpen).toBe(true);
  await settle();
});
