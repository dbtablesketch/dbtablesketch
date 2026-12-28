// The design preview's Discussions tab and what opens it, only where the build has the panel (D2 of the
// discussions-panel plan). The build's constants are read here, as in load-discussions-panel.ts.
import type { EditorCommand } from "#lib/commands/command-registry.ts";
import type { FindDiscussMenuItem } from "#lib/features/canvas-ui/discuss-menu-item.ts";
import {
  createDiscussionCommands,
  createDiscussMenuItems,
  createDiscussionShortcutSection,
  type DiscussionCommandPorts,
  type ShortcutSection,
} from "#lib/features/discussions/discussion-commands.ts";
import type { DiscussionSummary } from "#lib/features/discussions/discussion-summary.svelte.ts";
import { discussionCommandMessages } from "#lib/i18n/discussion-command-messages.ts";
import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import type { EditorPreviewState } from "./editor-preview-state.svelte.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";

export type PreviewDiscussionsAccess = {
  label: string;
  loadTab: () => Promise<typeof import("./preview-discussions-tab.svelte")>;
  loadBadges: () => Promise<typeof import("./preview-discussion-badges.svelte")>;
  loadChoosingLine: () => Promise<typeof import("./preview-choosing-line.svelte")>;
  /** The numbers of the tab, asked for only where the canvas has badges. */
  loadSummary: () => Promise<DiscussionSummary>;
  unreadNote: string;
  commands: EditorCommand[];
  findMenuItem: FindDiscussMenuItem;
  shortcutSection: ShortcutSection;
};

/** The one selected table, group or note, else the diagram; null with several tables selected. */
export function selectedPreviewAnchor({
  selection,
  hasMultipleTablesSelected,
}: Pick<EditorPreviewState, "selection" | "hasMultipleTablesSelected">): DiscussionAnchor | null {
  if (hasMultipleTablesSelected) {
    return null;
  }
  return selection === null || selection.kind === "relationship"
    ? { kind: "diagram" }
    : { kind: selection.kind, id: selection.id };
}

function createAccess(
  editor: EditorPreviewState,
  diagram: PreviewDiagram,
  level: AccessLevel,
  hasBadges: boolean,
): PreviewDiscussionsAccess {
  const ports: DiscussionCommandPorts = {
    layout: editor,
    isOffered: () => true,
    canWrite: () => level !== "view",
    selectedAnchor: () => selectedPreviewAnchor(editor),
    startNew: (anchor) => {
      editor.showRightPanelTab("discussions");
      void import("./preview-discussions.ts").then(async ({ previewDiscussionsOf }) => {
        const { discussions } = await previewDiscussionsOf(diagram, level, hasBadges);
        discussions.askForNewThread(anchor);
      });
    },
  };
  return {
    label: discussionCommandMessages.discussions,
    loadTab: () => import("./preview-discussions-tab.svelte"),
    loadBadges: () => import("./preview-discussion-badges.svelte"),
    loadChoosingLine: () => import("./preview-choosing-line.svelte"),
    loadSummary: async () => {
      const { previewDiscussionsOf } = await import("./preview-discussions.ts");
      return (await previewDiscussionsOf(diagram, level, hasBadges)).summary;
    },
    unreadNote: discussionCommandMessages.unread,
    commands: createDiscussionCommands(ports),
    findMenuItem: createDiscussMenuItems(ports),
    shortcutSection: createDiscussionShortcutSection(),
  };
}

export const createPreviewDiscussionsAccess =
  __APP_MODE__ === "server" || import.meta.env.DEV ? createAccess : undefined;
