// The commands and the menu item that open the Discussions tab (DS-02.1, DS-02.2).
import { describe, expect, test, vi } from "vitest";

import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";

import {
  anchorOfSelection,
  createDiscussionCommands,
  createDiscussMenuItems,
  type DiscussionCommandPorts,
} from "./discussion-commands.ts";

const selectOne = "Select one table, group or note to discuss it.";

function startCommands(changes: Partial<DiscussionCommandPorts> = {}) {
  const layout: DiscussionCommandPorts["layout"] = {
    isRightPanelOpen: true,
    rightPanelTab: "issues",
    setRightPanelOpen: (isOpen) => (layout.isRightPanelOpen = isOpen),
    showRightPanelTab: (tab) => {
      layout.rightPanelTab = tab;
      layout.isRightPanelOpen = true;
    },
    areDiscussionBadgesShown: true,
    toggleDiscussionBadges: () =>
      (layout.areDiscussionBadgesShown = !layout.areDiscussionBadgesShown),
  };
  const ports: DiscussionCommandPorts = {
    layout,
    isOffered: () => true,
    canWrite: () => true,
    selectedAnchor: () => ({ kind: "diagram" }),
    startNew: vi.fn<(anchor: DiscussionAnchor) => void>(),
    ...changes,
  };
  const [panelCommand, newCommand, badgesCommand] = createDiscussionCommands(ports);
  return {
    layout,
    startNew: ports.startNew,
    panelCommand: panelCommand!,
    newCommand: newCommand!,
    badgesCommand: badgesCommand!,
    findMenuItem: createDiscussMenuItems(ports),
  };
}

test("DS-02.1 a new discussion is about the one selected object, else the diagram", () => {
  const kinds: Record<string, "table" | "group" | "note"> = { orders: "table", sales: "group" };
  const anchorOf = (selectedIds: string[]) =>
    anchorOfSelection(selectedIds, (objectId) => kinds[objectId]);
  expect(anchorOf([])).toEqual({ kind: "diagram" });
  expect(anchorOf(["orders"])).toEqual({ kind: "table", id: "orders" });
  expect(anchorOf(["sales"])).toEqual({ kind: "group", id: "sales" });
  expect(anchorOf(["gone"])).toEqual({ kind: "diagram" });
  expect(anchorOf(["orders", "sales"])).toBeNull();
});

test("DS-02.2 the panel's command opens it from another tab and from closed, and closes it", () => {
  const { layout, panelCommand } = startCommands();
  panelCommand.run?.();
  expect(layout).toMatchObject({ isRightPanelOpen: true, rightPanelTab: "discussions" });
  expect(panelCommand.isChecked?.()).toBe(true);
  panelCommand.run?.();
  expect(layout.isRightPanelOpen).toBe(false);
  expect(panelCommand.isChecked?.()).toBe(false);
  panelCommand.run?.();
  expect(layout.isRightPanelOpen).toBe(true);
});

test("DS-08.1 the switch hides the badges and shows them again", () => {
  const { badgesCommand, layout } = startCommands();
  expect(badgesCommand).toMatchObject({
    label: "Show discussion badges",
    shortcut: "Mod+Alt+;",
  });
  expect(badgesCommand.isChecked?.()).toBe(true);
  badgesCommand.run?.();
  expect(layout.areDiscussionBadgesShown).toBe(false);
  expect(badgesCommand.isChecked?.()).toBe(false);
});

describe("starting a discussion", () => {
  test("DS-02.1 the menu names what was right-clicked", () => {
    const { findMenuItem, startNew } = startCommands();
    findMenuItem("note", "remark")?.run();
    expect(startNew).toHaveBeenLastCalledWith({ kind: "note", id: "remark" });
    expect(findMenuItem("canvas")).toMatchObject({ label: "Discuss the diagram", problem: null });
    expect(findMenuItem("relationship", "line")).toBeUndefined();
  });

  test("DS-02.1 the empty canvas is the diagram also while a table is selected", () => {
    const { findMenuItem, startNew } = startCommands({
      selectedAnchor: () => ({ kind: "table", id: "orders" }),
    });
    const item = findMenuItem("canvas");
    // The key would start one about the table.
    expect(item?.shortcut).toBeUndefined();
    item?.run();
    expect(startNew).toHaveBeenCalledWith({ kind: "diagram" });
  });

  test("DS-02.1 with several objects selected nothing starts, and it says why", () => {
    const { findMenuItem, newCommand } = startCommands({ selectedAnchor: () => null });
    expect(newCommand.isAvailable?.()).toBe(false);
    expect(newCommand.unavailableReason?.()).toBe(selectOne);
    expect(findMenuItem("tables")).toMatchObject({ label: "Discuss", problem: selectOne });
  });

  test("DS-06.6 with view nothing starts, and the panel still opens", () => {
    const { findMenuItem, newCommand, panelCommand } = startCommands({ canWrite: () => false });
    expect(findMenuItem("table", "orders")).toBeUndefined();
    expect(newCommand.isAvailable?.()).toBe(false);
    expect(newCommand.unavailableReason?.()).toBe("Ask for comment access to start a discussion.");
    expect(panelCommand.isAvailable?.()).toBe(true);
  });

  test("DS-02.1 a diagram the server does not have offers none of it", () => {
    const { badgesCommand, findMenuItem, newCommand, panelCommand } = startCommands({
      isOffered: () => false,
    });
    expect(badgesCommand.isAvailable?.()).toBe(false);
    expect(panelCommand.isAvailable?.()).toBe(false);
    expect(newCommand.isAvailable?.()).toBe(false);
    expect(newCommand.unavailableReason?.()).toBeNull();
    expect(findMenuItem("canvas")).toBeUndefined();
  });
});
