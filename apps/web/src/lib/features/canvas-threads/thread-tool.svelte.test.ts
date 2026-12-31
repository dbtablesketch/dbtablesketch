// The Thread tool without a canvas (DS-11), on the pretend server of the discussions.
import { expect, test, vi } from "vitest";

import {
  heldBack,
  noConnection,
  startPanel,
  usersTable,
} from "#lib/features/discussions/discussions-under-test.ts";

import type { NewPin } from "./pin-places.ts";
import { ThreadTool, type CanvasWithTool } from "./thread-tool.svelte.ts";

const onUsers: NewPin = { anchor: usersTable, pin: { x: 20, y: 30 } };
const spot = { x: 120, y: 230 };

function startTool() {
  const { panel, requests } = startPanel();
  const canvas: CanvasWithTool = { tool: "select" };
  const access = { canPlace: true };
  const load = vi.fn(async () => true);
  const showPins = vi.fn();
  const showStarted = vi.fn();
  const openStarted = vi.fn();
  const closeOpenThread = vi.fn();
  const tellNotLoaded = vi.fn();
  const tool = new ThreadTool({
    canvas: () => canvas,
    canPlace: () => access.canPlace,
    load,
    whenCanvasShown: (then) => then(),
    showPins,
    threads: () => panel,
    showStarted,
    openStarted,
    closeOpenThread,
    tellNotLoaded,
  });
  return {
    access,
    canvas,
    closeOpenThread,
    load,
    openStarted,
    panel,
    requests,
    showPins,
    showStarted,
    tellNotLoaded,
    tool,
  };
}

/** The tool with a pin on `users` and this text beside it. */
async function startWithText(text: string) {
  const started = startTool();
  await started.tool.choose();
  started.tool.put(onUsers, spot);
  started.tool.draft!.text = text;
  return started;
}

test("DS-11.1 the tool is chosen once it is loaded, and not over a tool chosen meanwhile", async () => {
  const { canvas, load, showPins, tellNotLoaded, tool } = startTool();
  const loading = heldBack();
  load.mockImplementationOnce(async () => {
    await loading.released;
    return true;
  });
  const choosing = tool.choose();
  expect(canvas.tool).toBe("select");
  canvas.tool = "pan";
  loading.release();
  await choosing;
  expect(canvas.tool).toBe("pan");

  load.mockResolvedValueOnce(false);
  await tool.choose();
  expect(canvas.tool).toBe("pan");
  expect(tellNotLoaded).toHaveBeenCalledTimes(1);
  expect(showPins).not.toHaveBeenCalled();

  await tool.choose();
  expect(tool.isChosen).toBe(true);
  // A new pin has to be seen among the others (DS-13.5).
  expect(showPins).toHaveBeenCalledTimes(1);
});

test("DS-11.1 a click elsewhere takes an empty pin away, and typed text keeps it", async () => {
  const { requests, tool } = startTool();
  await tool.choose();
  const free: NewPin = { anchor: { kind: "diagram" }, pin: spot };
  expect(tool.put(onUsers, spot)).toBe(true);
  expect(tool.draft?.anchor).toEqual(usersTable);
  expect(tool.put(free, spot)).toBe(false);
  expect(tool.newPin).toBeNull();

  tool.put(onUsers, spot);
  tool.draft!.text = "Half a thought";
  expect(tool.put(free, spot)).toBe(false);
  expect(tool.newPin).toEqual(onUsers);
  tool.close();
  expect(tool.put(free, spot)).toBe(true);
  expect(tool.draft?.text).toBe("Half a thought");
  expect(requests.startThread).not.toHaveBeenCalled();
});

test("DS-11.1 Send stores the thread with its pin and goes back to the Select tool", async () => {
  const { canvas, panel, requests, showStarted, tool } = await startWithText("Who is in here?");
  const started = await tool.send();
  expect(requests.startThread).toHaveBeenCalledWith(
    expect.objectContaining({
      anchor: usersTable,
      pin: { x: 20, y: 30 },
      text: "Who is in here?",
    }),
  );
  expect(showStarted).toHaveBeenCalledWith(started, { x: 20, y: 30 });
  expect(tool.newPin).toBeNull();
  expect(canvas.tool).toBe("select");
  expect(panel.drafts.hasUnsentText).toBe(false);
  // The panel stays as it was.
  expect(panel.shown.kind).toBe("list");
});

test("DS-11.1 what was not stored stays, and shows again when it was closed meanwhile", async () => {
  const { canvas, requests, tool } = await startWithText("Who is in here?");
  vi.mocked(requests.startThread).mockRejectedValueOnce(noConnection());
  const sending = tool.send();
  tool.close();
  expect(await sending).toBeNull();
  expect(tool.newPin).toEqual(onUsers);
  expect(tool.draft?.text).toBe("Who is in here?");
  expect(tool.draft?.problem?.reason).toBe("No connection.");
  expect(canvas.tool).toBe("thread");

  // Sent again from the same place it is the same thread.
  await tool.send();
  const [first, second] = vi.mocked(requests.startThread).mock.calls;
  expect(second?.[0].threadId).toBe(first?.[0].threadId);
});

test("DS-05.5 DS-11.2 without its object the thread goes out from a free pin at the same spot", async () => {
  const { requests, tool } = await startWithText("Who is in here?");
  tool.lastSpot = { x: 140, y: 260 };
  await tool.sendFromFreePin();
  expect(requests.startThread).toHaveBeenCalledWith(
    expect.objectContaining({ anchor: { kind: "diagram" }, pin: { x: 140, y: 260 } }),
  );
});

test("DS-11.4 with view the tool goes, and typed text stays to be copied", async () => {
  const { access, canvas, tool } = await startWithText("");
  access.canPlace = false;
  expect(tool.isChosen).toBe(false);
  expect(tool.takeAway()).toBe(true);
  expect(canvas.tool).toBe("select");
  expect(tool.newPin).toBeNull();
  expect(tool.takeAway()).toBe(false);
  await tool.choose();
  expect(canvas.tool).toBe("select");

  access.canPlace = true;
  await tool.choose();
  tool.put(onUsers, spot);
  tool.draft!.text = "Who is in here?";
  access.canPlace = false;
  tool.takeAway();
  expect(tool.newPin).toEqual(onUsers);
  expect(tool.draft?.text).toBe("Who is in here?");
});

test("DS-12.1 a stored thread opens in place of its field, but not once the field was closed", async () => {
  const { closeOpenThread, openStarted, tool } = await startWithText("Who is in here?");
  expect(closeOpenThread).toHaveBeenCalledTimes(1);
  const started = await tool.send();
  expect(openStarted).toHaveBeenCalledExactlyOnceWith(started);

  await tool.choose();
  tool.put(onUsers, spot);
  tool.draft!.text = "And since when?";
  const sending = tool.send();
  tool.close();
  expect(await sending).not.toBeNull();
  expect(openStarted).toHaveBeenCalledTimes(1);
});
