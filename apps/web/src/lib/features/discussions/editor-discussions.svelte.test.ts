// The discussions of the open diagram before and after their panel is loaded (DS-02.1, DS-10.6).
import type { IndexEntry } from "@dbtablesketch/core-protocol";
import { expect, test, vi } from "vitest";

import { newObjectId } from "#lib/core";
import type { CanvasWithTool } from "#lib/features/canvas-threads/thread-tool.svelte.ts";
import type { PinnedThread } from "#lib/server-api/discussions-client.ts";
import type { RightPanelTab } from "#lib/state/layout-state.svelte.ts";

import {
  settle,
  startPanel,
  startThread,
  usersTable,
  wholeDiagram,
} from "./discussions-under-test.ts";
import { EditorDiscussions } from "./editor-discussions.svelte.ts";
import type { OpenedDiscussions } from "./open-discussions.ts";
import { joinedAt } from "./telling-server-under-test.ts";

function startEditor() {
  const { omarsRequests, panel, requests } = startPanel();
  const access = { isEnded: false };
  const diagram = { entries: new Map<string, IndexEntry>(), isLoaded: true };
  const { panel: canvasThreads } = startPanel("comment", { kind: "canvas_thread" });
  const opened = { discussions: panel, canvasThreads, userId: "ada" } as OpenedDiscussions;
  const open = vi.fn<(onChange: () => void) => Promise<OpenedDiscussions>>(async () => opened);
  const showRightPanelTab = vi.fn();
  const canvas: CanvasWithTool = { tool: "select" };
  const cannotPlace = vi.fn();
  const layout = {
    isRightPanelOpen: false,
    rightPanelTab: "issues" as RightPanelTab,
    setRightPanelOpen: vi.fn(),
    showRightPanelTab,
    areDiscussionBadgesShown: true,
    toggleDiscussionBadges: vi.fn(),
    areThreadsShown: true,
    setThreadsShown: vi.fn((areShown: boolean) => (layout.areThreadsShown = areShown)),
  };
  const discussions = new EditorDiscussions({
    layout,
    selection: { selectedIds: [] },
    index: { get: (id) => diagram.entries.get(id), groupRegionOf: () => null },
    isIndexLoaded: () => diagram.isLoaded,
    level: () => "comment",
    isAccessEnded: () => access.isEnded,
    readSummary: requests.readSummary,
    canvas: () => canvas,
    whenCanvasShown: (then) => then(),
    loadNewThread: async () => {},
    tellOfThreadTool: { notLoaded: vi.fn(), cannotPlace },
    loadThreadBubble: async () => {},
    tellThreadNotLoaded: vi.fn(),
    tellOfPin: vi.fn(),
    open,
  });
  return {
    access,
    canvas,
    canvasThreads,
    diagram,
    discussions,
    layout,
    omarsRequests,
    open,
    panel,
    requests,
    showRightPanelTab,
  };
}

test("DS-10.6 the panel is loaded when it is first asked for, and once", async () => {
  const { discussions, open } = startEditor();
  expect(open).not.toHaveBeenCalled();
  await Promise.all([discussions.load(), discussions.load()]);
  await discussions.load();
  expect(open).toHaveBeenCalledTimes(1);
  expect(discussions.opened).not.toBeNull();
});

test("DS-02.1 what was asked for while the panel loads is there once it is loaded", async () => {
  const { discussions, panel, showRightPanelTab } = startEditor();
  discussions.startNew(wholeDiagram);
  discussions.startNew(usersTable);
  expect(showRightPanelTab).toHaveBeenCalledWith("discussions");
  await vi.waitFor(() => expect(discussions.opened).not.toBeNull());
  expect(panel.shown.kind).toBe("new-thread");
  expect(panel.newThread.anchor).toEqual(usersTable);
  expect(panel.isFocusWanted).toBe(true);
});

test("DS-02.5 a link opens its discussion once the panel is loaded, and at once after that", async () => {
  const { discussions, panel, showRightPanelTab } = startEditor();
  const [firstId, secondId] = [newObjectId(), newObjectId()];
  discussions.showThread(firstId);
  expect(showRightPanelTab).toHaveBeenCalledWith("discussions");
  await vi.waitFor(() => expect(discussions.opened).not.toBeNull());
  expect(panel.openThread?.id).toBe(firstId);
  expect(panel.isFocusWanted).toBe(true);
  discussions.showThread(secondId);
  expect(panel.openThread?.id).toBe(secondId);
});

test("DS-02.1 after a failed load trying again still opens what was asked for", async () => {
  const { discussions, open, panel } = startEditor();
  open.mockRejectedValueOnce(new Error("No connection."));
  discussions.startNew(usersTable);
  await vi.waitFor(() => expect(discussions.hasFailed).toBe(true));
  expect(discussions.opened).toBeNull();
  await discussions.load();
  expect(discussions.hasFailed).toBe(false);
  expect(panel.newThread.anchor).toEqual(usersTable);
});

test("DS-06.6 nothing can be written once the diagram is out of reach", () => {
  const { access, discussions } = startEditor();
  expect(discussions.level).toBe("comment");
  expect(discussions.end).toBeNull();
  access.isEnded = true;
  expect(discussions.level).toBe("view");
  expect(discussions.end).toBe("access_ended");
});

test("RT-04.4 another account can write nothing, and the same person goes on where they were", async () => {
  const { discussions, open, panel } = startEditor();
  await discussions.load();
  panel.newThread.text = "Why?";
  discussions.followAccount(true);
  expect(discussions.level).toBe("view");
  expect(discussions.end).toBe("other_account");
  expect(discussions.hasUnsentText).toBe(true);

  open.mockResolvedValueOnce({
    discussions: startPanel().panel,
    canvasThreads: startPanel().panel,
    userId: "ada",
  } as OpenedDiscussions);
  discussions.followAccount(false);
  expect(discussions.hasUnsentText).toBe(true);
  await vi.waitFor(() => expect(discussions.opened).not.toBeNull());
  expect(discussions.level).toBe("comment");
  expect(discussions.opened?.discussions).toBe(panel);
});

test("RT-04.4 an account that stays gets a panel of its own, without what the other typed", async () => {
  const { discussions, open, panel } = startEditor();
  await discussions.load();
  panel.newThread.text = "Why?";
  discussions.followAccount(true);
  const omarsPanel = startPanel().panel;
  open.mockResolvedValueOnce({
    discussions: omarsPanel,
    canvasThreads: startPanel().panel,
    userId: "omar",
  } as OpenedDiscussions);
  discussions.followAccount(false);
  await vi.waitFor(() => expect(discussions.opened?.userId).toBe("omar"));
  expect(discussions.opened?.discussions).toBe(omarsPanel);
  expect(discussions.hasUnsentText).toBe(false);
});

test("DS-03.1 the objects with open discussions have badges, and the whole diagram has none", async () => {
  const { discussions, omarsRequests } = startEditor();
  await startThread(omarsRequests, "Why?", usersTable);
  await startThread(omarsRequests, "What is this for?");
  await discussions.summary.read();
  expect(discussions.discussedObjects).toEqual([
    { anchor: usersTable, openCount: 1, unreadCount: 0 },
  ]);
});

test("DS-03.2 a badge opens the panel with the discussions of its object", async () => {
  const { discussions, omarsRequests, panel, showRightPanelTab } = startEditor();
  const threadId = await startThread(omarsRequests, "Why?", usersTable);
  await startThread(omarsRequests, "What is this for?");
  discussions.showThreadsOf({ kind: "table", id: "users" });
  expect(showRightPanelTab).toHaveBeenCalledWith("discussions");
  await vi.waitFor(() => expect(panel.listedThreads.map(({ id }) => id)).toEqual([threadId]));
});

test("DS-03.4 the numbers of another account are forgotten and none are read for it", async () => {
  const { discussions, omarsRequests, requests } = startEditor();
  await startThread(omarsRequests, "Why?", usersTable);
  await discussions.summary.read();
  discussions.followAccount(true);
  expect(discussions.discussedObjects).toEqual([]);
  vi.mocked(requests.readSummary).mockClear();
  await discussions.summary.read();
  await settle();
  expect(requests.readSummary).not.toHaveBeenCalled();
});

test("RT-03.1 with a live connection an own write asks for no numbers by itself", async () => {
  const { discussions, open, requests } = startEditor();
  await discussions.load();
  const [[onChange]] = open.mock.calls as [[() => void]];
  onChange();
  await settle();
  expect(requests.readSummary).toHaveBeenCalledTimes(1);
  discussions.live.take(joinedAt(0));
  await settle();
  onChange();
  await settle();
  // The numbers were as new as the connection.
  expect(requests.readSummary).toHaveBeenCalledTimes(1);
  discussions.live.take(null);
  onChange();
  await settle();
  expect(requests.readSummary).toHaveBeenCalledTimes(2);
});

test.each(["before", "after"])(
  "DS-03.7 a live connection that joins %s the diagram is there makes no second request",
  async (order) => {
    const { discussions, requests } = startEditor();
    const join = () => discussions.live.take(joinedAt(0));
    const steps = [join, () => discussions.readWhenOpened()];
    for (const takeStep of order === "before" ? steps : steps.reverse()) {
      takeStep();
      await settle();
    }
    expect(requests.readSummary).toHaveBeenCalledTimes(1);
    // Opened again, such as after a restored version, it has other objects.
    discussions.readWhenOpened();
    await settle();
    expect(requests.readSummary).toHaveBeenCalledTimes(2);
  },
);

const usersEntry = { id: "users", kind: "table", name: "users", schema_name: null } as IndexEntry;

test("DS-05.1 DS-05.2 an object is there, deleted with its last name, and there again", () => {
  const { diagram, discussions } = startEditor();
  const find = () => discussions.findObject("table", "users");
  diagram.entries.set("users", usersEntry);
  expect(find()).toEqual({ state: "there", name: "users" });
  discussions.noteDeleted([usersEntry]);
  diagram.entries.delete("users");
  expect(find()).toEqual({ state: "deleted", lastName: "users", deletedBy: null });
  diagram.entries.set("users", { ...usersEntry, name: "people" });
  expect(find()).toEqual({ state: "there", name: "people" });
});

test("DS-13.2 without the canvas a pin's spot is noted when its table is deleted", async () => {
  const { diagram, discussions, requests } = startEditor();
  const thread: PinnedThread = {
    id: newObjectId(),
    anchor: usersTable,
    lastAnchorName: null,
    pin: { x: 20, y: 30 },
    lastSpot: null,
    status: "open",
    startedBy: null,
    answerCount: 0,
    isUnread: false,
  };
  const answered = await requests.readSummary();
  vi.mocked(requests.readSummary).mockResolvedValue({ ...answered, canvasThreads: [thread] });
  await discussions.summary.read();
  const drawnEntry = { ...usersEntry, x: 100, y: 200, w: 240, h: 180 } as IndexEntry;
  diagram.entries.set("users", drawnEntry);
  discussions.noteDeleted([drawnEntry]);
  diagram.entries.delete("users");
  expect(discussions.pinMoves.seenSpots.spotOf(thread)).toEqual({ x: 120, y: 230 });
});

test("DS-05.1 nothing is called deleted while the diagram is being loaded", () => {
  const { diagram, discussions } = startEditor();
  diagram.isLoaded = false;
  expect(discussions.findObject("table", "users")).toEqual({ state: "unknown" });
  diagram.isLoaded = true;
  expect(discussions.findObject("table", "users")).toEqual({
    state: "deleted",
    lastName: null,
    deletedBy: null,
  });
});

test("DS-05.5 who deleted the object of a first message is known", async () => {
  const { discussions, panel } = startEditor();
  expect(discussions.newThreadObjectId).toBeNull();
  await discussions.load();
  expect(discussions.newThreadObjectId).toBeNull();
  panel.showNewThread(usersTable);
  expect(discussions.newThreadObjectId).toBe("users");
  discussions.noteDeleted([usersEntry]);
  discussions.noteWhoDeleted("users", "Omar");
  expect(discussions.findObject("table", "users")).toEqual({
    state: "deleted",
    lastName: "users",
    deletedBy: "Omar",
  });
});

test("DS-11.1 a canvas thread shows its pin as soon as it is stored, and its text is asked about before", async () => {
  const { canvas, canvasThreads, discussions, requests } = startEditor();
  await discussions.summary.read();
  await discussions.threadTool.choose();
  expect(canvas.tool).toBe("thread");
  expect(requests.startThread).not.toHaveBeenCalled();
  const pin = { x: 20, y: 30 };
  discussions.threadTool.put({ anchor: usersTable, pin }, { x: 120, y: 230 });
  expect(discussions.newCanvasThreadObjectId).toBe("users");
  discussions.threadTool.draft!.text = "Who is in here?";
  expect(discussions.hasUnsentText).toBe(true);

  const started = await discussions.threadTool.send();
  expect(discussions.pinnedThreads).toEqual([
    expect.objectContaining({ id: started?.thread.id, anchor: usersTable, pin, isUnread: false }),
  ]);
  expect(discussions.hasUnsentText).toBe(false);
  expect(discussions.newCanvasThreadObjectId).toBeNull();
  await vi.waitFor(() => expect(canvasThreads.threadBesidePin?.id).toBe(started?.thread.id));
});

test("DS-12.6 a link opens a canvas thread at its pin, and anything else in the Discussions tab", async () => {
  const { canvasThreads, discussions, panel, requests, showRightPanelTab } = startEditor();
  const pinnedThread: PinnedThread = {
    id: newObjectId(),
    anchor: wholeDiagram,
    lastAnchorName: null,
    pin: { x: 1, y: 2 },
    lastSpot: null,
    status: "open",
    startedBy: null,
    answerCount: 0,
    isUnread: true,
  };
  vi.mocked(requests.readSummary).mockResolvedValueOnce({
    anchors: [],
    unreadCount: 0,
    canvasThreads: [pinnedThread],
    unreadCanvasThreadCount: 1,
    discussionCount: 1,
  });
  await discussions.showLinked(pinnedThread.id);
  expect(discussions.openCanvasThread.threadIdToShow).toBe(pinnedThread.id);
  await vi.waitFor(() => expect(canvasThreads.threadBesidePin?.id).toBe(pinnedThread.id));
  expect(showRightPanelTab).not.toHaveBeenCalled();

  const discussionId = newObjectId();
  await discussions.showLinked(discussionId);
  expect(showRightPanelTab).toHaveBeenCalledWith("discussions");
  expect(panel.openThread?.id).toBe(discussionId);
  // The numbers that the editor has already say which it is.
  expect(requests.readSummary).toHaveBeenCalledTimes(1);
});

test("DS-12.5 a command shows and hides the Threads tab", () => {
  const { discussions, showRightPanelTab } = startEditor();
  const command = discussions.commands.find(({ id }) => id === "view.threads");
  expect(command?.label).toBe("Threads");
  command?.run?.();
  expect(showRightPanelTab).toHaveBeenCalledWith("threads");
});

test("DS-13.5 a command hides and shows the pins", () => {
  const { discussions, layout } = startEditor();
  const command = discussions.commands.find(({ id }) => id === "view.threadPins");
  expect(command?.label).toBe("Show threads");
  expect(command?.isChecked?.()).toBe(true);
  command?.run?.();
  expect(layout.areThreadsShown).toBe(false);
  expect(command?.isChecked?.()).toBe(false);
  command?.run?.();
  expect(layout.areThreadsShown).toBe(true);
});

test("DS-13.5 choosing the Thread tool shows hidden pins", async () => {
  const { discussions, layout } = startEditor();
  layout.areThreadsShown = false;
  await discussions.threadTool.choose();
  expect(layout.areThreadsShown).toBe(true);
});

test("DS-13.5 a thread counts as opened beside its pin, and in the Threads tab while that shows", async () => {
  const { canvasThreads, discussions, layout } = startEditor();
  await discussions.load();
  expect(discussions.openedThreadIds).toEqual([]);
  void canvasThreads.showThread("in-the-tab");
  expect(discussions.openedThreadIds).toEqual([]);
  layout.isRightPanelOpen = true;
  layout.rightPanelTab = "threads";
  expect(discussions.openedThreadIds).toEqual(["in-the-tab"]);
  await discussions.openCanvasThread.open("beside-its-pin");
  expect(discussions.openedThreadIds).toEqual(["beside-its-pin", "in-the-tab"]);
});
