// Moving, connecting and freeing pins without a canvas (DS-13.3), on the pretend server.
import { expect, test, vi } from "vitest";

import { DiscussionSummary } from "#lib/features/discussions/discussion-summary.svelte.ts";
import {
  heldBack,
  noConnection,
  settle,
  startPanel,
  startThread,
  usersTable,
} from "#lib/features/discussions/discussions-under-test.ts";
import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { PinMoves, type PlacesOnCanvas } from "./move-pin.svelte.ts";
import { newPinAt } from "./pin-places.ts";

const usersBox = { x: 100, y: 200, width: 240, height: 180 };
const free = { kind: "diagram" } as const;
const users = { kind: "table", id: "users" } as const;

/** A canvas at 100% whose corner is the zero of the diagram, with the table users on it. */
const canvas: PlacesOnCanvas = {
  spotOfThread: () => ({ x: 120, y: 230 }),
  boxOfObject: (objectId) => (objectId === "users" ? usersBox : null),
  spotAt: ({ clientX, clientY }) => ({ x: clientX, y: clientY }),
  pinAt: (spot) => newPinAt(spot, [{ kind: "table", id: "users", box: usersBox }], []),
  viewCenter: () => ({ x: 0, y: 0 }),
};

async function start() {
  const started = startPanel("comment", {
    kind: "canvas_thread",
    words: canvasThreadMessages.words,
  });
  const { omarsRequests, panel, requests } = started;
  const threadId = await startThread(omarsRequests, "Who is in here?", usersTable);
  const summary = new DiscussionSummary({
    readSummary: () => requests.readSummary(),
    canRead: () => true,
  });
  const opened = {
    discussions: startPanel().panel,
    canvasThreads: panel,
    canvasThreadWords: canvasThreadMessages.words,
  };
  const load = vi.fn<() => Promise<typeof opened | null>>(async () => opened);
  const tell = vi.fn();
  const tellNotLoaded = vi.fn();
  const pinMoves = new PinMoves({
    load,
    opened: () => opened,
    summary,
    findObject: () => ({ state: "there", name: "users" }),
    whenCanvasShown: (then) => then(),
    tell,
    tellNotLoaded,
  });
  return { ...started, load, opened, pinMoves, tell, tellNotLoaded, threadId };
}

test("DS-13.3 a drop is stored with the place of the pin, without a word and without reading the thread", async () => {
  const { pinMoves, requests, tell, threadId } = await start();
  await pinMoves.move(threadId, { anchor: free, pin: { x: 7, y: 8 } });
  await settle();
  expect(requests.attachThread).toHaveBeenCalledExactlyOnceWith(threadId, free, { x: 7, y: 8 });
  expect(requests.readThread).not.toHaveBeenCalled();
  expect(tell).not.toHaveBeenCalled();
});

test("DS-13.3 moved again before it is stored, only the last place goes to the server", async () => {
  const { pinMoves, requests, threadId } = await start();
  const { released, release } = heldBack();
  vi.mocked(requests.attachThread).mockImplementationOnce(async () => {
    await released;
    throw noConnection();
  });
  const places = [1, 2, 3].map((x) => ({ anchor: free, pin: { x, y: 0 } }));
  const first = pinMoves.move(threadId, places[0]!);
  await settle();
  const others = places.slice(1).map((place) => pinMoves.move(threadId, place));
  await settle();
  expect(requests.attachThread).toHaveBeenCalledTimes(1);
  release();
  await Promise.all([first, ...others]);
  expect(vi.mocked(requests.attachThread).mock.calls.map(([, , pin]) => pin?.x)).toEqual([1, 3]);
});

test("DS-13.3 a click connects where it was, and a key or the list at the top right corner", async () => {
  const { pinMoves, requests, tell, threadId } = await start();
  const stopCanvas = pinMoves.useCanvas(canvas);
  await pinMoves.connect(threadId, users, { clientX: 150, clientY: 260 });
  expect(requests.attachThread).toHaveBeenLastCalledWith(threadId, users, { x: 50, y: 60 });
  expect(tell).toHaveBeenLastCalledWith("The thread is connected to the table users", false);
  await pinMoves.connect(threadId, users, null);
  expect(requests.attachThread).toHaveBeenLastCalledWith(threadId, users, { x: 240, y: 0 });

  expect(pinMoves.objectAt({ clientX: 150, clientY: 260 })).toEqual(users);
  expect(pinMoves.objectAt({ clientX: 5, clientY: 5 })).toBeNull();
  expect(pinMoves.canConnectTo(users)).toBe(true);
  expect(pinMoves.canConnectTo({ kind: "note", id: "users" })).toBe(false);
  // A group without tables is not drawn.
  expect(pinMoves.canConnectTo({ kind: "group", id: "empty" })).toBe(false);
  stopCanvas();
  expect(pinMoves.hasCanvas).toBe(false);
});

test("DS-13.3 Disconnect leaves the pin where it is, and waits for the canvas", async () => {
  const { pinMoves, requests, tell, threadId } = await start();
  pinMoves.disconnect(threadId);
  await settle();
  expect(requests.attachThread).not.toHaveBeenCalled();
  pinMoves.useCanvas(canvas);
  await settle();
  expect(requests.attachThread).toHaveBeenCalledExactlyOnceWith(threadId, free, { x: 120, y: 230 });
  expect(tell).toHaveBeenLastCalledWith("The thread is not connected any more", false);
});

test("DS-13.3 a refusal is told, also after a drag, and nothing without the code", async () => {
  const { load, pinMoves, requests, tell, tellNotLoaded, threadId } = await start();
  const onUsers = { anchor: users, pin: { x: 1, y: 1 } };
  vi.mocked(requests.attachThread).mockRejectedValueOnce(
    new AuthRequestError({ code: "anchor_not_found", message: "No such object.", status: 422 }),
  );
  await pinMoves.move(threadId, onUsers);
  expect(tell).toHaveBeenLastCalledWith(
    "The saved diagram does not have the table users. The thread stays where it was.",
    true,
  );
  vi.mocked(requests.attachThread).mockRejectedValueOnce(noConnection());
  await pinMoves.move(threadId, onUsers);
  expect(tell).toHaveBeenLastCalledWith("No connection.", true);
  load.mockResolvedValueOnce(null);
  await pinMoves.move(threadId, onUsers);
  expect(tellNotLoaded).toHaveBeenCalledTimes(1);
  expect(requests.attachThread).toHaveBeenCalledTimes(2);
});

test("DS-13.3 one thing is chosen at a time, and closing the bubble ends choosing for its pin", async () => {
  const { opened, panel, pinMoves, threadId } = await start();
  await panel.showBesidePin(threadId);
  const thread = panel.threadBesidePin!;
  opened.discussions.attachMode.start(thread);
  pinMoves.startConnecting(thread);
  expect(opened.discussions.attachMode.thread).toBeNull();
  expect(pinMoves.isConnecting).toBe(true);
  panel.closeBesidePin();
  expect(pinMoves.isConnecting).toBe(false);
});
