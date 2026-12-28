// The discussions of the open diagram before and after their panel is loaded (DS-02.1, DS-10.6).
import { expect, test, vi } from "vitest";

import { newObjectId } from "#lib/core";

import { startPanel, usersTable, wholeDiagram } from "./discussions-under-test.ts";
import { EditorDiscussions } from "./editor-discussions.svelte.ts";
import type { OpenedDiscussions } from "./open-discussions.ts";

function startEditor() {
  const { panel } = startPanel();
  const access = { isEnded: false };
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
    isAccessEnded: () => access.isEnded,
    open,
  });
  return { access, discussions, open, panel, showRightPanelTab };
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
  open.mockResolvedValueOnce({ discussions: omarsPanel, userId: "omar" } as OpenedDiscussions);
  discussions.followAccount(false);
  await vi.waitFor(() => expect(discussions.opened?.userId).toBe("omar"));
  expect(discussions.opened?.discussions).toBe(omarsPanel);
  expect(discussions.hasUnsentText).toBe(false);
});
