// Whether the editor has an assistant, for whom, and what loads its panel (AI-01.4, AI-01.5, AI-01.7).
import { expect, test, vi } from "vitest";

import type { RightPanelTab } from "#lib/state/layout-state.svelte.ts";
import type { ShownProvider } from "#lib/server-api/shown-provider-client.ts";

import { EditorAssistant, type EditorAssistantPorts } from "./editor-assistant.svelte.ts";
import type { OpenedAssistant } from "./open-assistant.ts";

const adasProvider: ShownProvider = {
  accountId: "ada",
  provider: { host: "api.example.com", model: "example-model" },
  messagesLeft: null,
};

function startEditor(changedPorts: Partial<EditorAssistantPorts> = {}) {
  const access = { mayEdit: true };
  const server = { shownProvider: adasProvider as ShownProvider | null, canUseOwnKey: false };
  const openOwnKeySettings = vi.fn();
  const chats: { close: () => void; dropAnswer: () => void }[] = [];
  const open = vi.fn<EditorAssistantPorts["open"]>(async ({ accountId }) => {
    const chat = { close: vi.fn(), dropAnswer: vi.fn() };
    chats.push(chat);
    return { chat, accountId } as unknown as OpenedAssistant;
  });
  const layout = {
    isRightPanelOpen: false,
    rightPanelTab: "issues" as RightPanelTab,
    setRightPanelOpen(isOpen: boolean) {
      this.isRightPanelOpen = isOpen;
    },
    showRightPanelTab(tab: RightPanelTab) {
      this.rightPanelTab = tab;
      this.isRightPanelOpen = true;
    },
  };
  const assistant = new EditorAssistant({
    layout,
    tableCount: () => 3,
    mayEdit: () => access.mayEdit,
    isSaved: () => true,
    whenStored: async () => 1,
    selectedTableIds: () => [],
    changeReview: () => {
      throw new Error("No review here");
    },
    readDiagram: async () => new ArrayBuffer(0),
    followDiagram: () => () => {},
    arrange: async () => true,
    undoHistory: {
      nextSteps: () => ({ undoStep: null, redoStep: null }),
      follow: () => () => {},
      undo: async () => {},
    },
    readAssistantAccess: async () => ({ ...server }),
    openOwnKeySettings,
    forgetChat: async () => {},
    open,
    ...changedPorts,
  });
  const offeredCommands = () =>
    assistant.commands.filter((command) => command.isOffered?.()).map(({ id }) => id);
  return { access, assistant, chats, layout, offeredCommands, open, openOwnKeySettings, server };
}

test("AI-01.4 without an assistant there is no command, and nothing is loaded", async () => {
  const { assistant, offeredCommands, open, server } = startEditor();
  expect(offeredCommands()).toEqual([]);
  server.shownProvider = null;
  await assistant.findProvider();
  await assistant.load();
  expect(assistant.isOffered).toBe(false);
  expect(offeredCommands()).toEqual([]);
  expect(open).not.toHaveBeenCalled();
});

test("AI-01.4 without an answer from the server there is none either", async () => {
  const { assistant } = startEditor({
    readAssistantAccess: () => Promise.reject(new Error("away")),
  });
  await assistant.findProvider();
  expect(assistant.isOffered).toBe(false);
});

test("AI-13.6 where only a key of one's own would bring one, one command opens the settings and nothing is loaded", async () => {
  const { access, assistant, offeredCommands, open, openOwnKeySettings, server } = startEditor();
  server.shownProvider = null;
  server.canUseOwnKey = true;
  await assistant.findProvider();
  await assistant.load();
  expect(assistant.isOffered).toBe(false);
  expect(offeredCommands()).toEqual(["assistant.useOwnKey"]);
  assistant.commands.find(({ id }) => id === "assistant.useOwnKey")?.run?.();
  expect(openOwnKeySettings).toHaveBeenCalledTimes(1);
  expect(open).not.toHaveBeenCalled();
  assistant.followAccount(true);
  expect(offeredCommands()).toEqual([]);
  assistant.followAccount(false);
  await vi.waitFor(() => expect(offeredCommands()).toEqual(["assistant.useOwnKey"]));
  access.mayEdit = false;
  expect(offeredCommands()).toEqual([]);
});

test("AI-01.5 it is there only while the person may edit", async () => {
  const { access, assistant, offeredCommands } = startEditor();
  await assistant.findProvider();
  expect(offeredCommands()).toEqual([
    "assistant.ask",
    "view.assistant",
    "assistant.generateSchema",
    "assistant.reviewSchema",
    "assistant.explainSchema",
    "assistant.addTables",
  ]);
  access.mayEdit = false;
  expect(assistant.isOffered).toBe(false);
  expect(offeredCommands()).toEqual([]);
});

test("AI-01.7 the commands open the tab, and the one of the AI menu wants the focus in it", async () => {
  const { assistant, layout } = startEditor();
  await assistant.findProvider();
  const [ask, view] = assistant.commands;
  view?.run?.();
  expect(layout).toMatchObject({ isRightPanelOpen: true, rightPanelTab: "assistant" });
  expect(view?.isChecked?.()).toBe(true);
  expect(assistant.opening.isFocusWanted).toBe(false);
  view?.run?.();
  expect(layout.isRightPanelOpen).toBe(false);
  for (let count = 0; count < 2; count += 1) {
    ask?.run?.();
    expect(layout.isRightPanelOpen).toBe(true);
    expect(assistant.opening.isFocusWanted).toBe(true);
  }
});

test("AI-04.2 the badge of a table opens the tab with its first finding, while the person may edit", async () => {
  const first = { answerId: "review", position: 2 };
  const { access, assistant, layout } = startEditor({
    open: async ({ accountId }) => {
      const tablesWithFindings = [{ tableId: "posts", findingCount: 3, first }];
      const chat = { close: vi.fn(), dropAnswer: vi.fn(), tablesWithFindings };
      return { chat, accountId } as unknown as OpenedAssistant;
    },
  });
  await assistant.findProvider();
  expect(assistant.findingCounts.size).toBe(0);
  await assistant.load();
  expect([...assistant.findingCounts]).toEqual([["posts", 3]]);
  assistant.showFindingOf("users");
  expect(layout.isRightPanelOpen).toBe(false);
  assistant.showFindingOf("posts");
  expect(layout).toMatchObject({ isRightPanelOpen: true, rightPanelTab: "assistant" });
  expect(assistant.opening.askedFinding).toEqual(first);
  // Whoever opens the tab again did not ask for it.
  assistant.opening.noteTabGone();
  expect(assistant.opening.askedFinding).toBeNull();
  access.mayEdit = false;
  assistant.showFindingOf("posts");
  expect(assistant.opening.askedFinding).toBeNull();
});

test("AI-01.7 the panel is loaded when it is asked for, and once", async () => {
  const { assistant, open } = startEditor();
  await assistant.findProvider();
  expect(open).not.toHaveBeenCalled();
  await Promise.all([assistant.load(), assistant.load()]);
  await assistant.load();
  expect(open).toHaveBeenCalledTimes(1);
  expect(assistant.opened).not.toBeNull();
});

test("AI-01.7 after a failure the next try loads it", async () => {
  const { assistant, open } = startEditor();
  await assistant.findProvider();
  open.mockRejectedValueOnce(new Error("no network"));
  await assistant.load();
  expect(assistant.hasFailed).toBe(true);
  await assistant.load();
  expect(assistant.hasFailed).toBe(false);
  expect(assistant.opened).not.toBeNull();
});

test("AI-01.6 while another account is signed in there is no assistant, and only the same person gets the chat back", async () => {
  const { assistant, chats, server } = startEditor();
  await assistant.findProvider();
  await assistant.load();
  const opened = assistant.opened;

  assistant.followAccount(true);
  expect(assistant.isOffered).toBe(false);
  assistant.followAccount(false);
  await vi.waitFor(() => expect(assistant.isOffered).toBe(true));
  expect(assistant.opened).toBe(opened);

  assistant.followAccount(true);
  server.shownProvider = { ...adasProvider, accountId: "omar" };
  assistant.followAccount(false);
  await vi.waitFor(() => expect(assistant.isOffered).toBe(true));
  expect(assistant.opened).toBeNull();
  expect(chats[0]?.close).toHaveBeenCalledTimes(1);
});

test("AI-01.6 a changed provider is read again for the same account only", async () => {
  const { assistant, open, server } = startEditor();
  await assistant.findProvider();
  await assistant.load();
  const { readProvider } = open.mock.calls[0]![1];
  const provider = { host: "models.example.com", model: "other-model" };
  server.shownProvider = { ...adasProvider, provider };
  expect(await readProvider()).toEqual(provider);
  server.shownProvider = { ...adasProvider, accountId: "omar", provider };
  expect(await readProvider()).toBeNull();
  server.shownProvider = null;
  expect(await readProvider()).toBeNull();
});

test("AI-09.3 a diagram that is gone takes the chat of whoever is signed in with it", async () => {
  const forgetChat = vi.fn<EditorAssistantPorts["forgetChat"]>(async () => {});
  const { assistant, server } = startEditor({ forgetChat });
  await assistant.forgetGoneDiagram();
  expect(forgetChat.mock.calls).toEqual([["ada"]]);
  server.shownProvider = null;
  await assistant.forgetGoneDiagram();
  expect(forgetChat).toHaveBeenCalledTimes(1);
});

test("a panel that comes after the editor was left is closed at once", async () => {
  const { assistant, chats } = startEditor();
  await assistant.findProvider();
  const loading = assistant.load();
  assistant.close();
  await loading;
  expect(assistant.opened).toBeNull();
  expect(chats[0]?.close).toHaveBeenCalledTimes(1);
});
