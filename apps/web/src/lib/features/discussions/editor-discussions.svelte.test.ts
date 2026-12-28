// The discussions of the open diagram before and after their panel is loaded (DS-02.1, DS-10.6).
import { expect, test, vi } from "vitest";

import { startPanel, usersTable, wholeDiagram } from "./discussions-under-test.ts";
import { EditorDiscussions } from "./editor-discussions.svelte.ts";
import type { OpenedDiscussions } from "./open-discussions.ts";

function startEditor() {
  const { panel } = startPanel();
  const opened = { discussions: panel, userId: "ada" } as OpenedDiscussions;
  const open = vi.fn<() => Promise<OpenedDiscussions>>(async () => opened);
  const showRightPanelTab = vi.fn();
  const discussions = new EditorDiscussions({
    layout: {
      isRightPanelOpen: false,
      rightPanelTab: "issues",
      setRightPanelOpen: vi.fn(),
      showRightPanelTab,
    },
    selection: { selectedIds: [] },
    index: { get: () => undefined },
    level: () => "comment",
    open,
  });
  return { discussions, open, panel, showRightPanelTab };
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
  expect(panel.isNewThreadFocusWanted).toBe(true);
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
